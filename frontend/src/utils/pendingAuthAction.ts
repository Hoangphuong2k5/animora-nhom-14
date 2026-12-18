import type { AuthMode, Language } from '@/types/animora.type';

export const PENDING_AUTH_ACTION_SESSION_KEY = 'animora_pending_auth_action_v1';
export const PENDING_AUTH_ACTION_TTL_MS = 30 * 60 * 1000; // 30 phút

export type PendingAddToCartAction = {
  type: 'add_to_cart';
  productId: string;
  productName?: string;
  productNameEn?: string;
  quantity: number;
  selectedSpec?: string;
  returnUrl: string;
  createdAt: number;
};

export type PendingBuyNowAction = {
  type: 'buy_now';
  productId: string;
  productName?: string;
  productNameEn?: string;
  quantity: number;
  selectedSpec?: string;
  sourceUrl: string;
  createdAt: number;
};

export type PendingBookServiceAction = {
  type: 'book_service';
  serviceSlug?: string;
  serviceName?: string;
  serviceNameEn?: string;
  targetUrl: string;
  createdAt: number;
};

export type PendingOpenCartAction = {
  type: 'open_cart';
  targetUrl: string;
  createdAt: number;
};

export type PendingNavigateAction = {
  type: 'navigate';
  targetUrl: string;
  labelVi?: string;
  labelEn?: string;
  createdAt: number;
};

export type PendingAuthAction =
  | PendingAddToCartAction
  | PendingBuyNowAction
  | PendingBookServiceAction
  | PendingOpenCartAction
  | PendingNavigateAction;

export type PendingAuthActionInput =
  | (Omit<PendingAddToCartAction, 'createdAt'> & { createdAt?: number })
  | (Omit<PendingBuyNowAction, 'createdAt'> & { createdAt?: number })
  | (Omit<PendingBookServiceAction, 'createdAt'> & { createdAt?: number })
  | (Omit<PendingOpenCartAction, 'createdAt'> & { createdAt?: number })
  | (Omit<PendingNavigateAction, 'createdAt'> & { createdAt?: number });

const AUTH_PATH_PREFIXES = ['/dang-nhap', '/dang-ky', '/login', '/register'];

/**
 * Chỉ chấp nhận đường dẫn nội bộ hợp lệ (bắt đầu bằng '/', không phải '//' và không trỏ về trang auth).
 */
export function sanitizeInternalUrl(rawUrl: string | null | undefined): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;

  const qIdx = trimmed.indexOf('?');
  const hIdx = trimmed.indexOf('#');
  const cutIdx =
    qIdx >= 0 && hIdx >= 0 ? Math.min(qIdx, hIdx) : Math.max(qIdx, hIdx);
  const pathname = (cutIdx >= 0 ? trimmed.slice(0, cutIdx) : trimmed).toLowerCase();

  if (
    AUTH_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return null;
  }

  return trimmed;
}

export function resolveContinueUrlFromSearch(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    return sanitizeInternalUrl(params.get('continue'));
  } catch {
    return null;
  }
}

export function buildAuthUrlWithContinue(
  authPath: '/login' | '/register' | '/dang-nhap' | '/dang-ky',
  continueUrl?: string | null
): string {
  const safeContinue = sanitizeInternalUrl(continueUrl);
  if (!safeContinue) return authPath;
  return `${authPath}?continue=${encodeURIComponent(safeContinue)}`;
}

function getSessionStorageSafe(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isValidPendingAuthAction(value: unknown): value is PendingAuthAction {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj.createdAt !== 'number' || !Number.isFinite(obj.createdAt)) {
    return false;
  }
  switch (obj.type) {
    case 'add_to_cart':
      return (
        typeof obj.productId === 'string' &&
        obj.productId.trim().length > 0 &&
        typeof obj.quantity === 'number' &&
        obj.quantity >= 1 &&
        typeof obj.returnUrl === 'string'
      );
    case 'buy_now':
      return (
        typeof obj.productId === 'string' &&
        obj.productId.trim().length > 0 &&
        typeof obj.quantity === 'number' &&
        obj.quantity >= 1 &&
        typeof obj.sourceUrl === 'string'
      );
    case 'book_service':
    case 'open_cart':
    case 'navigate':
      return typeof obj.targetUrl === 'string' && obj.targetUrl.startsWith('/');
    default:
      return false;
  }
}

export function clearPendingAuthAction(): void {
  const storage = getSessionStorageSafe();
  if (!storage) return;
  try {
    storage.removeItem(PENDING_AUTH_ACTION_SESSION_KEY);
  } catch {
    // ignore storage quota/security errors
  }
}

