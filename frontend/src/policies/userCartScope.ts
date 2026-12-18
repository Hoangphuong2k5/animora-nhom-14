import type { CartItem, UserAccount } from '@/types/animora.type';
import {
  getCartItemKey,
  safeGetSessionStorage,
  safeGetStorage,
  safeRemoveSessionStorage,
  safeSetSessionStorage,
  safeSetStorage,
} from '@/policies/cartLogic';
import { getAccountScopeId } from '@/policies/petOwnerScope';

const BUY_NOW_SCOPED_SESSION_KEY = 'animora_buy_now_session_v2';
const LEGACY_BUY_NOW_KEY = 'animora_buy_now_item_v1';
const LEGACY_CHECKOUT_INTENT_KEY = 'animora_checkout_intent_v1';
export const GUEST_CART_STORAGE_KEY = 'animora_cart_state_guest_v1';

export interface ScopedCartState {
  items: CartItem[];
  selectedKeys: string[];
  savedForLater: CartItem[];
  appliedCoupon: string;
  orderNote: string;
}

export interface ScopedBuyNowSession {
  ownerScopeId: string;
  item: CartItem | null;
  intent: 'cart' | 'buy-now';
  coupon: string;
  note: string;
}

export const EMPTY_SCOPED_CART_STATE: ScopedCartState = {
  items: [],
  selectedKeys: [],
  savedForLater: [],
  appliedCoupon: '',
  orderNote: '',
};

export function getScopedCartStateKey(
  user: UserAccount | null | undefined
): string | null {
  const scopeId = getAccountScopeId(user);
  return scopeId ? `animora_cart_state_u_${scopeId}` : null;
}

export function getScopedWishlistKey(
  user: UserAccount | null | undefined
): string {
  const scopeId = getAccountScopeId(user);
  return scopeId ? `animora_wishlist_u_${scopeId}` : 'animora_wishlist_guest';
}

export function loadScopedCartState(
  user: UserAccount | null | undefined
): ScopedCartState {
  const key = getScopedCartStateKey(user);
  if (!key) return { ...EMPTY_SCOPED_CART_STATE };

  const stored = safeGetStorage<Partial<ScopedCartState> | null>(key, null);
  if (!stored || typeof stored !== 'object') {
    return { ...EMPTY_SCOPED_CART_STATE };
  }

  const items = Array.isArray(stored.items) ? stored.items : [];
  const validKeys = items.map((item) =>
    getCartItemKey(item.productId, item.selectedSpec)
  );
  const validSet = new Set(validKeys);
  const selectedKeys = Array.isArray(stored.selectedKeys)
    ? stored.selectedKeys.filter((k) => validSet.has(k))
    : validKeys;

  return {
    items,
    selectedKeys,
    savedForLater: Array.isArray(stored.savedForLater) ? stored.savedForLater : [],
    appliedCoupon: typeof stored.appliedCoupon === 'string' ? stored.appliedCoupon : '',
    orderNote: typeof stored.orderNote === 'string' ? stored.orderNote : '',
  };
}

export function saveScopedCartState(
  user: UserAccount | null | undefined,
  state: ScopedCartState
): void {
  const key = getScopedCartStateKey(user);
  if (!key) return;
  safeSetStorage(key, state);
}

export function loadGuestCartState(): ScopedCartState {
  const stored = safeGetStorage<Partial<ScopedCartState> | null>(
    GUEST_CART_STORAGE_KEY,
    null
  );
  if (!stored || typeof stored !== 'object') {
    return { ...EMPTY_SCOPED_CART_STATE };
  }
  const items = Array.isArray(stored.items) ? stored.items : [];
  const validKeys = items.map((item) =>
    getCartItemKey(item.productId, item.selectedSpec)
  );
  const validSet = new Set(validKeys);
  const selectedKeys = Array.isArray(stored.selectedKeys)
    ? stored.selectedKeys.filter((k) => validSet.has(k))
    : validKeys;

  return {
    items,
    selectedKeys,
    savedForLater: Array.isArray(stored.savedForLater) ? stored.savedForLater : [],
    appliedCoupon: typeof stored.appliedCoupon === 'string' ? stored.appliedCoupon : '',
    orderNote: typeof stored.orderNote === 'string' ? stored.orderNote : '',
  };
}

export function saveGuestCartState(state: ScopedCartState): void {
  safeSetStorage(GUEST_CART_STORAGE_KEY, state);
}

export function clearGuestCartState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_CART_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadScopedBuyNowSession(
  user: UserAccount | null | undefined
): {
  item: CartItem | null;
  intent: 'cart' | 'buy-now';
  coupon: string;
  note: string;
} {
  const scopeId = getAccountScopeId(user);
  if (!scopeId) {
    return { item: null, intent: 'cart', coupon: '', note: '' };
  }
  const stored = safeGetSessionStorage<ScopedBuyNowSession | null>(
    BUY_NOW_SCOPED_SESSION_KEY,
    null
  );
  if (!stored || stored.ownerScopeId !== scopeId) {
    return { item: null, intent: 'cart', coupon: '', note: '' };
  }
  const hasValidItem = Boolean(stored.item);
  return {
    item: stored.item ?? null,
    intent: stored.intent === 'buy-now' && hasValidItem ? 'buy-now' : 'cart',
    coupon: typeof stored.coupon === 'string' ? stored.coupon : '',
    note: typeof stored.note === 'string' ? stored.note : '',
  };
}

export function saveScopedBuyNowSession(
  user: UserAccount | null | undefined,
  data: {
    item: CartItem | null;
    intent: 'cart' | 'buy-now';
    coupon?: string;
    note?: string;
  }
): void {
  const scopeId = getAccountScopeId(user);
  if (!scopeId) {
    clearScopedBuyNowSession();
    return;
  }
  const payload: ScopedBuyNowSession = {
    ownerScopeId: scopeId,
    item: data.item,
    intent: data.intent === 'buy-now' && Boolean(data.item) ? 'buy-now' : 'cart',
    coupon: data.coupon ?? '',
    note: data.note ?? '',
  };
  safeSetSessionStorage(BUY_NOW_SCOPED_SESSION_KEY, payload);
}

export function clearScopedBuyNowSession(): void {
  safeRemoveSessionStorage(BUY_NOW_SCOPED_SESSION_KEY);
  safeRemoveSessionStorage(LEGACY_BUY_NOW_KEY);
  safeRemoveSessionStorage(LEGACY_CHECKOUT_INTENT_KEY);
}

