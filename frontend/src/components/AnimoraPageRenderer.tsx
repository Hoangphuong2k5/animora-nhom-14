'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { Hero } from '@/components/pet/Hero';
import { QuickBooking } from '@/components/booking/QuickBooking';
import { GuestClinicInfoStrip } from '@/components/guest/GuestClinicInfoStrip';
import { AboutUs } from '@/components/pet/AboutUs';
import { Services } from '@/components/booking/Services';
import { Shop } from '@/components/shop/Shop';
import { Testimonials } from '@/components/pet/Testimonials';

const PageChunkFallback = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div
      className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
      style={{ borderColor: 'var(--primary)', borderTopColor: 'transparent' }}
      aria-label="Loading page"
    />
  </div>
);

const AboutPage = dynamic(
  () => import('@/components/pet/AboutPage').then((m) => m.AboutPage),
  { loading: () => <PageChunkFallback /> }
);
const ServicesPage = dynamic(
  () => import('@/components/booking/ServicesPage').then((m) => m.ServicesPage),
  { loading: () => <PageChunkFallback /> }
);
const ShopPage = dynamic(
  () => import('@/components/shop/ShopPage').then((m) => m.ShopPage),
  { loading: () => <PageChunkFallback /> }
);
const PetProfilesPage = dynamic(
  () => import('@/components/pet/PetProfilesPage').then((m) => m.PetProfilesPage),
  { loading: () => <PageChunkFallback /> }
);
const AuthPage = dynamic(
  () => import('@/components/auth/AuthPage').then((m) => m.AuthPage),
  { loading: () => <PageChunkFallback /> }
);
const MyAccountPage = dynamic(
  () => import('@/components/auth/MyAccountPage').then((m) => m.MyAccountPage),
  { loading: () => <PageChunkFallback /> }
);
const ServiceBookingPage = dynamic(
  () =>
    import('@/components/booking/ServiceBookingPage').then(
      (m) => m.ServiceBookingPage
    ),
  { loading: () => <PageChunkFallback /> }
);
const MyBookingsPage = dynamic(
  () => import('@/components/booking/MyBookingsPage').then((m) => m.MyBookingsPage),
  { loading: () => <PageChunkFallback /> }
);
const CartPage = dynamic(
  () => import('@/components/shop/CartPage').then((m) => m.CartPage),
  { loading: () => <PageChunkFallback /> }
);
const CheckoutPage = dynamic(
  () => import('@/components/shop/CheckoutPage').then((m) => m.CheckoutPage),
  { loading: () => <PageChunkFallback /> }
);
const MyOrdersPage = dynamic(
  () => import('@/components/shop/MyOrdersPage').then((m) => m.MyOrdersPage),
  { loading: () => <PageChunkFallback /> }
);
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
  onOpenBookingPage: (serviceSlugOrName?: string, doctorId?: string) => void;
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
  productsLoading?: boolean;
  productsError?: string | null;
  onRetryProducts?: () => void;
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
  onReorderToCheckout?: (
    items: Array<{ product: Product; quantity: number; selectedSpec?: string }>
  ) => void;
  onCompleteOrder: (
    orderDetails?: {
      orderCode?: string;
      recipientName?: string;
      phone?: string;
      address?: string;
      fulfillmentMethod?: 'delivery' | 'pickup';
      paymentMethod?: 'cod' | 'bank';
      note?: string;
      total?: number;
    },
    mode?: 'cart' | 'buy-now'
  ) => Promise<{ ok: boolean; shopOrderId?: number; orderCode?: string; checkoutUrl?: string; redirecting?: boolean; error?: string } | void> | void;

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
  'my-orders',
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
  productsLoading = false,
  productsError = null,
  onRetryProducts,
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
  onReorderToCheckout,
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
            isLoading={productsLoading}
            error={productsError}
            onRetry={onRetryProducts}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
            onOpenDetail={() => onNavigate('shop')}
          />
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
          onBookService={(serviceSlug, doctorId) =>
            onOpenBookingPage(serviceSlug, doctorId)
          }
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
          onShowToast={addToast}
          onRequireLoginForConfirm={(targetUrl, serviceSlug, serviceName, serviceNameEn) => {
            if (onOpenAuthForProtectedPage) {
              onOpenAuthForProtectedPage('booking', 'login', targetUrl);
            } else {
              onNavigateCustomUrl(`/login?continue=${encodeURIComponent(targetUrl)}`);
            }
            void serviceSlug;
            void serviceName;
            void serviceNameEn;
          }}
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
          products={products}
          pets={pets}
          onReorderToCheckout={onReorderToCheckout}
          onNavigate={onNavigate}
          onNavigateUrl={onNavigateCustomUrl}
          onShowToast={addToast}
        />
      );

    case 'shop':
      return (
        <ShopPage
          lang={lang}
          currentUser={currentUser}
          products={products}
          isLoading={productsLoading}
          error={productsError}
          onRetry={onRetryProducts}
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

