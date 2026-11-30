'use client';

import React from 'react';
import { Hero } from '@/components/pet/Hero';
import { QuickBooking } from '@/components/booking/QuickBooking';
import { GuestClinicInfoStrip } from '@/components/guest/GuestClinicInfoStrip';
import { GuestHealthPassportPromo } from '@/components/guest/GuestHealthPassportPromo';
import { AboutUs } from '@/components/pet/AboutUs';
import { Services } from '@/components/booking/Services';
import { Shop } from '@/components/shop/Shop';
import { PetProfiles } from '@/components/pet/PetProfiles';
import { Testimonials } from '@/components/pet/Testimonials';
import { AboutPage } from '@/components/pet/AboutPage';
import { ServicesPage } from '@/components/booking/ServicesPage';
import { ShopPage } from '@/components/shop/ShopPage';
import { PetProfilesPage } from '@/components/pet/PetProfilesPage';
import { AuthPage } from '@/components/auth/AuthPage';
import { MyAccountPage } from '@/components/auth/MyAccountPage';
import { ServiceBookingPage } from '@/components/booking/ServiceBookingPage';
import { MyBookingsPage } from '@/components/booking/MyBookingsPage';
import { CartPage } from '@/components/shop/CartPage';
import { CheckoutPage } from '@/components/shop/CheckoutPage';
import { MyOrdersPage } from '@/components/shop/MyOrdersPage';
import type { Prescription } from '@/types/expert.type';
import {
  Booking,
  CartItem,
  Language,
  PageId,
  Pet,
  Product,
  UserAccount,
  Vaccination,
} from '@/types/animora.type';
import { parseServiceBookingUrl } from '@/data/serviceBookingData';
import { parseMyBookingsUrl } from '@/utils/bookingHistoryUtils';
import { ToastOptions } from '@/hooks/animora/useAnimoraPreferences';

export interface AnimoraPageRendererProps {
  activePage: PageId;
  checkoutMode?: 'cart' | 'buy-now';
  lang: Language;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onToggleLang: () => void;
  addToast: (text: string, options?: ToastOptions) => void;
  isStorageHydrated: boolean;
  isAuthResolved?: boolean;

  // Routing & UI states
  bookingUrlState: ReturnType<typeof parseServiceBookingUrl>;
  myBookingsUrlState: ReturnType<typeof parseMyBookingsUrl>;
  preFilledService: string;
  setPreFilledService: (service: string) => void;
  bookingTrigger: number;
  onNavigate: (page: PageId) => void;
  onNavigateCustomUrl: (path: string) => void;
  onOpenBookingPage: (serviceSlugOrName?: string) => void;
  onOpenAuthForProtectedPage?: (
    page: PageId,
    authMode?: 'login' | 'register',
    customTargetUrl?: string
  ) => void;
  onSelectService: (serviceName: string) => void;
  onOpenCartDrawer: () => void;

  // Domain Data
  pets: Pet[];
  vaccinations: Vaccination[];
  products: Product[];
  bookings: Booking[];
  onAddBooking: (booking: Booking) => void;
  onUpdateBooking: (booking: Booking) => void;
  onUpdatePet: (pet: Pet, vaccinations: Vaccination[]) => void;
  onAddPet: (pet: Pet, vaccinations: Vaccination[]) => void;
  onDeletePet: (petId: string) => void;

