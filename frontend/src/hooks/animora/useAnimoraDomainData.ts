import { useState, useEffect, useCallback } from 'react';
import {
  Booking,
  Language,
  Pet,
  Product,
  UserAccount,
  Vaccination,
} from '@/types/animora.type';
import { translations } from '@/data/translations';
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  PET_SYNC_EVENT,
} from '@/sync/clinicalSync';
import { ORDERS_SYNC_EVENT } from '@/sync/orderSync';
import { MEDICINE_BOX_SYNC_EVENT } from '@/sync/medicineBoxSync';
import { fetchBookings } from '@/services/animora/bookingApi';
import { fetchPublicProducts } from '@/services/animora/productApi';
import { fetchPets } from '@/services/animora/petApi';
import { ToastOptions } from './useAnimoraPreferences';

interface UseAnimoraDomainDataParams {
  lang: Language;
  currentUser: UserAccount | null;
  isStorageHydrated: boolean;
  addToast: (text: string, options?: ToastOptions) => void;
}

/**
 * Manages live domain state for pets, products, and bookings backed 100% by Animora API v1 & SQL Server.
 * Exposes loading, error, and refetch callbacks with zero silent mock fallbacks.
 */
export function useAnimoraDomainData({
  lang,
  currentUser,
  isStorageHydrated,
  addToast,
}: UseAnimoraDomainDataParams) {
  const [pets, setPets] = useState<Pet[]>([]);
  const [petsLoading, setPetsLoading] = useState<boolean>(false);
  const [petsError, setPetsError] = useState<string | null>(null);
  const [vaccinations, setVaccinations] = useState<Vaccination[]>([]);

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState<boolean>(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState<boolean>(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

  const refetchProducts = useCallback(async () => {
    setProductsLoading(true);
    setProductsError(null);
    try {
      const apiProducts = await fetchPublicProducts({
        include_out_of_stock: true,
        limit: 100,
      });
      setProducts(apiProducts);
    } catch (err) {
      setProductsError(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể tải danh sách sản phẩm từ máy chủ.'
            : 'Failed to load products from server.'
      );
    } finally {
      setProductsLoading(false);
    }
  }, [lang]);

  const refetchPets = useCallback(async () => {
    if (!currentUser) {
      setPets([]);
      setVaccinations([]);
      setPetsError(null);
      setPetsLoading(false);
      return;
    }
    setPetsLoading(true);
    setPetsError(null);
    try {
      const apiPets = await fetchPets(false);
      setPets(apiPets);
    } catch (err) {
      setPetsError(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể tải danh sách thú cưng từ máy chủ.'
            : 'Failed to load pet profiles from server.'
      );
    } finally {
      setPetsLoading(false);
    }
  }, [currentUser, lang]);

  const refetchBookings = useCallback(async () => {
    if (!currentUser) {
      setBookings([]);
      setBookingsError(null);
      setBookingsLoading(false);
      return;
    }
    setBookingsLoading(true);
    setBookingsError(null);
    try {
      const apiBookings = await fetchBookings();
      setBookings(apiBookings);
    } catch (err) {
      setBookingsError(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể tải danh sách lịch hẹn từ máy chủ.'
            : 'Failed to load bookings from server.'
      );
    } finally {
      setBookingsLoading(false);
    }
  }, [currentUser, lang]);

  const hydrateDomainFromStorage = useCallback(() => {
    void refetchProducts();
    if (currentUser) {
      void refetchPets();
      void refetchBookings();
    }
  }, [currentUser, refetchBookings, refetchPets, refetchProducts]);

  // Refetch authenticated customer pets & bookings whenever signed-in account changes
  useEffect(() => {
    if (!isStorageHydrated) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      void refetchPets();
      void refetchBookings();
    });

    const handlePetsSync = () => {
      void refetchPets();
    };
    const handleBookingsSync = (event: Event) => {
      if (
        event instanceof CustomEvent &&
        event.detail &&
        typeof event.detail === 'object' &&
        (event.detail as { source?: string }).source === 'useAnimoraDomainData'
      ) {
        return;
      }
      void refetchBookings();
    };
    const handleProductsSync = () => {
      void refetchProducts();
    };

    window.addEventListener(PET_SYNC_EVENT, handlePetsSync);
    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, handleBookingsSync);
    window.addEventListener(ORDERS_SYNC_EVENT, handleProductsSync);
    window.addEventListener(MEDICINE_BOX_SYNC_EVENT, handleProductsSync);

    return () => {
      cancelled = true;
      window.removeEventListener(PET_SYNC_EVENT, handlePetsSync);
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, handleBookingsSync);
      window.removeEventListener(ORDERS_SYNC_EVENT, handleProductsSync);
      window.removeEventListener(MEDICINE_BOX_SYNC_EVENT, handleProductsSync);
    };
  }, [currentUser, isStorageHydrated, refetchBookings, refetchPets, refetchProducts]);

  const handleAddBooking = useCallback(
    (newBooking: Booking) => {
      setBookings((prev) => [newBooking, ...prev.filter((b) => b.id !== newBooking.id)]);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(ADMIN_BOOKINGS_SYNC_EVENT, {
            detail: { source: 'useAnimoraDomainData' },
          })
        );
      }
      addToast(translations[lang].quickBooking.successToast);
      void refetchBookings();
    },
    [addToast, lang, refetchBookings]
  );

  const handleUpdateBooking = useCallback(
    (updatedBooking: Booking) => {
      setBookings((prev) =>
        prev.map((b) => (b.id === updatedBooking.id ? updatedBooking : b))
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(ADMIN_BOOKINGS_SYNC_EVENT, {
            detail: { source: 'useAnimoraDomainData' },
          })
        );
      }
      void refetchBookings();
    },
    [refetchBookings]
  );

  const handleUpdatePet = useCallback(
    (updatedPet: Pet, updatedVaccinations: Vaccination[]) => {
      setPets((prev) =>
        prev.map((p) => (p.id === updatedPet.id ? updatedPet : p))
      );
      if (updatedVaccinations.length > 0) {
        setVaccinations((prev) => {
          const otherVac = prev.filter((v) => v.petId !== updatedPet.id);
          return [...otherVac, ...updatedVaccinations];
        });
      }
      addToast(translations[lang].petProfiles.saveSuccessToast);
      void refetchPets();
    },
    [addToast, lang, refetchPets]
  );

  const handleAddPet = useCallback(
    (newPet: Pet, newVaccines: Vaccination[]) => {
      setPets((prev) =>
        prev.some((p) => p.id === newPet.id)
          ? prev.map((p) => (p.id === newPet.id ? newPet : p))
          : [newPet, ...prev]
      );
      if (newVaccines.length > 0) {
        setVaccinations((prev) => [...prev, ...newVaccines]);
      }
      addToast(
        lang === 'vi'
          ? `Đã thêm hồ sơ mới cho bé ${newPet.name}!`
          : `Added new profile for ${newPet.name}!`
      );
      void refetchPets();
    },
    [addToast, lang, refetchPets]
  );

  const handleDeletePet = useCallback(
    (petId: string) => {
      const target = pets.find((p) => p.id === petId);
      setPets((prev) => prev.filter((p) => p.id !== petId));
      setVaccinations((prev) => prev.filter((v) => v.petId !== petId));
      addToast(
        lang === 'vi'
          ? `Đã ẩn hồ sơ của bé ${target?.name || 'thú cưng'}!`
          : `Hidden ${target?.name || 'pet'}'s profile!`
      );
      void refetchPets();
    },
    [addToast, lang, pets, refetchPets]
  );

  return {
    pets,
    petsLoading,
    petsError,
    refetchPets,
    vaccinations,
    products,
    productsLoading,
    productsError,
    refetchProducts,
    bookings,
    bookingsLoading,
    bookingsError,
    refetchBookings,
    hydrateDomainFromStorage,
    handleAddBooking,
    handleUpdateBooking,
    handleUpdatePet,
    handleAddPet,
    handleDeletePet,
  };
}