export function savePendingAuthAction(
  input: PendingAuthActionInput
): PendingAuthAction | null {
  const createdAt = input.createdAt ?? Date.now();
  let normalized: PendingAuthAction;

  switch (input.type) {
    case 'add_to_cart':
      normalized = {
        ...input,
        quantity: Math.max(1, Math.floor(input.quantity || 1)),
        returnUrl: sanitizeInternalUrl(input.returnUrl) || '/cua-hang',
        createdAt,
      };
      break;
    case 'buy_now':
      normalized = {
        ...input,
        quantity: Math.max(1, Math.floor(input.quantity || 1)),
        sourceUrl: sanitizeInternalUrl(input.sourceUrl) || '/cua-hang',
        createdAt,
      };
      break;
    case 'book_service':
      normalized = {
        ...input,
        targetUrl: sanitizeInternalUrl(input.targetUrl) || '/dat-lich',
        createdAt,
      };
      break;
    case 'open_cart':
      normalized = {
        ...input,
        targetUrl: sanitizeInternalUrl(input.targetUrl) || '/gio-hang',
        createdAt,
      };
      break;
    case 'navigate': {
      const safeTarget = sanitizeInternalUrl(input.targetUrl);
      if (!safeTarget) return null;
      normalized = {
        ...input,
        targetUrl: safeTarget,
        createdAt,
      };
      break;
    }
  }

  const storage = getSessionStorageSafe();
  if (storage) {
    try {
      storage.setItem(PENDING_AUTH_ACTION_SESSION_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function readPendingAuthAction(now = Date.now()): PendingAuthAction | null {
  const storage = getSessionStorageSafe();
  if (!storage) return null;
  try {
    const raw = storage.getItem(PENDING_AUTH_ACTION_SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidPendingAuthAction(parsed)) {
      storage.removeItem(PENDING_AUTH_ACTION_SESSION_KEY);
      return null;
    }
    if (now - parsed.createdAt > PENDING_AUTH_ACTION_TTL_MS || now < parsed.createdAt - 60_000) {
      storage.removeItem(PENDING_AUTH_ACTION_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    clearPendingAuthAction();
    return null;
  }
}

export function consumePendingAuthAction(now = Date.now()): PendingAuthAction | null {
  const action = readPendingAuthAction(now);
  clearPendingAuthAction();
  return action;
}

export function getPendingAuthActionBannerText(
  action: PendingAuthAction,
  lang: Language,
  authMode: AuthMode = 'login'
): string {
  const isVi = lang === 'vi';
  const isRegister = authMode === 'register';
  const prefix = isVi
    ? isRegister
      ? 'Sau khi đăng ký, hệ thống sẽ'
      : 'Sau khi đăng nhập, hệ thống sẽ'
    : isRegister
      ? 'After creating your account, we will'
      : 'After signing in, we will';

  switch (action.type) {
    case 'add_to_cart': {
      const name =
        (!isVi && action.productNameEn ? action.productNameEn : action.productName) ||
        (isVi ? 'sản phẩm bạn đã chọn' : 'your selected product');
      const specSuffix = action.selectedSpec ? ` (${action.selectedSpec})` : '';
      const qtySuffix = action.quantity > 1 ? ` × ${action.quantity}` : '';
      return isVi
        ? `${prefix} tự động thêm "${name}${specSuffix}"${qtySuffix} vào giỏ hàng.`
        : `${prefix} automatically add "${name}${specSuffix}"${qtySuffix} to your cart.`;
    }
    case 'buy_now': {
      const name =
        (!isVi && action.productNameEn ? action.productNameEn : action.productName) ||
        (isVi ? 'sản phẩm bạn đã chọn' : 'your selected product');
      const specSuffix = action.selectedSpec ? ` (${action.selectedSpec})` : '';
      const qtySuffix = action.quantity > 1 ? ` × ${action.quantity}` : '';
      return isVi
        ? `${prefix} tiếp tục thanh toán ngay cho "${name}${specSuffix}"${qtySuffix}.`
        : `${prefix} take you straight to checkout for "${name}${specSuffix}"${qtySuffix}.`;
    }
    case 'book_service': {
      const srv =
        !isVi && action.serviceNameEn
          ? action.serviceNameEn
          : action.serviceName;
      if (srv) {
        return isVi
          ? `${prefix} tiếp tục đặt lịch dịch vụ "${srv}".`
          : `${prefix} continue booking "${srv}".`;
      }
      return isVi
        ? `${prefix} đưa bạn tiếp tục đặt lịch chăm sóc thú cưng.`
        : `${prefix} continue your pet care booking.`;
    }
    case 'open_cart':
      return isVi
        ? `${prefix} mở giỏ hàng để bạn tiếp tục mua sắm.`
        : `${prefix} open your cart so you can continue shopping.`;
    case 'navigate': {
      const targetLabel = isVi ? action.labelVi : action.labelEn;
      if (targetLabel) {
        return isVi
          ? `${prefix} tiếp tục chuyển đến mục ${targetLabel}.`
          : `${prefix} continue to ${targetLabel}.`;
      }
      return isVi
        ? `${prefix} đưa bạn quay lại trang bạn vừa chọn.`
        : `${prefix} return you to the page you selected.`;
    }
  }
}