  // Cart
  cart: CartItem[];
  selectedCartKeys: string[];
  selectedCartItems: CartItem[];
  buyNowItem: CartItem | null;
  checkoutIntent?: 'cart' | 'buy-now';
  buyNowCoupon: string;
  buyNowNote: string;
  savedForLater: CartItem[];
  appliedCoupon: string;
  orderNote: string;
  cartRedirectNotice: string | null;
  totalCartCount: number;
  setAppliedCoupon: (code: string) => void;
  setOrderNote: (note: string) => void;
  setBuyNowCoupon: (code: string) => void;
  setBuyNowNote: (note: string) => void;
  setCartRedirectNotice: (notice: string | null) => void;
  onAddToCart: (product: Product, quantity?: number, selectedSpec?: string) => boolean | void;
  onBuyNow: (product: Product, quantity?: number, selectedSpec?: string) => void;
  onStartCartCheckout: () => void;
  onToggleCartItemSelection: (itemKey: string) => void;
  onToggleSelectAllCart: (selectAll: boolean) => void;
  onRemoveSelectedCartItems: () => void;
  onUpdateBuyNowQuantity: (delta: number) => void;
  onUpdateCartQuantity: (itemKeyOrProductId: string, delta: number) => void;
  onSetCartQuantity: (itemKey: string, newQty: number) => void;
  onChangeCartItemSpec: (itemKey: string, newSpecVi: string) => void;
  onRemoveItemWithUndo: (item: CartItem) => void;
  onSaveForLater: (item: CartItem) => void;
  onMoveSavedToCart: (item: CartItem) => void;
  onRemoveSavedItem: (itemKey: string) => void;
  onAcceptCartPriceChange: (itemKey: string) => void;
  onRefillPrescription?: (prescription: Prescription) => void;
  onCompleteOrder: (
    orderDetails?: {
      orderCode?: string;
      recipientName?: string;
      phone?: string;
      address?: string;
      paymentMethod?: 'cod' | 'bank';
      note?: string;
      total?: number;
    },
    mode?: 'cart' | 'buy-now'
  ) => void;

  // Auth
  currentUser: UserAccount | null;
  registeredUsers: UserAccount[];
  setReturnPageAfterAuth: (page: PageId | null) => void;
  onAuthLoginSuccess: (user: UserAccount) => void;
  onAuthRegisterSuccess: (user: UserAccount) => void;
  onAuthUpdateUser: (user: UserAccount) => void;
  onAuthResetPasswordSuccess: (identifier: string, newPassword: string) => void;
  onUniversalLogout: () => Promise<void>;
}

const PROTECTED_GUEST_PAGES: ReadonlySet<PageId> = new Set<PageId>([
  'booking',
  'my-bookings',
  'my-orders',
  'cart',
  'checkout',
  'pet-profiles',
  'account',
]);

