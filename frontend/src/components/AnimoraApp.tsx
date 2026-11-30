'use client';

import { useState, useEffect } from 'react';
import { Navbar } from '@/components/pet/Navbar';
import { CartDrawer } from '@/components/shop/CartDrawer';
import { SearchModal } from '@/components/pet/SearchModal';
import { LoginModal } from '@/components/auth/LoginModal';
import { Footer } from '@/components/pet/Footer';
import { AnimoraPageRenderer } from '@/components/AnimoraPageRenderer';
import { AiPetCareChatWidget } from '@/components/common/AiPetCareChatWidget';
import { useAnimoraRouter } from '@/hooks/animora/useAnimoraRouter';
import { useAnimoraPreferences } from '@/hooks/animora/useAnimoraPreferences';
import { useAnimoraCart } from '@/hooks/animora/useAnimoraCart';
import { useAnimoraAuth } from '@/hooks/animora/useAnimoraAuth';
import { useAnimoraDomainData } from '@/hooks/animora/useAnimoraDomainData';
import { usePendingAuthResume } from '@/hooks/animora/usePendingAuthResume';
import { AuthMode, PageId } from '@/types/animora.type';

export interface AppProps {
  initialPage?: PageId;
}

export default function App({ initialPage = 'home' }: AppProps) {
  const {
    activePage,
    checkoutMode,
    returnPageAfterAuth,
    setReturnPageAfterAuth,
    bookingUrlState,
    myBookingsUrlState,
    scrollSpyPage,
    handleNavigate,
    handleNavigateCustomUrl,
    handleOpenBookingPage,
  } = useAnimoraRouter(initialPage);

  const { lang, darkMode, toggleLanguage, toggleDarkMode, addToast } =
    useAnimoraPreferences();

  const [isStorageHydrated, setIsStorageHydrated] = useState(false);

  // Modals & local UI triggers
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [authModalMode] = useState<AuthMode>('login');
  const [preFilledService, setPreFilledService] = useState('');
  const [bookingTrigger] = useState(0);

  const auth = useAnimoraAuth({
    lang,
    isStorageHydrated,
    addToast,
  });

  const domain = useAnimoraDomainData({
    lang,
    currentUser: auth.currentUser,
    isStorageHydrated,
    addToast,
  });

  const cartState = useAnimoraCart({
    lang,
    activePage,
    products: domain.products,
    currentUser: auth.currentUser,
    isStorageHydrated,
    onOpenCartDrawer: () => setIsCartOpen(true),
    onCloseCartDrawer: () => setIsCartOpen(false),
    onNavigateCustomUrl: handleNavigateCustomUrl,
    addToast,
  });

  const {
    handleGuardedNavigate,
    handleGuardedOpenBookingPage,
    handleGuardedOpenCart,
    handleOpenAuthForProtectedPage,
    handleOpenAuthFromNavbar,
    resumeAfterOwnerAuth,
  } = usePendingAuthResume({
    lang,
    activePage,
    currentUser: auth.currentUser,
    isStorageHydrated,
    isAuthResolved: auth.isAuthResolved,
    returnPageAfterAuth,
    setReturnPageAfterAuth,
    setPreFilledService,
    setIsCartOpen,
    handleNavigate,
    handleNavigateCustomUrl,
    handleOpenBookingPage,
    handleMergeCartOnUserLogin: cartState.handleMergeCartOnUserLogin,
    resumePendingAddToCart: cartState.resumePendingAddToCart,
    resumePendingBuyNow: cartState.resumePendingBuyNow,
    addToast,
  });

  const handleLoginWithCartMerge = (user: NonNullable<typeof auth.currentUser>) => {
    auth.handleLoginSuccess(user, { skipOwnerRedirect: true });
    resumeAfterOwnerAuth(user);
  };

  const handleRegisterWithCartMerge = (
    newUser: NonNullable<typeof auth.currentUser>,
    deduplicate: boolean
  ) => {
    auth.handleRegisterSuccess(newUser, deduplicate, { skipOwnerRedirect: true });
    resumeAfterOwnerAuth(newUser);
  };

  // Hydrate all persisted client data after mount (SSR-safe)
  const { hydrateDomainFromStorage } = domain;
  const { hydrateCartFromStorage } = cartState;
  const { hydrateAuthFromStorage } = auth;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      hydrateDomainFromStorage();
      hydrateCartFromStorage();
      hydrateAuthFromStorage();
      setIsStorageHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [hydrateDomainFromStorage, hydrateCartFromStorage, hydrateAuthFromStorage]);

  const handleSelectService = (serviceName: string) => {
    setPreFilledService(serviceName);
    handleGuardedOpenBookingPage(serviceName);
  };

  const effectiveCartOpen =
    Boolean(auth.currentUser) && activePage !== 'checkout' && isCartOpen;

  const isAuthFullPage =
    activePage === 'login' ||
    activePage === 'register';

  return (
    <div
      className="min-h-screen relative transition-colors duration-300 selection:bg-[var(--coral)] selection:text-[var(--on-coral)]"
      style={{
        backgroundColor: 'var(--bg)',
        color: 'var(--text)',
      }}
    >
      {!isAuthFullPage && (
        <Navbar
          lang={lang}
          onToggleLang={toggleLanguage}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          cartCount={cartState.totalCartCount}
          onOpenCart={handleGuardedOpenCart}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenLogin={() => handleOpenAuthFromNavbar('login')}
          onOpenRegister={() => handleOpenAuthFromNavbar('register')}
          onOpenAccount={() => handleNavigate('account')}
          onLogout={auth.handleUniversalLogout}
          currentUser={auth.currentUser}
          activePage={activePage}
          scrollSpyPage={scrollSpyPage}
          onNavigate={handleGuardedNavigate}
          onOpenBookingCode={(code) =>
            handleNavigateCustomUrl(`/lich-hen/${encodeURIComponent(code)}`)
          }
        />
      )}

      <main className="relative z-1">
        <AnimoraPageRenderer
          activePage={activePage}
          checkoutMode={checkoutMode}
          lang={lang}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          onToggleLang={toggleLanguage}
          addToast={addToast}
          isStorageHydrated={isStorageHydrated}
          isAuthResolved={auth.isAuthResolved}
          bookingUrlState={bookingUrlState}
          myBookingsUrlState={myBookingsUrlState}
          preFilledService={preFilledService}
          setPreFilledService={setPreFilledService}
          bookingTrigger={bookingTrigger}
          onNavigate={handleGuardedNavigate}
          onNavigateCustomUrl={handleNavigateCustomUrl}
          onOpenBookingPage={handleGuardedOpenBookingPage}
          onOpenAuthForProtectedPage={handleOpenAuthForProtectedPage}
          onSelectService={handleSelectService}
          onOpenCartDrawer={handleGuardedOpenCart}
          pets={domain.pets}
          vaccinations={domain.vaccinations}
          products={domain.products}
          bookings={domain.bookings}
          onAddBooking={domain.handleAddBooking}
          onUpdateBooking={domain.handleUpdateBooking}
          onUpdatePet={domain.handleUpdatePet}
          onAddPet={domain.handleAddPet}
          onDeletePet={domain.handleDeletePet}
          cart={cartState.cart}
          selectedCartKeys={cartState.selectedCartKeys}
          selectedCartItems={cartState.selectedCartItems}
          buyNowItem={cartState.buyNowItem}
          checkoutIntent={cartState.checkoutIntent}
          buyNowCoupon={cartState.buyNowCoupon}
          buyNowNote={cartState.buyNowNote}
          savedForLater={cartState.savedForLater}
          appliedCoupon={cartState.appliedCoupon}
          orderNote={cartState.orderNote}
          cartRedirectNotice={cartState.cartRedirectNotice}
          totalCartCount={cartState.totalCartCount}
          setAppliedCoupon={cartState.setAppliedCoupon}
          setOrderNote={cartState.setOrderNote}
          setBuyNowCoupon={cartState.setBuyNowCoupon}
          setBuyNowNote={cartState.setBuyNowNote}
          setCartRedirectNotice={cartState.setCartRedirectNotice}
          onAddToCart={cartState.handleAddToCart}
          onBuyNow={cartState.handleBuyNow}
          onStartCartCheckout={cartState.handleStartCartCheckout}
          onToggleCartItemSelection={cartState.handleToggleCartItemSelection}
          onToggleSelectAllCart={cartState.handleToggleSelectAllCart}
          onRemoveSelectedCartItems={cartState.handleRemoveSelectedCartItems}
          onUpdateBuyNowQuantity={cartState.handleUpdateBuyNowQuantity}
          onUpdateCartQuantity={cartState.handleUpdateCartQuantity}
          onSetCartQuantity={cartState.handleSetCartQuantity}
          onChangeCartItemSpec={cartState.handleChangeCartItemSpec}
          onRemoveItemWithUndo={cartState.handleRemoveItemWithUndo}
          onSaveForLater={cartState.handleSaveForLater}
          onMoveSavedToCart={cartState.handleMoveSavedToCart}
          onRemoveSavedItem={cartState.handleRemoveSavedItem}
          onAcceptCartPriceChange={cartState.handleAcceptCartPriceChange}
          onRefillPrescription={cartState.handleAddPrescriptionRefillToCart}
          onCompleteOrder={cartState.handleCompleteOrder}
          currentUser={auth.currentUser}
          registeredUsers={auth.registeredUsers}
          setReturnPageAfterAuth={setReturnPageAfterAuth}
          onAuthLoginSuccess={handleLoginWithCartMerge}
          onAuthRegisterSuccess={(newUser) =>
            handleRegisterWithCartMerge(newUser, true)
          }
          onAuthUpdateUser={(u) => auth.handleUpdateUser(u, true)}
          onAuthResetPasswordSuccess={(id, pwd) =>
            auth.handleResetPasswordSuccess(id, pwd, true)
          }
          onUniversalLogout={auth.handleUniversalLogout}
        />
      </main>

      {!isAuthFullPage && (
        <Footer
          lang={lang}
          darkMode={darkMode}
          onNavigate={handleGuardedNavigate}
          onShowToast={addToast}
        />
      )}

      {auth.currentUser && activePage !== 'checkout' && (
        <CartDrawer
          lang={lang}
          isOpen={effectiveCartOpen}
          onClose={() => setIsCartOpen(false)}
          cart={cartState.cart}
          selectedCartKeys={cartState.selectedCartKeys}
          products={domain.products}
          onToggleSelectItem={cartState.handleToggleCartItemSelection}
          onToggleSelectAll={cartState.handleToggleSelectAllCart}
          onUpdateQuantity={cartState.handleUpdateCartQuantity}
          onRemoveItemWithUndo={cartState.handleRemoveItemWithUndo}
          onAddToCart={cartState.handleAddToCart}
          onProceedToCheckout={cartState.handleStartCartCheckout}
          onNavigateUrl={handleNavigateCustomUrl}
          onContinueShopping={() => handleGuardedNavigate('shop')}
        />
      )}

      <SearchModal
        lang={lang}
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        products={domain.products}
        onNavigate={handleGuardedNavigate}
      />

      <LoginModal
        lang={lang}
        isOpen={isLoginOpen}
        initialMode={authModalMode}
        currentUser={auth.currentUser}
        registeredUsers={auth.registeredUsers}
        onClose={() => setIsLoginOpen(false)}
        onLoginSuccess={handleLoginWithCartMerge}
        onRegisterSuccess={(newUser) =>
          handleRegisterWithCartMerge(newUser, false)
        }
        onUpdateUser={(u) => auth.handleUpdateUser(u, false)}
        onLogout={auth.handleUniversalLogout}
        onResetPasswordSuccess={(id, pwd) =>
          auth.handleResetPasswordSuccess(id, pwd, false)
        }
      />

      {!isAuthFullPage && auth.currentUser?.role === 'owner' && (
        <AiPetCareChatWidget
          lang={lang}
          onNavigateUrl={handleNavigateCustomUrl}
        />
      )}
    </div>
  );
}
