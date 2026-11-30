import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Booking,
  Language,
  Pet,
  Product,
  UserAccount,
  Vaccination,
} from '@/types/animora.type';
import {
  initialPets,
  initialProducts,
  initialVaccinations,
} from '@/data/mockData';
import { stripUnsupportedCatalogProducts } from '@/data/shopData';
import { createLiveSeededServiceBookings } from '@/data/serviceBookingData';
import { translations } from '@/data/translations';
import { safeGetStorage, safeSetStorage } from '@/utils/cartLogic';
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  PET_SYNC_EVENT,
  syncMultiServiceBookingToAllExperts,
} from '@/utils/clinicalSync';
import { ORDERS_SYNC_EVENT } from '@/utils/orderSync';
import { MEDICINE_BOX_SYNC_EVENT } from '@/utils/medicineBoxSync';
import {
  getScopedPetsStorageKey,
  loadScopedPetsForUser,
  loadScopedVaccinationsForUser,
  saveScopedPetsForUser,
  saveScopedVaccinationsForUser,
} from '@/utils/petOwnerScope';
import { fetchBookings } from '@/services/animora/bookingApi';
import { ToastOptions } from './useAnimoraPreferences';

const SHOP_PRODUCTS_STORAGE_KEY = 'animora_shop_products_v2';

function loadWarehouseShopProducts(): Array<Product & { isHidden?: boolean }> {
  const stored = safeGetStorage<Array<Product & { isHidden?: boolean }>>(
    SHOP_PRODUCTS_STORAGE_KEY,
    []
  );
  if (Array.isArray(stored) && stored.length > 0) {
    const cleaned = stripUnsupportedCatalogProducts(stored);
    if (cleaned.length !== stored.length) {
      safeSetStorage(SHOP_PRODUCTS_STORAGE_KEY, cleaned);
    }
    return cleaned;
  }
  return initialProducts;
}

function sanitizeLegacyBirdVaccinations(list: Vaccination[]): Vaccination[] {
  return list.map((vac) => {
    const lower = (vac.vaccineName || '').toLowerCase();
    if (vac.id === 'vac-11' || lower.includes('polyomavirus') || lower.includes('vẹt')) {
      return {
        ...vac,
        vaccineName: 'Vắc-xin Xuất huyết Thỏ (RHDV2)',
      };
    }
    if (vac.id === 'vac-12' || lower.includes('kiểm tra mỏ')) {
      return {
        ...vac,
        vaccineName: 'Kiểm tra răng cửa & cắt móng định kỳ',
      };
    }
    return vac;
  });
}

interface UseAnimoraDomainDataParams {
  lang: Language;
  currentUser: UserAccount | null;
  isStorageHydrated: boolean;
  addToast: (text: string, options?: ToastOptions) => void;
}

/**
 * Manages pets, vaccinations, products, and bookings
 * along with localStorage persistence and CRUD handlers.
 */
