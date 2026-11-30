import type { CartItem, Language, Product } from '@/types/animora.type';
import { SHOP_PRODUCTS } from '@/data/shopData';
import {
  buildBuyNowCartItem,
  clampQuantity,
  getCartItemKey,
  mergeGuestCartIntoUserCart,
  resolveProductSpecDetails,
} from '@/utils/cartLogic';
import {
  buildAuthUrlWithContinue,
  sanitizeInternalUrl,
  type PendingAddToCartAction,
  type PendingBuyNowAction,
} from '@/utils/pendingAuthAction';

export function upsertProductInCartList(
  prevCart: CartItem[],
  product: Product,
  quantity: number,
  selectedSpec?: string,
  prescriptionMeta?: { prescriptionId: string; prescriptionCode: string }
): CartItem[] {
  const resolved = resolveProductSpecDetails(product, selectedSpec, 'vi');
  const maxStock = resolved.stock > 0 ? resolved.stock : 25;
  const specVi = resolved.specLabelVi;
  const targetKey = getCartItemKey(product.id, specVi);

  const existing = prevCart.find(
    (item) =>
      getCartItemKey(
        item.productId,
        resolveProductSpecDetails(product, item.selectedSpec, 'vi').specLabelVi
      ) === targetKey
  );

  if (existing) {
    return prevCart.map((item) => {
      const itemSpecVi = resolveProductSpecDetails(
        product,
        item.selectedSpec,
        'vi'
      ).specLabelVi;
      if (getCartItemKey(item.productId, itemSpecVi) === targetKey) {
        return {
          ...item,
          product: {
            ...product,
            price: resolved.unitPrice,
            oldPrice: resolved.oldPrice,
          },
          selectedSpec: specVi,
          unitPriceAtAdd: resolved.unitPrice,
          quantity: clampQuantity(item.quantity + quantity, maxStock),
          ...(prescriptionMeta ?? {}),
        };
      }
      return item;
    });
  }

  return [
    ...prevCart,
    {
      productId: product.id,
      product: {
        ...product,
        price: resolved.unitPrice,
        oldPrice: resolved.oldPrice,
      },
      quantity: clampQuantity(quantity, maxStock),
      selectedSpec: specVi,
      unitPriceAtAdd: resolved.unitPrice,
      ...(prescriptionMeta ?? {}),
    },
  ];
}

export function resolveGuestShopReturnUrl(productSlug?: string): string {
  const fallback = productSlug
    ? `/cua-hang/${encodeURIComponent(productSlug)}`
    : '/cua-hang';

  if (typeof window === 'undefined') return fallback;
  const current = sanitizeInternalUrl(
    `${window.location.pathname}${window.location.search}`
  );
  if (
    current &&
    (current === '/' || current === '/cua-hang' || current.startsWith('/cua-hang/'))
  ) {
    return current;
  }
  return fallback;
}

export function findLiveCatalogProduct(
  products: Product[],
  productId: string
): Product | null {
  return (
    products.find((p) => p.id === productId) ||
    SHOP_PRODUCTS.find((p) => p.id === productId) ||
    null
  );
}

export function isProductSpecOutOfStock(
  product: Product,
  selectedSpec?: string
): boolean {
  const resolved = resolveProductSpecDetails(product, selectedSpec, 'vi');
  return (
    resolved.stock <= 0 ||
    product.stock === 0 ||
    Boolean(product.badges?.includes('out_of_stock'))
  );
}

export function buildGuestAddToCartRedirect(
  product: Product,
  quantity: number,
  selectedSpec?: string
): {
  actionInput: Omit<PendingAddToCartAction, 'createdAt'>;
  authUrl: string;
} {
  const resolved = resolveProductSpecDetails(product, selectedSpec, 'vi');
  const returnUrl = resolveGuestShopReturnUrl(product.slug);
  return {
    actionInput: {
      type: 'add_to_cart',
      productId: product.id,
      productName: product.name,
      productNameEn: product.nameEn,
      quantity: Math.max(1, Math.floor(quantity || 1)),
      selectedSpec: resolved.specLabelVi,
      returnUrl,
    },
    authUrl: buildAuthUrlWithContinue('/dang-nhap', returnUrl),
  };
}

