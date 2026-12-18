import { useState, useEffect, useCallback } from 'react';
import { PageId } from '@/types/animora.type';
import {
  parseServiceBookingUrl,
  resolveServiceSlugQuery,
} from '@/data/serviceBookingData';
import { parseMyBookingsUrl } from '@/utils/bookingHistoryUtils';

const PATH_TO_PAGE: Array<{ prefixes: string[]; page: PageId }> = [
  { prefixes: ['/gio-hang'], page: 'cart' },
  { prefixes: ['/don-hang'], page: 'my-orders' },
  { prefixes: ['/thanh-toan'], page: 'checkout' },
  { prefixes: ['/lich-hen'], page: 'my-bookings' },
  { prefixes: ['/dat-lich'], page: 'booking' },
  { prefixes: ['/dich-vu'], page: 'services' },
  { prefixes: ['/cua-hang'], page: 'shop' },
  { prefixes: ['/login', '/dang-nhap'], page: 'login' },
  { prefixes: ['/register', '/dang-ky'], page: 'register' },
  { prefixes: ['/tai-khoan', '/account'], page: 'account' },
  { prefixes: ['/ho-so-thu-cung', '/pet-profiles'], page: 'pet-profiles' },
  { prefixes: ['/ve-chung-toi', '/about'], page: 'about' },
];

function resolvePageFromPathname(path: string): PageId | null {
  for (const entry of PATH_TO_PAGE) {
    if (entry.prefixes.some((prefix) => path.startsWith(prefix))) {
      return entry.page;
    }
  }
  if (path === '/' || path === '') return 'home';
  return null;
}

const KNOWN_SUBPATH_PREFIXES = PATH_TO_PAGE.flatMap((entry) => entry.prefixes);

const PAGE_PUSH_CONFIG: Partial<
  Record<PageId, { path: string; checkExact?: boolean; aliases?: string[]; dispatchPopState?: boolean }>
> = {
  cart: { path: '/gio-hang', dispatchPopState: true },
  'my-orders': { path: '/don-hang', dispatchPopState: true },
  checkout: { path: '/thanh-toan', dispatchPopState: true },
  'my-bookings': { path: '/lich-hen', dispatchPopState: true },
  booking: { path: '/dat-lich', dispatchPopState: true },
  services: { path: '/dich-vu', checkExact: true, dispatchPopState: true },
  shop: { path: '/cua-hang', checkExact: true, dispatchPopState: true },
  about: { path: '/ve-chung-toi', dispatchPopState: true },
  login: { path: '/login', aliases: ['/dang-nhap'] },
  register: { path: '/register', aliases: ['/dang-ky'] },
  account: { path: '/tai-khoan', aliases: ['/account'] },
  'pet-profiles': { path: '/ho-so-thu-cung', aliases: ['/pet-profiles'] },
};

export type CheckoutMode = 'cart' | 'buy-now';

function parseCheckoutModeFromSearch(search: string): CheckoutMode {
  try {
    const params = new URLSearchParams(search);
    return params.get('mode') === 'buy-now' ? 'buy-now' : 'cart';
  } catch {
    return 'cart';
  }
}

/**
 * Manages client-side SPA page routing, URL synchronization (popstate/pushState),
 * and deep-link parsing for booking and adoption routes.
 */
export function useAnimoraRouter(initialPage: PageId) {
  const [activePage, setActivePage] = useState<PageId>(initialPage);
  const [checkoutMode, setCheckoutMode] = useState<CheckoutMode>('cart');
  const [returnPageAfterAuth, setReturnPageAfterAuth] = useState<PageId | null>(null);
  const scrollSpyPage = activePage;

  const [bookingUrlState, setBookingUrlState] = useState<
    ReturnType<typeof parseServiceBookingUrl>
  >({
    isBookingRoute: false,
    preselectedServiceSlug: null,
    isSuccessRoute: false,
  });

  const [myBookingsUrlState, setMyBookingsUrlState] = useState<
    ReturnType<typeof parseMyBookingsUrl>
  >({
    isMyBookingsRoute: false,
    detailCode: null,
    queryCode: null,
    action: 'list',
  });

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      setCheckoutMode(parseCheckoutModeFromSearch(window.location.search));
      setBookingUrlState(
        parseServiceBookingUrl(window.location.pathname, window.location.search)
      );
      setMyBookingsUrlState(
        parseMyBookingsUrl(window.location.pathname, window.location.search)
      );
      const matchedPage = resolvePageFromPathname(path);
      if (matchedPage) {
        setActivePage(matchedPage);
      }
    };

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) handlePopState();
    });
    window.addEventListener('popstate', handlePopState);
    return () => {
      cancelled = true;
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const handleNavigate = useCallback(
    (page: PageId) => {
      if (page === 'login' || page === 'register') {
        if (
          activePage === 'my-bookings' ||
          activePage === 'cart' ||
          activePage === 'checkout'
        ) {
          setReturnPageAfterAuth(activePage);
        }
      }

      const config = PAGE_PUSH_CONFIG[page];
      const currentPath = window.location.pathname;

      if (config) {
        const alreadyOnPath = config.checkExact
          ? currentPath === config.path
          : currentPath.startsWith(config.path) ||
            Boolean(config.aliases?.some((a) => currentPath.startsWith(a)));

        if (!alreadyOnPath) {
          const preserveAuthSearch =
            (page === 'login' || page === 'register') &&
            (activePage === 'login' || activePage === 'register')
              ? window.location.search
              : '';
          window.history.pushState({}, '', `${config.path}${preserveAuthSearch}`);
          if (config.dispatchPopState) {
            window.dispatchEvent(new PopStateEvent('popstate'));
          }
        }
      } else if (KNOWN_SUBPATH_PREFIXES.some((prefix) => currentPath.startsWith(prefix))) {
        window.history.pushState({}, '', '/');
      }

      setActivePage(page);
      window.scrollTo({ top: 0, left: 0 });
    },
    [activePage]
  );

  const handleNavigateCustomUrl = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
    const qIdx = path.indexOf('?');
    setCheckoutMode(
      parseCheckoutModeFromSearch(qIdx >= 0 ? path.slice(qIdx) : '')
    );
    const pathnameOnly = qIdx >= 0 ? path.slice(0, qIdx) : path;
    const matched = resolvePageFromPathname(pathnameOnly);
    if (matched) {
      setActivePage(matched);
    } else if (pathnameOnly === '/' || pathnameOnly === '') {
      setActivePage('home');
    }
    window.scrollTo({ top: 0, left: 0 });
  }, []);

  const handleOpenBookingPage = useCallback(
    (serviceSlugOrName?: string, doctorId?: string) => {
      const searchParams = new URLSearchParams();
      if (serviceSlugOrName && serviceSlugOrName.trim()) {
        const resolvedSlug = resolveServiceSlugQuery(serviceSlugOrName);
        searchParams.set('service', resolvedSlug);
      }
      if (doctorId && doctorId.trim()) {
        searchParams.set('doctor', doctorId.trim());
      }
      const query = searchParams.toString();
      const targetUrl = query ? `/dat-lich?${query}` : '/dat-lich';
      window.history.pushState({}, '', targetUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
      setActivePage('booking');
      window.scrollTo({ top: 0, left: 0 });
    },
    []
  );

  return {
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
  };
}