export function useAnimoraDomainData({
  lang,
  currentUser,
  isStorageHydrated,
  addToast,
}: UseAnimoraDomainDataParams) {
  const [pets, setPets] = useState<Pet[]>([]);
  const loadedPetsUserKeyRef = useRef<string | null>(null);
  const [vaccinations, setVaccinations] = useState<Vaccination[]>([]);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [bookings, setBookings] = useState<Booking[]>([]);

  const hydrateDomainFromStorage = useCallback(() => {
    setProducts(loadWarehouseShopProducts());

    const parsedBookings = safeGetStorage<Booking[]>('animora_bookings_v2', []);
    if (Array.isArray(parsedBookings) && parsedBookings.length > 0) {
      setBookings(parsedBookings);
    } else {
      setBookings(createLiveSeededServiceBookings());
    }

    // Hydrate from Backend APIs when user session / backend is active
    fetchBookings()
      .then((apiBookings) => {
        if (Array.isArray(apiBookings) && apiBookings.length > 0) {
          setBookings(apiBookings);
          safeSetStorage('animora_bookings_v2', apiBookings);
        }
      })
      .catch(() => {
        // Fallback already populated from storage/seed
      });
  }, []);

  // Nạp danh sách thú cưng & tiêm chủng đúng theo từng tài khoản trên Front-end
  useEffect(() => {
    if (!isStorageHydrated) return;
    let cancelled = false;
    const scopeKey = currentUser ? getScopedPetsStorageKey(currentUser) : null;
    loadedPetsUserKeyRef.current = scopeKey;

    const loadScoped = () => {
      if (cancelled) return;
      setPets(loadScopedPetsForUser(currentUser, initialPets));
      setVaccinations(
        sanitizeLegacyBirdVaccinations(
          loadScopedVaccinationsForUser(currentUser, initialVaccinations)
        )
      );
    };

    loadScoped();
    window.addEventListener(PET_SYNC_EVENT, loadScoped);
    return () => {
      cancelled = true;
      window.removeEventListener(PET_SYNC_EVENT, loadScoped);
    };
  }, [currentUser, isStorageHydrated]);

  useEffect(() => {
    if (!isStorageHydrated) return;
    const handleBookingsSync = () => {
      const syncedBookings = safeGetStorage<Booking[]>('animora_bookings_v2', []);
      if (Array.isArray(syncedBookings) && syncedBookings.length > 0) {
        setBookings(syncedBookings);
      }
    };
    const handleProductsSync = () => {
      setProducts(loadWarehouseShopProducts());
    };
    window.addEventListener('animora_bookings_sync', handleBookingsSync);
    window.addEventListener(ORDERS_SYNC_EVENT, handleProductsSync);
    window.addEventListener(MEDICINE_BOX_SYNC_EVENT, handleProductsSync);
    window.addEventListener('storage', handleBookingsSync);
    window.addEventListener('storage', handleProductsSync);
    return () => {
      window.removeEventListener('animora_bookings_sync', handleBookingsSync);
      window.removeEventListener(ORDERS_SYNC_EVENT, handleProductsSync);
      window.removeEventListener(MEDICINE_BOX_SYNC_EVENT, handleProductsSync);
      window.removeEventListener('storage', handleBookingsSync);
      window.removeEventListener('storage', handleProductsSync);
    };
  }, [isStorageHydrated]);

  useEffect(() => {
    if (!isStorageHydrated || !currentUser) return;
    const scopeKey = getScopedPetsStorageKey(currentUser);
    if (loadedPetsUserKeyRef.current !== scopeKey) return;
    saveScopedPetsForUser(currentUser, pets);
  }, [pets, currentUser, isStorageHydrated]);

  useEffect(() => {
    if (!isStorageHydrated || !currentUser) return;
    const scopeKey = getScopedPetsStorageKey(currentUser);
    if (loadedPetsUserKeyRef.current !== scopeKey) return;
    saveScopedVaccinationsForUser(currentUser, vaccinations);
  }, [vaccinations, currentUser, isStorageHydrated]);

  const handleAddBooking = useCallback(
    (newBooking: Booking) => {
      setBookings((prev) => {
        const next = [...prev, newBooking];
        safeSetStorage('animora_bookings_v2', next);
        return next;
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(ADMIN_BOOKINGS_SYNC_EVENT));
      }
      syncMultiServiceBookingToAllExperts(newBooking, 'Khách hàng');
      addToast(translations[lang].quickBooking.successToast);
    },
    [addToast, lang]
  );

  const handleUpdateBooking = useCallback((updatedBooking: Booking) => {
    setBookings((prev) => {
      const next = prev.map((b) =>
        b.id === updatedBooking.id ? updatedBooking : b
      );
      safeSetStorage('animora_bookings_v2', next);
      return next;
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(ADMIN_BOOKINGS_SYNC_EVENT));
    }
    syncMultiServiceBookingToAllExperts(updatedBooking, 'Khách hàng');
  }, []);

  const handleUpdatePet = useCallback(
    (updatedPet: Pet, updatedVaccinations: Vaccination[]) => {
      setPets((prev) =>
        prev.map((p) => (p.id === updatedPet.id ? updatedPet : p))
      );
      setVaccinations((prev) => {
        const otherVac = prev.filter((v) => v.petId !== updatedPet.id);
        return [...otherVac, ...updatedVaccinations];
      });
      addToast(translations[lang].petProfiles.saveSuccessToast);
    },
    [addToast, lang]
  );

  const handleAddPet = useCallback(
    (newPet: Pet, newVaccines: Vaccination[]) => {
      setPets((prev) => {
        const next = prev.some((p) => p.id === newPet.id)
          ? prev.map((p) => (p.id === newPet.id ? newPet : p))
          : [...prev, newPet];
        if (currentUser) {
          saveScopedPetsForUser(currentUser, next);
        }
        return next;
      });
      setVaccinations((prev) => [...prev, ...newVaccines]);
      addToast(
        lang === 'vi'
          ? `Đã thêm hồ sơ mới cho bé ${newPet.name}!`
          : `Added new profile for ${newPet.name}!`
      );
    },
    [addToast, currentUser, lang]
  );

  const handleDeletePet = useCallback(
    (petId: string) => {
      const target = pets.find((p) => p.id === petId);
      setPets((prev) => prev.filter((p) => p.id !== petId));
      setVaccinations((prev) => prev.filter((v) => v.petId !== petId));
      addToast(
        lang === 'vi'
          ? `Đã xóa hồ sơ của bé ${target?.name || 'thú cưng'}!`
          : `Deleted ${target?.name || 'pet'}'s profile!`
      );
    },
    [addToast, lang, pets]
  );

  return {
    pets,
    vaccinations,
    products,
    bookings,
    hydrateDomainFromStorage,
    handleAddBooking,
    handleUpdateBooking,
    handleUpdatePet,
    handleAddPet,
    handleDeletePet,
  };
}