export function buildGuestBuyNowRedirect(
  product: Product,
  products: Product[],
  quantity: number,
  selectedSpec?: string
): {
  outOfStock: boolean;
  actionInput?: Omit<PendingBuyNowAction, 'createdAt'>;
  authUrl?: string;
} {
  const liveProd = findLiveCatalogProduct(products, product.id) || product;
  if (isProductSpecOutOfStock(liveProd, selectedSpec)) {
    return { outOfStock: true };
  }
  const resolved = resolveProductSpecDetails(liveProd, selectedSpec, 'vi');
  const sourceUrl = liveProd.slug
    ? `/cua-hang/${encodeURIComponent(liveProd.slug)}`
    : '/cua-hang';

  return {
    outOfStock: false,
    actionInput: {
      type: 'buy_now',
      productId: liveProd.id,
      productName: liveProd.name,
      productNameEn: liveProd.nameEn,
      quantity: Math.max(1, Math.floor(quantity || 1)),
      selectedSpec: resolved.specLabelVi,
      sourceUrl,
    },
    authUrl: buildAuthUrlWithContinue('/dang-nhap', '/thanh-toan?mode=buy-now'),
  };
}

export function applyPendingAddToCartToUserCart(
  savedUserCart: CartItem[],
  guestCart: CartItem[],
  products: Product[],
  payload: Pick<PendingAddToCartAction, 'productId' | 'quantity' | 'selectedSpec'>,
  lang: Language = 'vi'
): {
  ok: boolean;
  reason?: 'not_found' | 'prescription' | 'out_of_stock';
  mergedCart: CartItem[];
  nextSelectedKeys: string[];
  displayName?: string;
} {
  const baseMerged = mergeGuestCartIntoUserCart(savedUserCart, guestCart, products);
  const baseKeys = baseMerged.map((it) => getCartItemKey(it.productId, it.selectedSpec));

  const liveProd = findLiveCatalogProduct(products, payload.productId);
  if (!liveProd) {
    return { ok: false, reason: 'not_found', mergedCart: baseMerged, nextSelectedKeys: baseKeys };
  }
  if (liveProd.requiresPrescription) {
    return {
      ok: false,
      reason: 'prescription',
      mergedCart: baseMerged,
      nextSelectedKeys: baseKeys,
    };
  }
  if (isProductSpecOutOfStock(liveProd, payload.selectedSpec)) {
    return {
      ok: false,
      reason: 'out_of_stock',
      mergedCart: baseMerged,
      nextSelectedKeys: baseKeys,
    };
  }

  const nextCart = upsertProductInCartList(
    baseMerged,
    liveProd,
    payload.quantity,
    payload.selectedSpec
  );
  const resolvedSpecVi = resolveProductSpecDetails(
    liveProd,
    payload.selectedSpec,
    'vi'
  ).specLabelVi;
  const addedKey = getCartItemKey(liveProd.id, resolvedSpecVi);
  const nextSelectedKeys = Array.from(new Set([...baseKeys, addedKey]));
  const displayName = lang === 'en' && liveProd.nameEn ? liveProd.nameEn : liveProd.name;

  return {
    ok: true,
    mergedCart: nextCart,
    nextSelectedKeys,
    displayName,
  };
}

export function resolvePendingBuyNowCartItem(
  products: Product[],
  payload: Pick<PendingBuyNowAction, 'productId' | 'quantity' | 'selectedSpec'>,
  lang: Language = 'vi'
): {
  ok: boolean;
  reason?: 'not_found' | 'prescription' | 'out_of_stock';
  item?: CartItem;
  displayName?: string;
} {
  const liveProd = findLiveCatalogProduct(products, payload.productId);
  if (!liveProd) return { ok: false, reason: 'not_found' };
  if (liveProd.requiresPrescription) return { ok: false, reason: 'prescription' };
  if (isProductSpecOutOfStock(liveProd, payload.selectedSpec)) {
    return { ok: false, reason: 'out_of_stock' };
  }

  const item = buildBuyNowCartItem(liveProd, payload.quantity, payload.selectedSpec);
  const displayName = lang === 'en' && liveProd.nameEn ? liveProd.nameEn : liveProd.name;
  return { ok: true, item, displayName };
}