export const AnimoraPageRenderer = ({
  activePage,
  checkoutMode = 'cart',
  lang,
  darkMode,
  onToggleDarkMode,
  onToggleLang,
  addToast,
  isStorageHydrated,
  isAuthResolved = true,
  bookingUrlState,
  myBookingsUrlState,
  preFilledService,
  setPreFilledService,
  bookingTrigger,
  onNavigate,
  onNavigateCustomUrl,
  onOpenBookingPage,
  onOpenAuthForProtectedPage,
  onSelectService,
  onOpenCartDrawer,
  pets,
  vaccinations,
  products,
  bookings,
  onAddBooking,
  onUpdateBooking,
  onUpdatePet,
  onAddPet,
  onDeletePet,
  cart,
  selectedCartKeys,
  selectedCartItems,
  buyNowItem,
  checkoutIntent = 'cart',
  buyNowCoupon,
  buyNowNote,
  savedForLater,
  appliedCoupon,
  orderNote,
  cartRedirectNotice,
  totalCartCount,
  setAppliedCoupon,
  setOrderNote,
  setBuyNowCoupon,
  setBuyNowNote,
  setCartRedirectNotice,
  onAddToCart,
  onBuyNow,
  onStartCartCheckout,
  onToggleCartItemSelection,
  onToggleSelectAllCart,
  onRemoveSelectedCartItems,
  onUpdateBuyNowQuantity,
  onUpdateCartQuantity,
  onSetCartQuantity,
  onChangeCartItemSpec,
  onRemoveItemWithUndo,
  onSaveForLater,
  onMoveSavedToCart,
  onRemoveSavedItem,
  onAcceptCartPriceChange,
  onRefillPrescription,
  onCompleteOrder,
  currentUser,
  registeredUsers,
  setReturnPageAfterAuth,
  onAuthLoginSuccess,
  onAuthRegisterSuccess,
  onAuthUpdateUser,
  onAuthResetPasswordSuccess,
  onUniversalLogout,
}: AnimoraPageRendererProps) => {
  if (!currentUser && PROTECTED_GUEST_PAGES.has(activePage)) {
    return (
      <section
        data-testid="guest-protected-gate"
        className="min-h-[70vh] pt-28 pb-20 px-4 flex items-center justify-center"
      >
        <div
          className="max-w-md w-full rounded-3xl border p-8 text-center space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <h1
            className="font-heading text-xl font-extrabold"
            style={{ color: 'var(--primary)' }}
          >
            {!isAuthResolved || !isStorageHydrated
              ? lang === 'vi'
                ? 'Đang kiểm tra phiên đăng nhập...'
                : 'Checking your session...'
              : lang === 'vi'
              ? 'Yêu cầu đăng nhập thành viên'
              : 'Member sign-in required'}
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {lang === 'vi'
              ? 'Vui lòng đăng nhập tài khoản Animora để đặt lịch hẹn, quản lý giỏ hàng và xem hồ sơ thú cưng.'
              : 'Please sign in to your Animora account to book appointments, manage your cart, and view pet records.'}
          </p>
          {isAuthResolved && isStorageHydrated && (
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="btn-primary px-6 py-2.5 rounded-full text-sm font-bold cursor-pointer shadow-sm"
            >
              {lang === 'vi' ? 'Đăng nhập ngay' : 'Sign in now'}
            </button>
          )}
        </div>
      </section>
    );
  }

  switch (activePage) {
    case 'home':
      return (
        <>
          <Hero
            lang={lang}
            darkMode={darkMode}
            onOpenConsultation={() => onOpenBookingPage()}
          />
          {currentUser ? (
            <QuickBooking
              lang={lang}
              onAddBooking={onAddBooking}
              onOpenBookingPage={onOpenBookingPage}
              selectedServicePreFill={preFilledService}
              bookingTrigger={bookingTrigger}
            />
          ) : (
            <GuestClinicInfoStrip
              lang={lang}
              onOpenServices={() => onNavigate('services')}
              onOpenLoginForBooking={() => onOpenBookingPage()}
            />
          )}
          <AboutUs lang={lang} onOpenDetail={() => onNavigate('about')} />
          <Services
            lang={lang}
            onSelectService={onSelectService}
            onOpenDetail={() => onNavigate('services')}
          />
          <Shop
            lang={lang}
            products={products}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
            onOpenDetail={() => onNavigate('shop')}
          />
          {currentUser ? (
            <PetProfiles
              lang={lang}
              currentUser={currentUser}
              pets={pets}
              bookings={bookings}
              onUpdateBooking={onUpdateBooking}
              vaccinations={vaccinations}
              onUpdatePet={onUpdatePet}
              onAddPet={onAddPet}
              onDeletePet={onDeletePet}
              onOpenDetail={() => onNavigate('pet-profiles')}
              onBookService={onSelectService}
              onAddBooking={onAddBooking}
              onShowToast={addToast}
              onLogin={() => {
                setReturnPageAfterAuth('home');
                onNavigate('login');
              }}
            />
          ) : (
            <GuestHealthPassportPromo
              lang={lang}
              onOpenRegister={() =>
                onOpenAuthForProtectedPage
                  ? onOpenAuthForProtectedPage(
                      'pet-profiles',
                      'register',
                      '/ho-so-thu-cung'
                    )
                  : onNavigate('register')
              }
              onOpenLoginForPets={() =>
                onOpenAuthForProtectedPage
                  ? onOpenAuthForProtectedPage(
                      'pet-profiles',
                      'login',
                      '/ho-so-thu-cung'
                    )
                  : onNavigate('pet-profiles')
              }
            />
          )}
          <Testimonials lang={lang} />
        </>
      );

    case 'about':
      return (
        <AboutPage
          lang={lang}
          onNavigate={onNavigate}
          onBookWithSpecialist={(serviceName) => {
            setPreFilledService(serviceName);
            onOpenBookingPage(serviceName);
          }}
        />
      );

    case 'services':
      return (
        <ServicesPage
          lang={lang}
          bookings={bookings}
          currentUser={currentUser}
          onAddBooking={onAddBooking}
          onUpdateBooking={onUpdateBooking}
          onShowToast={addToast}
          onNavigate={onNavigate}
          onBookService={(serviceSlug) => onOpenBookingPage(serviceSlug)}
          initialSelectedService={preFilledService}
        />
      );

    case 'booking':
      return (
        <ServiceBookingPage
          lang={lang}
          darkMode={darkMode}
          pets={pets}
          bookings={bookings}
          currentUser={currentUser}
          initialServiceSlug={bookingUrlState.preselectedServiceSlug}
          isSuccessRoute={bookingUrlState.isSuccessRoute}
          onAddBooking={onAddBooking}
          onAddPet={onAddPet}
          onNavigate={onNavigate}
          onNavigateBookingUrl={onNavigateCustomUrl}
        />
      );

    case 'my-bookings':
      return (
        <MyBookingsPage
          lang={lang}
          darkMode={darkMode}
          bookings={bookings}
          pets={pets}
          currentUser={currentUser}
          detailCode={myBookingsUrlState.detailCode}
          queryCode={myBookingsUrlState.queryCode}
          action={myBookingsUrlState.action}
          initialTab={myBookingsUrlState.initialTab}
          onUpdateBooking={onUpdateBooking}
          onNavigate={onNavigate}
          onNavigateUrl={onNavigateCustomUrl}
          onShowToast={addToast}
        />
      );

    case 'my-orders':
      return (
        <MyOrdersPage
          lang={lang}
          currentUser={currentUser}
          onNavigate={onNavigate}
          onShowToast={addToast}
        />
      );

    case 'shop':
      return (
        <ShopPage
          lang={lang}
          currentUser={currentUser}
          products={products}
          pets={pets}
          onAddToCart={onAddToCart}
          onBuyNow={onBuyNow}
          onOpenCart={onOpenCartDrawer}
          cartCount={totalCartCount}
          onNavigate={onNavigate}
        />
      );

    case 'cart':
      return (
        <CartPage
          lang={lang}
          darkMode={darkMode}
          cart={cart}
          selectedCartKeys={selectedCartKeys}
          savedForLater={savedForLater}
          products={products}
          currentUser={currentUser}
          appliedCoupon={appliedCoupon}
          orderNote={orderNote}
          redirectNotice={cartRedirectNotice}
          onClearRedirectNotice={() => setCartRedirectNotice(null)}
          onToggleSelectItem={onToggleCartItemSelection}
          onToggleSelectAll={onToggleSelectAllCart}
          onRemoveSelectedItems={onRemoveSelectedCartItems}
          onProceedToCheckout={onStartCartCheckout}
          onUpdateQuantity={onUpdateCartQuantity}
          onSetQuantity={onSetCartQuantity}
          onChangeSpec={onChangeCartItemSpec}
          onRemoveItemWithUndo={onRemoveItemWithUndo}
          onSaveForLater={onSaveForLater}
          onMoveSavedToCart={onMoveSavedToCart}
          onRemoveSavedItem={onRemoveSavedItem}
          onAcceptPriceChange={onAcceptCartPriceChange}
          onApplyCoupon={(code) => setAppliedCoupon(code)}
          onRemoveCoupon={() => setAppliedCoupon('')}
          onChangeOrderNote={setOrderNote}
          onAddToCart={onAddToCart}
          onBuyNow={onBuyNow}
          onNavigate={onNavigate}
          onNavigateUrl={onNavigateCustomUrl}
        />
      );

    case 'checkout': {
      const isBuyNowCheckout =
        checkoutMode === 'buy-now' ||
        (checkoutIntent === 'buy-now' && Boolean(buyNowItem));
      const checkoutItems = isBuyNowCheckout
        ? buyNowItem
          ? [buyNowItem]
          : []
        : selectedCartItems;
      const checkoutCoupon = isBuyNowCheckout ? buyNowCoupon : appliedCoupon;
      const checkoutNote = isBuyNowCheckout ? buyNowNote : orderNote;
      return (
        <CheckoutPage
          key={isBuyNowCheckout ? 'buy-now-checkout' : 'cart-checkout'}
          lang={lang}
          darkMode={darkMode}
          cart={checkoutItems}
          isBuyNowMode={isBuyNowCheckout}
          isCartHydrated={isStorageHydrated}
          products={products}
          currentUser={currentUser}
          appliedCoupon={checkoutCoupon}
          orderNote={checkoutNote}
          onChangeOrderNote={isBuyNowCheckout ? setBuyNowNote : setOrderNote}
          onUpdateItemQuantity={(itemKey, delta) => {
            if (isBuyNowCheckout) {
              onUpdateBuyNowQuantity(delta);
            } else {
              onUpdateCartQuantity(itemKey, delta);
            }
          }}
          onApplyCoupon={(code) =>
            isBuyNowCheckout ? setBuyNowCoupon(code) : setAppliedCoupon(code)
          }
          onRemoveCoupon={() =>
            isBuyNowCheckout ? setBuyNowCoupon('') : setAppliedCoupon('')
          }
          onReturnToCartWithNotice={(notice) => {
            if (isBuyNowCheckout) {
              addToast(notice);
              const fallbackPath = buyNowItem?.product?.slug
                ? `/cua-hang/${encodeURIComponent(buyNowItem.product.slug)}`
                : '/cua-hang';
              onNavigateCustomUrl(fallbackPath);
            } else {
              setCartRedirectNotice(notice);
              onNavigateCustomUrl('/gio-hang');
            }
          }}
          onClearInvalidCoupon={() =>
            isBuyNowCheckout ? setBuyNowCoupon('') : setAppliedCoupon('')
          }
          onCompleteOrder={(details) =>
            onCompleteOrder(details, isBuyNowCheckout ? 'buy-now' : 'cart')
          }
          onUpdateUser={onAuthUpdateUser}
          onShowToast={addToast}
          onNavigate={onNavigate}
          onNavigateUrl={onNavigateCustomUrl}
        />
      );
    }

    case 'pet-profiles':
      return (
        <PetProfilesPage
          lang={lang}
          currentUser={currentUser}
          pets={pets}
          bookings={bookings}
          onUpdateBooking={onUpdateBooking}
          vaccinations={vaccinations}
          onUpdatePet={onUpdatePet}
          onAddPet={onAddPet}
          onDeletePet={onDeletePet}
          onNavigate={onNavigate}
          onBookService={onSelectService}
          onAddBooking={onAddBooking}
          onRefillPrescription={onRefillPrescription}
          onShowToast={addToast}
          onRequestLogin={() => {
            setReturnPageAfterAuth('pet-profiles');
            onNavigate('login');
          }}
        />
      );

    case 'account':
      return (
        <MyAccountPage
          lang={lang}
          currentUser={currentUser}
          pets={pets}
          bookings={bookings}
          onUpdateUser={onAuthUpdateUser}
          onLogout={async () => {
            await onUniversalLogout();
            onNavigate('login');
          }}
          onNavigate={onNavigate}
          onNavigateUrl={onNavigateCustomUrl}
          onShowToast={addToast}
        />
      );

    case 'login':
    case 'register':
      return (
        <AuthPage
          lang={lang}
          darkMode={darkMode}
          onToggleDarkMode={onToggleDarkMode}
          onToggleLang={onToggleLang}
          initialMode={activePage === 'register' ? 'register' : 'login'}
          currentUser={currentUser}
          registeredUsers={registeredUsers}
          onNavigate={onNavigate}
          onLoginSuccess={(user) => {
            onAuthLoginSuccess(user);
          }}
          onRegisterSuccess={(newUser) => {
            onAuthRegisterSuccess(newUser);
          }}
          onUpdateUser={onAuthUpdateUser}
          onLogout={async () => {
            await onUniversalLogout();
            onNavigate('login');
          }}
          onResetPasswordSuccess={onAuthResetPasswordSuccess}
        />
      );

    default:
      return null;
  }
};

