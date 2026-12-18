'use client';

import { useState, useEffect, useRef } from 'react';
import {
  ShoppingBag,
  Menu,
  X,
  User,
  CalendarCheck,
  Package,
  PawPrint,
  LogOut,
  Search,
} from 'lucide-react';
import { Language, PageId, UserAccount } from '@/types';
import { translations } from '@/data/translations';
import LanguageSwitcher from '@/components/shared/LanguageSwitcher';
import ThemeToggle from '@/components/shared/ThemeToggle';
import { AnimoraNavAuth } from './AnimoraNavAuth';
import { CustomerNotificationBell } from './CustomerNotificationBell';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface NavbarProps {
  lang: Language;
  onToggleLang: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  cartCount: number;
  onOpenCart: () => void;
  onOpenSearch?: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenAccount: () => void;
  onLogout?: () => void;
  currentUser: UserAccount | null;
  activePage: PageId;
  scrollSpyPage?: PageId | null;
  onNavigate: (page: PageId) => void;
  onOpenBookingCode?: (bookingCode: string) => void;
  onOpenBookings?: () => void;
  onOpenOrderCode?: (orderCode: string) => void;
  onOpenOrders?: () => void;
  onOpenPetProfiles?: () => void;
}

export const Navbar = ({
  lang,
  onToggleLang,
  darkMode,
  onToggleDarkMode,
  cartCount,
  onOpenCart,
  onOpenSearch,
  onOpenLogin,
  onOpenRegister,
  onOpenAccount,
  onLogout,
  currentUser,
  activePage,
  onNavigate,
  onOpenBookingCode,
  onOpenBookings,
  onOpenOrderCode,
  onOpenOrders,
  onOpenPetProfiles,
}: NavbarProps) => {
  // Keep active navbar tab strictly tied to current page so it does not shift during home page scrolling
  const effectiveActivePage = activePage;
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [badgePop, setBadgePop] = useState(false);
  const prevCartCountRef = useRef(cartCount);
  const t = translations[lang].nav;

  useEffect(() => {
    if (cartCount > prevCartCountRef.current) {
      setBadgePop(true);
      const timer = window.setTimeout(() => setBadgePop(false), 260);
      prevCartCountRef.current = cartCount;
      return () => window.clearTimeout(timer);
    }
    prevCartCountRef.current = cartCount;
  }, [cartCount]);

  useEffect(() => {
    let rafId = 0;
    const syncScrolled = () => {
      rafId = 0;
      const next = window.scrollY > 8;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    const handleScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(syncScrolled);
      }
    };

    syncScrolled();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const navLinks: { id: PageId; name: string; shortName: string }[] = [
    { id: 'home', name: t.home, shortName: t.home },
    { id: 'about', name: t.about, shortName: t.about },
    { id: 'services', name: t.services, shortName: t.services },
    { id: 'shop', name: t.shop, shortName: t.shop },
  ];

  return (
    <>
    <header
      className={`fixed top-0 left-0 right-0 z-50 h-[var(--nav-h)] transition-[background-color,box-shadow,border-color] duration-200 flex items-center ${
        scrolled
          ? 'glass-card border-b shadow-md'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="shared-container w-full flex items-center justify-between gap-3 lg:gap-4">
        {/* Left: Brand Logo */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 sm:gap-3 group shrink-0 cursor-pointer"
        >
          <div
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border-2 transition-transform duration-300 group-hover:scale-105 shadow-md flex items-center justify-center shrink-0"
            style={{
              borderColor: 'var(--primary)',
              backgroundColor: 'transparent',
            }}
          >
            <img
              loading="eager"
              fetchPriority="high"
              decoding="sync"
              src="/assets/images/animora_pet_logo_1793179870995.jpg"
              alt="Animora Pet Care Logo"
              className="w-full h-full object-cover"
            />
          </div>
          <span
            className="font-heading text-xl sm:text-2xl font-extrabold tracking-tight pt-0.5 transition-colors duration-300"
            style={{ color: 'var(--primary)' }}
          >
            Animora
          </span>
        </button>

        {/* Center: Floating GLASS Pill Menu Container + Primary Booking CTA (Visible >= 960px) */}
        <div className="hidden min-[960px]:flex items-center gap-2">
          <nav className="flex items-center gap-0.5 p-1 rounded-full whitespace-nowrap transition-all duration-300 glass-pill">
            {navLinks.map((link) => {
              const isActive = effectiveActivePage === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  data-testid={`nav-link-${link.id}`}
                  onClick={() => onNavigate(link.id)}
                  className={`px-2.5 xl:px-3 py-1.5 rounded-full text-xs font-bold transition-all duration-300 whitespace-nowrap cursor-pointer ${
                    isActive ? 'shadow-sm' : 'hover:opacity-80'
                  }`}
                  style={{
                    backgroundColor: isActive ? 'var(--primary)' : 'transparent',
                    color: isActive ? 'var(--on-primary)' : 'var(--text)',
                  }}
                >
                  {link.name}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            data-testid="navbar-book-btn"
            onClick={() => onNavigate('booking')}
            className={`btn-primary px-3 xl:px-3.5 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
              effectiveActivePage === 'booking'
                ? 'ring-2 ring-[var(--coral)] ring-offset-1 ring-offset-[var(--surface)]'
                : ''
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'vi' ? 'Đặt lịch' : 'Book now'}</span>
          </button>
        </div>

        {/* Right: Action Buttons (Glass Pills) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Quick Search Trigger (Desktop / Tablet >= 640px, Ctrl+K) */}
          {onOpenSearch && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    data-testid="navbar-search-btn"
                    onClick={onOpenSearch}
                    className="hidden sm:flex w-8.5 h-8.5 rounded-full items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 glass-pill cursor-pointer"
                    aria-label={
                      lang === 'vi'
                        ? 'Tìm kiếm nhanh (Ctrl+K)'
                        : 'Quick search (Ctrl+K)'
                    }
                  />
                }
              >
                <Search className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {lang === 'vi' ? 'Tìm kiếm nhanh (Ctrl+K)' : 'Quick Search (Ctrl+K)'}
              </TooltipContent>
            </Tooltip>
          )}

          {/* Language Toggle with Subtle Tooltip */}
          <LanguageSwitcher
            lang={lang}
            onToggleLang={onToggleLang}
            tooltipId="navbar-lang-tooltip"
          />

          {/* Light/Dark Mode Toggle */}
          <ThemeToggle
            darkMode={darkMode}
            onToggleDarkMode={onToggleDarkMode}
          />

          {/* Shopping Cart Button (visible for both Guests & Members except on Checkout) */}
          {activePage !== 'checkout' && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    onClick={onOpenCart}
                    data-testid="navbar-cart-btn"
                    className="relative w-8.5 h-8.5 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 glass-pill cursor-pointer"
                    aria-label={lang === 'vi' ? `Giỏ hàng (${cartCount})` : `View Cart (${cartCount})`}
                  />
                }
              >
                <ShoppingBag className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                {cartCount > 0 && (
                  <span
                    data-testid="navbar-cart-badge"
                    className="absolute -top-1 -right-1 text-[10px] font-extrabold min-w-4.5 h-4.5 px-1 rounded-full flex items-center justify-center shadow-md"
                    style={{
                      backgroundColor: '#FF7F6B',
                      color: '#FFFFFF',
                      transform: badgePop ? 'scale(1.3)' : 'scale(1)',
                      transition: 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)',
                    }}
                  >
                    {cartCount}
                  </span>
                )}
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {lang === 'vi' ? `Giỏ hàng (${cartCount})` : `Cart (${cartCount})`}
              </TooltipContent>
            </Tooltip>
          )}

          {/* Customer Notification Bell */}
          <CustomerNotificationBell
            lang={lang}
            currentUser={currentUser}
            onOpenBookingCode={onOpenBookingCode}
            onOpenBookings={onOpenBookings}
            onOpenOrderCode={onOpenOrderCode}
            onOpenOrders={onOpenOrders}
            onOpenPetProfiles={onOpenPetProfiles}
            onOpenAccount={onOpenAccount}
          />

          {/* Auth Action Buttons (Desktop >= 640px) - Isolated Dynamic Island */}
          <AnimoraNavAuth
            currentUser={currentUser}
            lang={lang}
            activePage={activePage}
            onOpenLogin={onOpenLogin}
            onOpenRegister={onOpenRegister}
            onOpenAccount={onOpenAccount}
            onLogout={onLogout}
            onNavigate={onNavigate}
          />

          {/* Mobile Hamburger Toggle (Visible < 960px) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            className="min-[960px]:hidden w-9 h-9 rounded-full flex items-center justify-center transition-colors glass-pill cursor-pointer"
            style={{ color: 'var(--text)' }}
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X className="w-4.5 h-4.5" /> : <Menu className="w-4.5 h-4.5" />}
          </button>
        </div>
      </div>
    </header>

    {/* Mobile Glass Dropdown Panel (< 960px) rendered outside header to avoid backdrop-filter fixed-containment */}
    {mobileMenuOpen && (
      <>
        <div
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
          className="min-[960px]:hidden fixed inset-0 top-[var(--nav-h)] bg-black/25 backdrop-blur-[2px] z-40"
        />
        <div className="min-[960px]:hidden fixed top-[var(--nav-h)] left-0 right-0 p-4 z-50">
            <div className="shared-container">
              <div className="glass-card rounded-2xl p-4 space-y-2 shadow-2xl border max-h-[calc(100vh-var(--nav-h)-2rem)] overflow-y-auto scrollbar-thin">
                <button
                  type="button"
                  data-testid="mobile-nav-book-btn"
                  onClick={() => {
                    onNavigate('booking');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full btn-primary py-3 px-4 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 shadow-md cursor-pointer mb-1"
                >
                  <CalendarCheck className="w-4 h-4 shrink-0" />
                  <span>{lang === 'vi' ? 'Đặt lịch chăm sóc ngay' : 'Book appointment now'}</span>
                </button>
                {onOpenSearch && (
                  <button
                    type="button"
                    data-testid="mobile-nav-search-btn"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenSearch();
                    }}
                    className="w-full px-4 py-2.5 rounded-xl border text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer mb-1"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
                    <span>{lang === 'vi' ? 'Tìm sản phẩm, dịch vụ...' : 'Search products, services...'}</span>
                  </button>
                )}
                {navLinks.map((link) => {
                const isActive = effectiveActivePage === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => {
                      onNavigate(link.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full text-left block px-4 py-3 text-base font-bold rounded-xl transition-all cursor-pointer ${
                      isActive ? 'shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                    style={{
                      backgroundColor: isActive ? 'var(--primary)' : 'transparent',
                      color: isActive ? 'var(--on-primary)' : 'var(--text)',
                    }}
                  >
                    {link.name}
                  </button>
                );
              })}

              {/* Separator before personal / lookup links */}
              <div
                className="my-2 border-t"
                style={{ borderColor: 'var(--border)' }}
              />

              {currentUser ? (
                <>
                  {/* Authenticated Member Actions */}
                  <button
                    type="button"
                    data-testid="mobile-nav-pet-profiles"
                    onClick={() => {
                      onNavigate('pet-profiles');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left px-4 py-3 text-base font-bold rounded-xl flex items-center gap-2 transition-all cursor-pointer"
                    style={{
                      backgroundColor:
                        activePage === 'pet-profiles' ? 'var(--primary)' : 'transparent',
                      color:
                        activePage === 'pet-profiles' ? 'var(--on-primary)' : 'var(--text)',
                    }}
                  >
                    <PawPrint className="w-4 h-4 shrink-0" />
                    <span>{lang === 'vi' ? 'Hồ sơ thú cưng' : 'Pet profiles'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-nav-my-bookings"
                    onClick={() => {
                      onNavigate('my-bookings');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left px-4 py-3 text-base font-bold rounded-xl flex items-center gap-2 transition-all cursor-pointer"
                    style={{
                      backgroundColor:
                        activePage === 'my-bookings' ? 'var(--primary)' : 'transparent',
                      color:
                        activePage === 'my-bookings' ? 'var(--on-primary)' : 'var(--text)',
                    }}
                  >
                    <CalendarCheck className="w-4 h-4 shrink-0" />
                    <span>{lang === 'vi' ? 'Lịch hẹn của tôi' : 'My bookings'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-nav-my-orders"
                    onClick={() => {
                      onNavigate('my-orders');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left px-4 py-3 text-base font-bold rounded-xl flex items-center gap-2 transition-all cursor-pointer"
                    style={{
                      backgroundColor:
                        activePage === 'my-orders' ? 'var(--primary)' : 'transparent',
                      color:
                        activePage === 'my-orders' ? 'var(--on-primary)' : 'var(--text)',
                    }}
                  >
                    <Package className="w-4 h-4 shrink-0" />
                    <span>{lang === 'vi' ? 'Đơn hàng của tôi' : 'My orders'}</span>
                  </button>

                  {/* Member Account Button */}
                  <button
                    type="button"
                    data-testid="mobile-nav-account"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAccount();
                    }}
                    className="w-full btn-primary py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 mt-2 shadow-md cursor-pointer"
                  >
                    <User className="w-4 h-4" />
                    <span className="truncate">{currentUser.fullName}</span>
                  </button>

                  {/* Member Logout Button */}
                  {onLogout && (
                    <button
                      type="button"
                      data-testid="mobile-nav-logout"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border mt-1"
                      style={{
                        borderColor: 'var(--border)',
                        color: 'var(--coral)',
                        backgroundColor: 'var(--surface-2)',
                      }}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Đăng xuất' : 'Log out'}</span>
                    </button>
                  )}
                </>
              ) : (
                <div className="pt-1 space-y-2">
                  <button
                    type="button"
                    data-testid="mobile-nav-track-booking"
                    onClick={() => {
                      onNavigate('my-bookings');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left px-4 py-3 text-base font-bold rounded-xl flex items-center gap-2 transition-all cursor-pointer"
                    style={{
                      backgroundColor:
                        activePage === 'my-bookings' ? 'var(--primary)' : 'transparent',
                      color:
                        activePage === 'my-bookings' ? 'var(--on-primary)' : 'var(--text)',
                    }}
                  >
                    <CalendarCheck className="w-4 h-4 shrink-0" />
                    <span>{lang === 'vi' ? 'Tra cứu lịch hẹn' : 'Track booking'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-nav-login-btn"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenLogin();
                    }}
                    className="w-full btn-primary py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <User className="w-4 h-4" />
                    <span>{lang === 'vi' ? 'Đăng nhập' : 'Sign In'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-nav-register-btn"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenRegister();
                    }}
                    className="w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border"
                    style={{
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                      backgroundColor: 'var(--surface-2)',
                    }}
                  >
                    <span>
                      {lang === 'vi' ? 'Đăng ký thành viên' : 'Create Member Account'}
                    </span>
                  </button>
                </div>
              )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};

