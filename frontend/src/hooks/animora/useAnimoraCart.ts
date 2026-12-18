import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/services/animora/apiClient';
import {
  CartItem,
  Language,
  PageId,
  Product,
  UserAccount,
} from '@/types/animora.type';
import { translations } from '@/data/translations';
import { UNDO_TOAST_DURATION_MS } from '@/constants/cart.constant';
import {
  acceptCartItemPriceChange,
  buildBuyNowCartItem,
  changeCartItemSpec,
  clampQuantity,
  filterSelectedCartItems,
  getCartItemKey,
  mergeGuestCartIntoUserCart,
  removeCheckedOutCartItems,
  resolveProductSpecDetails,
} from '@/policies/cartLogic';
import {
  savePendingAuthAction,
  type PendingAddToCartAction,
  type PendingBuyNowAction,
} from '@/utils/pendingAuthAction';
import {
  GUEST_CART_STORAGE_KEY,
  clearGuestCartState,
  clearScopedBuyNowSession,
  getScopedCartStateKey,
  loadGuestCartState,
  loadScopedBuyNowSession,
  loadScopedCartState,
  saveGuestCartState,
  saveScopedBuyNowSession,
  saveScopedCartState,
} from '@/policies/userCartScope';
import {
  applyPendingAddToCartToUserCart,
  buildGuestBuyNowRedirect,
  resolvePendingBuyNowCartItem,
  upsertProductInCartList,
} from './cartPendingActions';
import { ToastOptions } from './useAnimoraPreferences';
import type { Prescription } from '@/types/expert.type';
import { ORDERS_SYNC_EVENT } from '@/sync/orderSync';
import {
  addCartItemApi,
  fetchCartApi,
  removeCartItemApi,
  updateCartItemApi,
  type BackendCartItemDTO,
} from '@/services/animora/cartApi';
import { createOrderApi } from '@/services/animora/orderApi';
import { createPayosPaymentLinkApi } from '@/services/animora/paymentApi';

interface UseAnimoraCartParams {
  lang: Language;
  activePage: PageId;
  products: Product[];
  currentUser: UserAccount | null;
  isStorageHydrated: boolean;
  onOpenCartDrawer: () => void;
  onCloseCartDrawer: () => void;
  onNavigateCustomUrl: (path: string) => void;
  addToast: (text: string, options?: ToastOptions) => void;
}

/**
 * Manages shopping cart, saved-for-later items, coupons, order notes,
 * and guest-to-user cart merging with localStorage sync.
 */
export function useAnimoraCart({
  lang,
  activePage,
  products,
  currentUser,
  isStorageHydrated,
  onOpenCartDrawer,
  onCloseCartDrawer,
  onNavigateCustomUrl,
  addToast,
}: UseAnimoraCartParams) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRef = useRef<CartItem[]>([]);
  const productsRef = useRef<Product[]>(products);
  const cartItemIdByProductRef = useRef<Map<string, number>>(new Map());
  const loadedCartScopeKeyRef = useRef<string | null>(null);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);
  const [selectedCartKeys, setSelectedCartKeys] = useState<string[]>([]);
  const [savedForLater, setSavedForLater] = useState<CartItem[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<string>('');
  const [orderNote, setOrderNote] = useState<string>('');
  const [cartRedirectNotice, setCartRedirectNotice] = useState<string | null>(null);
  const [buyNowItem, setBuyNowItem] = useState<CartItem | null>(null);
  const [checkoutIntent, setCheckoutIntent] = useState<'cart' | 'buy-now'>('cart');
  const [buyNowCoupon, setBuyNowCoupon] = useState<string>('');
  const [buyNowNote, setBuyNowNote] = useState<string>('');

  const mapBackendCartItems = useCallback(
    (rows: BackendCartItemDTO[]): CartItem[] => {
      const nextMap = new Map<string, number>();
      const mapped: CartItem[] = rows.map((row) => {
        const pidStr = String(row.product_id);
        nextMap.set(pidStr, row.cart_item_id);
        const matchedProd = productsRef.current.find((p) => p.id === pidStr);
        const prod: Product = matchedProd || {
          id: pidStr,
          slug: row.product_code?.toLowerCase() || pidStr,
          name: row.product_name,
          price: Number(row.unit_price || 0),
          category: row.requires_prescription ? 'medicine' : 'care',
          brand: row.brand || undefined,
          spec: row.unit_name || undefined,
          image:
            row.thumbnail_url ||
            (row.requires_prescription
              ? '/assets/products/rx-synulox-250mg.png'
              : '/assets/products/nutripet-organic-2kg.png'),
          stock: Number(row.stock_quantity || 0),
          description: '',
          rating: 5,
          requiresPrescription: Boolean(row.requires_prescription),
        };
        return {
          productId: pidStr,
          product: prod,
          quantity: Number(row.quantity || 1),
          selectedSpec: prod.spec,
          unitPriceAtAdd: Number(row.unit_price || prod.price),
          prescriptionId: row.prescription_item_id ? String(row.prescription_item_id) : undefined,
          prescriptionCode: row.prescription_code || undefined,
        };
      });
      cartItemIdByProductRef.current = nextMap;
      return mapped;
    },
    []
  );

  const syncCartFromBackend = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await fetchCartApi();
      const mapped = mapBackendCartItems(res.items || []);
      cartRef.current = mapped;
      setCart(mapped);
      setSelectedCartKeys((prev) => {
        const validKeys = mapped.map((i) => getCartItemKey(i.productId, i.selectedSpec));
        if (prev.length === 0) return validKeys;
        const retained = prev.filter((k) => validKeys.includes(k));
        return retained.length > 0 ? retained : validKeys;
      });
    } catch {
      // keep existing UI state if unauthenticated / network transient
    }
  }, [currentUser, mapBackendCartItems]);

  const hydrateCartFromStorage = useCallback(() => {
    void syncCartFromBackend();
  }, [syncCartFromBackend]);

  // Đồng bộ giỏ hàng thật từ SQL Server (/api/v1/cart) theo tài khoản hoặc giỏ cục bộ của Guest
  useEffect(() => {
    if (!isStorageHydrated) return;
    let cancelled = false;
    const scopeKey = currentUser
      ? getScopedCartStateKey(currentUser)
      : GUEST_CART_STORAGE_KEY;
    loadedCartScopeKeyRef.current = scopeKey;

    queueMicrotask(() => {
      if (cancelled) return;
      if (!currentUser) {
        const guestCart = loadGuestCartState();
        cartRef.current = guestCart.items;
        cartItemIdByProductRef.current.clear();
        setCart(guestCart.items);
        setSelectedCartKeys(guestCart.selectedKeys);
        setSavedForLater(guestCart.savedForLater);
        setAppliedCoupon(guestCart.appliedCoupon);
        setOrderNote(guestCart.orderNote);
        setBuyNowItem(null);
        setCheckoutIntent('cart');
        setBuyNowCoupon('');
        setBuyNowNote('');
        clearScopedBuyNowSession();
        return;
      }

      const scoped = loadScopedCartState(currentUser);
      const guestCart = loadGuestCartState();
      const hasGuestItems = guestCart.items.length > 0;
      const hasGuestSaved = guestCart.savedForLater.length > 0;

      if (hasGuestItems || hasGuestSaved) {
        clearGuestCartState();
      }

      const mergedSaved = [
        ...scoped.savedForLater,
        ...guestCart.savedForLater.filter(
          (g) =>
            !scoped.savedForLater.some(
              (s) =>
                getCartItemKey(s.productId, s.selectedSpec) ===
                getCartItemKey(g.productId, g.selectedSpec)
            )
        ),
      ];
      setSavedForLater(mergedSaved);
      setAppliedCoupon('');
      setOrderNote(scoped.orderNote || guestCart.orderNote || '');

      const scopedBuyNow = loadScopedBuyNowSession(currentUser);
      setBuyNowItem(scopedBuyNow.item);
      setCheckoutIntent(scopedBuyNow.intent);
      setBuyNowCoupon(scopedBuyNow.coupon);
      setBuyNowNote(scopedBuyNow.note);

      if (hasGuestItems) {
        const mergedLocal = mergeGuestCartIntoUserCart(
          scoped.items,
          guestCart.items,
          productsRef.current
        );
        const mergedKeys = Array.from(
          new Set([...scoped.selectedKeys, ...guestCart.selectedKeys])
        ).filter((k) =>
          mergedLocal.some(
            (i) => getCartItemKey(i.productId, i.selectedSpec) === k
          )
        );
        cartRef.current = mergedLocal;
        setCart(mergedLocal);
        setSelectedCartKeys(
          mergedKeys.length > 0
            ? mergedKeys
            : mergedLocal.map((i) => getCartItemKey(i.productId, i.selectedSpec))
        );

        const syncPromises = guestCart.items
          .map((item) => {
            const numericProdId = Number(item.productId);
            if (!Number.isInteger(numericProdId) || numericProdId <= 0) {
              return null;
            }
            return addCartItemApi({
              productId: numericProdId,
              quantity: item.quantity,
            }).catch(() => null);
          })
          .filter(Boolean);

        void Promise.all(syncPromises).finally(() => {
          if (!cancelled) {
            void syncCartFromBackend();
          }
        });
      } else {
        void syncCartFromBackend();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentUser, isStorageHydrated, syncCartFromBackend]);

  useEffect(() => {
    cartRef.current = cart;
    if (!isStorageHydrated) return;
    if (!currentUser) {
      if (loadedCartScopeKeyRef.current !== GUEST_CART_STORAGE_KEY) return;
      saveGuestCartState({
        items: cart,
        selectedKeys: selectedCartKeys,
        savedForLater,
        appliedCoupon,
        orderNote,
      });
      return;
    }
    if (loadedCartScopeKeyRef.current !== getScopedCartStateKey(currentUser)) {
      return;
    }
    saveScopedCartState(currentUser, {
      items: cart,
      selectedKeys: selectedCartKeys,
      savedForLater,
      appliedCoupon: '',
      orderNote,
    });
  }, [
    cart,
    selectedCartKeys,
    savedForLater,
    appliedCoupon,
    orderNote,
    currentUser,
    isStorageHydrated,
  ]);

  useEffect(() => {
    if (!isStorageHydrated || !currentUser) return;
    if (loadedCartScopeKeyRef.current !== getScopedCartStateKey(currentUser)) {
      return;
    }
    saveScopedBuyNowSession(currentUser, {
      item: buyNowItem,
      intent: checkoutIntent,
      coupon: buyNowCoupon,
      note: buyNowNote,
    });
  }, [
    buyNowItem,
    checkoutIntent,
    buyNowCoupon,
    buyNowNote,
    currentUser,
    isStorageHydrated,
  ]);

  const handleMergeCartOnUserLogin = useCallback(
    (user: UserAccount) => {
      const scopeKey = getScopedCartStateKey(user);
      loadedCartScopeKeyRef.current = scopeKey;
      const scoped = loadScopedCartState(user);
      const guestCart = loadGuestCartState();
      const hasGuestItems = guestCart.items.length > 0;
      const hasGuestSaved = guestCart.savedForLater.length > 0;

      if (hasGuestItems || hasGuestSaved) {
        clearGuestCartState();
      }

      const mergedItems = hasGuestItems
        ? mergeGuestCartIntoUserCart(scoped.items, guestCart.items, productsRef.current)
        : scoped.items;
      const mergedSelectedKeys = Array.from(
        new Set([...scoped.selectedKeys, ...guestCart.selectedKeys])
      ).filter((k) =>
        mergedItems.some((i) => getCartItemKey(i.productId, i.selectedSpec) === k)
      );
      const mergedSaved = [
        ...scoped.savedForLater,
        ...guestCart.savedForLater.filter(
          (g) =>
            !scoped.savedForLater.some(
              (s) =>
                getCartItemKey(s.productId, s.selectedSpec) ===
                getCartItemKey(g.productId, g.selectedSpec)
            )
        ),
      ];

      cartRef.current = mergedItems;
      saveScopedCartState(user, {
        items: mergedItems,
        selectedKeys:
          mergedSelectedKeys.length > 0
            ? mergedSelectedKeys
            : mergedItems.map((i) => getCartItemKey(i.productId, i.selectedSpec)),
        savedForLater: mergedSaved,
        appliedCoupon: '',
        orderNote: scoped.orderNote || guestCart.orderNote || '',
      });
      setCart(mergedItems);
      setSelectedCartKeys(
        mergedSelectedKeys.length > 0
          ? mergedSelectedKeys
          : mergedItems.map((i) => getCartItemKey(i.productId, i.selectedSpec))
      );
      setSavedForLater(mergedSaved);
      setAppliedCoupon('');
      setOrderNote(scoped.orderNote || guestCart.orderNote || '');

      const scopedBuyNow = loadScopedBuyNowSession(user);
      setBuyNowItem(scopedBuyNow.item);
      setCheckoutIntent(scopedBuyNow.intent);
      setBuyNowCoupon(scopedBuyNow.coupon);
      setBuyNowNote(scopedBuyNow.note);

      if (hasGuestItems) {
        void Promise.all(
          guestCart.items
            .map((item) => {
              const numericProdId = Number(item.productId);
              if (!Number.isInteger(numericProdId) || numericProdId <= 0) return null;
              return addCartItemApi({
                productId: numericProdId,
                quantity: item.quantity,
              }).catch(() => null);
            })
            .filter(Boolean)
        ).finally(() => {
          void syncCartFromBackend();
        });
      }
    },
    [syncCartFromBackend]
  );

  const resumePendingAddToCart = useCallback(
    (user: UserAccount, action: PendingAddToCartAction) => {
      const scopeKey = getScopedCartStateKey(user);
      loadedCartScopeKeyRef.current = scopeKey;
      const scoped = loadScopedCartState(user);
      const guestCart = loadGuestCartState();
      if (guestCart.items.length > 0) {
        clearGuestCartState();
      }
      const result = applyPendingAddToCartToUserCart(
        scoped.items,
        guestCart.items,
        products,
        action,
        lang
      );
      const nextSelectedKeys = Array.from(
        new Set([...scoped.selectedKeys, ...guestCart.selectedKeys, ...result.nextSelectedKeys])
      ).filter((k) =>
        result.mergedCart.some(
          (item) => getCartItemKey(item.productId, item.selectedSpec) === k
        )
      );
      cartRef.current = result.mergedCart;
      saveScopedCartState(user, {
        ...scoped,
        items: result.mergedCart,
        selectedKeys: nextSelectedKeys,
      });
      setCart(result.mergedCart);
      setSelectedCartKeys(nextSelectedKeys);
      setSavedForLater(scoped.savedForLater);
      setAppliedCoupon('');
      setOrderNote(scoped.orderNote);

      if (result.ok) {
        const itemsToPush: Array<{ productId: number; quantity: number }> = [];
        const pendingProdId = Number(action.productId);
        if (Number.isInteger(pendingProdId) && pendingProdId > 0) {
          itemsToPush.push({ productId: pendingProdId, quantity: action.quantity });
        }
        for (const g of guestCart.items) {
          const gid = Number(g.productId);
          if (Number.isInteger(gid) && gid > 0) {
            itemsToPush.push({ productId: gid, quantity: g.quantity });
          }
        }
        if (itemsToPush.length > 0) {
          void Promise.all(
            itemsToPush.map((p) => addCartItemApi(p).catch(() => null))
          ).finally(() => {
            void syncCartFromBackend();
          });
        }
      }

      onNavigateCustomUrl(action.returnUrl);
      if (result.ok) {
        if (
          !action.returnUrl.startsWith('/gio-hang') &&
          !action.returnUrl.startsWith('/thanh-toan')
        ) {
          onOpenCartDrawer();
        }
        addToast(
          lang === 'vi'
            ? `Đã thêm "${result.displayName}" vào giỏ hàng!`
            : `Added "${result.displayName}" to your cart!`
        );
      } else if (result.reason === 'out_of_stock') {
        addToast(
          lang === 'vi'
            ? 'Sản phẩm bạn vừa chọn hiện đã hết hàng.'
            : 'Your selected product is currently out of stock.'
        );
      } else if (result.reason === 'prescription') {
        addToast(
          lang === 'vi'
            ? 'Thuốc kê đơn chỉ được mua từ đơn thuốc hợp lệ tại mục Hồ sơ thú cưng.'
            : 'Prescription medicine can only be ordered via Pet Profiles.'
        );
      }
    },
    [addToast, lang, onNavigateCustomUrl, onOpenCartDrawer, products, syncCartFromBackend]
  );

  const resumePendingBuyNow = useCallback(
    (user: UserAccount, action: PendingBuyNowAction) => {
      handleMergeCartOnUserLogin(user);
      const result = resolvePendingBuyNowCartItem(products, action, lang);
      if (!result.ok || !result.item) {
        onNavigateCustomUrl(
          result.reason === 'prescription' ? '/ho-so-thu-cung' : action.sourceUrl
        );
        addToast(
          result.reason === 'prescription'
            ? lang === 'vi'
              ? 'Thuốc kê đơn chỉ được mua từ đơn thuốc hợp lệ tại mục Hồ sơ thú cưng.'
              : 'Prescription medicine can only be ordered via Pet Profiles.'
            : lang === 'vi'
              ? 'Sản phẩm hiện đã hết hàng, vui lòng chọn sản phẩm khác.'
              : 'This product is currently out of stock.'
        );
        return;
      }

      setBuyNowItem(result.item);
      setCheckoutIntent('buy-now');
      setBuyNowCoupon('');
      setBuyNowNote('');
      saveScopedBuyNowSession(user, {
        item: result.item,
        intent: 'buy-now',
        coupon: '',
        note: '',
      });
      onCloseCartDrawer();
      onNavigateCustomUrl('/thanh-toan?mode=buy-now');
      addToast(
        lang === 'vi'
          ? `Tiếp tục thanh toán cho "${result.displayName}".`
          : `Continuing to checkout for "${result.displayName}".`
      );
    },
    [
      addToast,
      handleMergeCartOnUserLogin,
      lang,
      onCloseCartDrawer,
      onNavigateCustomUrl,
      products,
    ]
  );

  const selectedCartItems = useMemo(
    () => filterSelectedCartItems(cart, selectedCartKeys),
    [cart, selectedCartKeys]
  );

  const handleToggleCartItemSelection = useCallback((itemKey: string) => {
    setSelectedCartKeys((prev) =>
      prev.includes(itemKey)
        ? prev.filter((k) => k !== itemKey)
        : [...prev, itemKey]
    );
  }, []);

  const handleToggleSelectAllCart = useCallback(
    (selectAll: boolean) => {
      if (selectAll) {
        setSelectedCartKeys(
          cart.map((item) => getCartItemKey(item.productId, item.selectedSpec))
        );
      } else {
        setSelectedCartKeys([]);
      }
    },
    [cart]
  );

  const handleRemoveSelectedCartItems = useCallback(() => {
    if (selectedCartItems.length === 0) return;
    const removedItems = [...selectedCartItems];
    const removedCount = removedItems.length;
    const cartItemIdsToDelete = removedItems
      .map((item) => cartItemIdByProductRef.current.get(item.productId))
      .filter((id): id is number => typeof id === 'number' && id > 0);

    setCart((prev) => removeCheckedOutCartItems(prev, removedItems));
    setSelectedCartKeys([]);

    if (currentUser && cartItemIdsToDelete.length > 0) {
      void Promise.all(cartItemIdsToDelete.map((id) => removeCartItemApi(id)))
        .then(() => syncCartFromBackend())
        .catch(() => {
          addToast(
            lang === 'vi'
              ? 'Không thể đồng bộ xóa một số sản phẩm trên máy chủ.'
              : 'Failed to sync removal of some items with the server.'
          );
          void syncCartFromBackend();
        });
    }

    addToast(
      lang === 'vi'
        ? `Đã xóa ${removedCount} sản phẩm đã chọn khỏi giỏ hàng.`
        : `Removed ${removedCount} selected items from your cart.`
    );
  }, [addToast, currentUser, lang, selectedCartItems, syncCartFromBackend]);

  const handleStartCartCheckout = useCallback(() => {
    if (selectedCartItems.length === 0) {
      addToast(
        lang === 'vi'
          ? 'Vui lòng tích chọn ít nhất 1 sản phẩm để thanh toán.'
          : 'Please select at least 1 item to proceed to checkout.'
      );
      return;
    }
    if (!currentUser) {
      savePendingAuthAction({
        type: 'navigate',
        targetUrl: '/thanh-toan',
        labelVi: 'Thanh toán đơn hàng',
        labelEn: 'Order checkout',
      });
      addToast(
        lang === 'vi'
          ? 'Vui lòng đăng nhập để tiến hành thanh toán — giỏ hàng của bạn đã được giữ nguyên.'
          : 'Please sign in to proceed to checkout — your cart items are saved.'
      );
      onCloseCartDrawer();
      onNavigateCustomUrl(`/login?continue=${encodeURIComponent('/thanh-toan')}`);
      return;
    }
    setCheckoutIntent('cart');
    setBuyNowItem(null);
    saveScopedBuyNowSession(currentUser, { item: null, intent: 'cart' });
    onCloseCartDrawer();
    onNavigateCustomUrl('/thanh-toan');
  }, [
    addToast,
    currentUser,
    lang,
    onCloseCartDrawer,
    onNavigateCustomUrl,
    selectedCartItems.length,
  ]);

  const handleAddToCart = useCallback(
    (product: Product, quantity = 1, selectedSpec?: string): boolean => {
      if (product.requiresPrescription) {
        addToast(
          lang === 'vi'
            ? 'Thuốc kê đơn chỉ được mua từ đơn thuốc hợp lệ của Bác sĩ tại mục Hồ sơ thú cưng.'
            : 'Prescription medicine can only be ordered via a valid Vet prescription in Pet Profiles.'
        );
        return false;
      }
      const resolvedSpecVi = resolveProductSpecDetails(
        product,
        selectedSpec,
        'vi'
      ).specLabelVi;
      const addedKey = getCartItemKey(product.id, resolvedSpecVi);
      setCart((prev) => upsertProductInCartList(prev, product, quantity, selectedSpec));
      setSelectedCartKeys((prev) =>
        prev.includes(addedKey) ? prev : [...prev, addedKey]
      );
      if (currentUser) {
        const numericProdId = Number(product.id);
        if (Number.isInteger(numericProdId) && numericProdId > 0) {
          void addCartItemApi({ productId: numericProdId, quantity })
            .then(() => syncCartFromBackend())
            .catch((err) => {
              addToast(
                err instanceof Error
                  ? err.message
                  : lang === 'vi'
                    ? 'Không thể đồng bộ giỏ hàng lên máy chủ.'
                    : 'Failed to sync cart item.'
              );
              void syncCartFromBackend();
            });
        }
      }
      if (activePage !== 'cart' && activePage !== 'shop') {
        onOpenCartDrawer();
      }
      if (activePage !== 'cart') {
        addToast(translations[lang].shop.addedToast, {
          actionLabel: lang === 'vi' ? 'Xem giỏ hàng' : 'View cart',
          onAction: onOpenCartDrawer,
          durationMs: 3200,
        });
      } else {
        addToast(translations[lang].shop.addedToast);
      }
      return true;
    },
    [
      activePage,
      addToast,
      currentUser,
      lang,
      onOpenCartDrawer,
      syncCartFromBackend,
    ]
  );

  const handleBuyNow = useCallback(
    (product: Product, quantity = 1, selectedSpec?: string) => {
      if (product.requiresPrescription) {
        addToast(
          lang === 'vi'
            ? 'Thuốc kê đơn chỉ được mua từ đơn thuốc hợp lệ của Bác sĩ tại mục Hồ sơ thú cưng.'
            : 'Prescription medicine can only be ordered via a valid Vet prescription in Pet Profiles.'
        );
        if (!currentUser) {
          savePendingAuthAction({
            type: 'navigate',
            targetUrl: '/ho-so-thu-cung',
            labelVi: 'Hồ sơ thú cưng',
            labelEn: 'Pet profiles',
          });
        }
        onNavigateCustomUrl(
          currentUser
            ? '/ho-so-thu-cung'
            : `/login?continue=${encodeURIComponent('/ho-so-thu-cung')}`
        );
        return;
      }
      if (!currentUser) {
        const { outOfStock, actionInput, authUrl } = buildGuestBuyNowRedirect(
          product,
          products,
          quantity,
          selectedSpec
        );
        if (outOfStock || !actionInput || !authUrl) {
          addToast(
            lang === 'vi'
              ? 'Sản phẩm hiện đã hết hàng, vui lòng chọn sản phẩm khác.'
              : 'This product is currently out of stock.'
          );
          return;
        }
        savePendingAuthAction(actionInput);
        addToast(
          lang === 'vi'
            ? 'Vui lòng đăng nhập để tiếp tục thanh toán sản phẩm.'
            : 'Please sign in to continue to checkout.'
        );
        onCloseCartDrawer();
        onNavigateCustomUrl(authUrl);
        return;
      }
      const liveCatalogProd =
        products.find((p) => p.id === product.id) || product;
      const resolved = resolveProductSpecDetails(
        liveCatalogProd,
        selectedSpec,
        'vi'
      );
      if (
        resolved.stock <= 0 ||
        liveCatalogProd.stock === 0 ||
        liveCatalogProd.badges?.includes('out_of_stock')
      ) {
        addToast(
          lang === 'vi'
            ? 'Sản phẩm hiện đã hết hàng, vui lòng chọn sản phẩm khác.'
            : 'This product is currently out of stock.'
        );
        return;
      }

      const singleItem = buildBuyNowCartItem(
        liveCatalogProd,
        quantity,
        selectedSpec
      );
      setBuyNowItem(singleItem);
      setCheckoutIntent('buy-now');
      setBuyNowCoupon('');
      setBuyNowNote('');
      saveScopedBuyNowSession(currentUser, {
        item: singleItem,
        intent: 'buy-now',
        coupon: '',
        note: '',
      });
      onCloseCartDrawer();
      onNavigateCustomUrl('/thanh-toan?mode=buy-now');
    },
    [addToast, currentUser, lang, onCloseCartDrawer, onNavigateCustomUrl, products]
  );

  const handleUpdateBuyNowQuantity = useCallback(
    (delta: number) => {
      setBuyNowItem((prev) => {
        if (!prev) return prev;
        const catalogProd =
          products.find((p) => p.id === prev.productId) || prev.product;
        const resolved = resolveProductSpecDetails(
          catalogProd,
          prev.selectedSpec,
          'vi'
        );
        const maxStock = resolved.stock > 0 ? resolved.stock : 25;
        return {
          ...prev,
          quantity: clampQuantity(prev.quantity + delta, maxStock),
        };
      });
    },
    [products]
  );

  const handleUpdateCartQuantity = useCallback(
    (itemKeyOrProductId: string, delta: number) => {
      let updatedProdId: string | null = null;
      let updatedQty: number | null = null;
      setCart((prevCart) =>
        prevCart.map((item) => {
          const key = getCartItemKey(item.productId, item.selectedSpec);
          if (key === itemKeyOrProductId || item.productId === itemKeyOrProductId) {
            const catalogProd =
              products.find((p) => p.id === item.productId) || item.product;
            const resolved = resolveProductSpecDetails(
              catalogProd,
              item.selectedSpec,
              'vi'
            );
            const maxStock = resolved.stock > 0 ? resolved.stock : 25;
            const nextQty = clampQuantity(item.quantity + delta, maxStock);
            updatedProdId = item.productId;
            updatedQty = nextQty;
            return {
              ...item,
              quantity: nextQty,
            };
          }
          return item;
        })
      );
      if (currentUser && updatedProdId && updatedQty !== null) {
        const cartItemId = cartItemIdByProductRef.current.get(updatedProdId);
        if (cartItemId) {
          void updateCartItemApi(cartItemId, updatedQty).catch(() => void syncCartFromBackend());
        }
      }
    },
    [currentUser, products, syncCartFromBackend]
  );

  const handleSetCartQuantity = useCallback(
    (itemKey: string, newQty: number) => {
      let updatedProdId: string | null = null;
      let clampedQty: number | null = null;
      setCart((prevCart) =>
        prevCart.map((item) => {
          if (getCartItemKey(item.productId, item.selectedSpec) === itemKey) {
            const catalogProd =
              products.find((p) => p.id === item.productId) || item.product;
            const resolved = resolveProductSpecDetails(
              catalogProd,
              item.selectedSpec,
              'vi'
            );
            const maxStock = resolved.stock > 0 ? resolved.stock : 25;
            const nextQty = clampQuantity(newQty, maxStock);
            updatedProdId = item.productId;
            clampedQty = nextQty;
            return { ...item, quantity: nextQty };
          }
          return item;
        })
      );
      if (currentUser && updatedProdId && clampedQty !== null) {
        const cartItemId = cartItemIdByProductRef.current.get(updatedProdId);
        if (cartItemId) {
          void updateCartItemApi(cartItemId, clampedQty).catch(() => void syncCartFromBackend());
        }
      }
    },
    [currentUser, products, syncCartFromBackend]
  );

  const handleRemoveItemWithUndo = useCallback(
    (removedItem: CartItem) => {
      const removedKey = getCartItemKey(
        removedItem.productId,
        removedItem.selectedSpec
      );
      setCart((prevCart) =>
        prevCart.filter(
          (item) =>
            getCartItemKey(item.productId, item.selectedSpec) !== removedKey
        )
      );
      setSelectedCartKeys((prev) => prev.filter((k) => k !== removedKey));

      if (currentUser) {
        const cartItemId = cartItemIdByProductRef.current.get(removedItem.productId);
        if (cartItemId) {
          void removeCartItemApi(cartItemId).then(() => syncCartFromBackend()).catch(() => {});
        }
      }

      const displayName =
        lang === 'en' && removedItem.product.nameEn
          ? removedItem.product.nameEn
          : removedItem.product.name;

      addToast(
        lang === 'vi' ? `Đã xóa ${displayName}` : `Removed ${displayName}`,
        {
          actionLabel: lang === 'vi' ? 'Hoàn tác' : 'Undo',
          durationMs: UNDO_TOAST_DURATION_MS,
          onAction: () => {
            setCart((current) => {
              const exists = current.some(
                (i) => getCartItemKey(i.productId, i.selectedSpec) === removedKey
              );
              if (exists) {
                return current.map((i) =>
                  getCartItemKey(i.productId, i.selectedSpec) === removedKey
                    ? { ...i, quantity: i.quantity + removedItem.quantity }
                    : i
                );
              }
              return [...current, removedItem];
            });
            setSelectedCartKeys((prev) =>
              prev.includes(removedKey) ? prev : [...prev, removedKey]
            );
            if (currentUser) {
              const numericProdId = Number(removedItem.productId);
              if (Number.isInteger(numericProdId) && numericProdId > 0) {
                const rxItemId =
                  removedItem.prescriptionId &&
                  Number.isInteger(Number(removedItem.prescriptionId))
                    ? Number(removedItem.prescriptionId)
                    : null;
                void addCartItemApi({
                  productId: numericProdId,
                  quantity: removedItem.quantity,
                  prescriptionItemId: rxItemId,
                })
                  .then(() => syncCartFromBackend())
                  .catch(() => void syncCartFromBackend());
              }
            }
          },
        }
      );
    },
    [addToast, currentUser, lang, syncCartFromBackend]
  );

  const handleSaveForLater = useCallback(
    (item: CartItem) => {
      const itemKey = getCartItemKey(item.productId, item.selectedSpec);
      const cartItemId = cartItemIdByProductRef.current.get(item.productId);
      setCart((prev) =>
        prev.filter((i) => getCartItemKey(i.productId, i.selectedSpec) !== itemKey)
      );
      setSelectedCartKeys((prev) => prev.filter((k) => k !== itemKey));
      setSavedForLater((prev) => {
        if (
          prev.some((i) => getCartItemKey(i.productId, i.selectedSpec) === itemKey)
        ) {
          return prev;
        }
        return [...prev, item];
      });
      if (currentUser && cartItemId) {
        void removeCartItemApi(cartItemId)
          .then(() => syncCartFromBackend())
          .catch(() => void syncCartFromBackend());
      }
      const displayName =
        lang === 'en' && item.product.nameEn
          ? item.product.nameEn
          : item.product.name;
      addToast(
        lang === 'vi'
          ? `Đã lưu "${displayName}" để mua sau.`
          : `Saved "${displayName}" for later.`
      );
    },
    [addToast, currentUser, lang, syncCartFromBackend]
  );

  const handleMoveSavedToCart = useCallback(
    (item: CartItem) => {
      const itemKey = getCartItemKey(item.productId, item.selectedSpec);
      setSavedForLater((prev) =>
        prev.filter((i) => getCartItemKey(i.productId, i.selectedSpec) !== itemKey)
      );
      setCart((prev) => mergeGuestCartIntoUserCart(prev, [item], products));
      setSelectedCartKeys((prev) =>
        prev.includes(itemKey) ? prev : [...prev, itemKey]
      );
      if (currentUser) {
        const numericProdId = Number(item.productId);
        if (Number.isInteger(numericProdId) && numericProdId > 0) {
          void addCartItemApi({ productId: numericProdId, quantity: item.quantity })
            .then(() => syncCartFromBackend())
            .catch(() => void syncCartFromBackend());
        }
      }
      const displayName =
        lang === 'en' && item.product.nameEn
          ? item.product.nameEn
          : item.product.name;
      addToast(
        lang === 'vi'
          ? `Đã chuyển "${displayName}" vào giỏ hàng.`
          : `Moved "${displayName}" to cart.`
      );
    },
    [addToast, currentUser, lang, products, syncCartFromBackend]
  );

  const handleRemoveSavedItem = useCallback((itemKey: string) => {
    setSavedForLater((prev) =>
      prev.filter((i) => getCartItemKey(i.productId, i.selectedSpec) !== itemKey)
    );
  }, []);

  const handleChangeCartItemSpec = useCallback(
    (itemKey: string, newSpecVi: string) => {
      const targetItem = cart.find(
        (i) => getCartItemKey(i.productId, i.selectedSpec) === itemKey
      );
      setCart((prev) => changeCartItemSpec(prev, itemKey, newSpecVi, products));
      if (targetItem) {
        const nextKey = getCartItemKey(targetItem.productId, newSpecVi);
        setSelectedCartKeys((prev) => {
          if (!prev.includes(itemKey)) return prev;
          const withoutOld = prev.filter((k) => k !== itemKey);
          return withoutOld.includes(nextKey)
            ? withoutOld
            : [...withoutOld, nextKey];
        });
      }
    },
    [cart, products]
  );

  const handleAcceptCartPriceChange = useCallback(
    (itemKey: string) => {
      setCart((prev) => acceptCartItemPriceChange(prev, itemKey, products));
    },
    [products]
  );

  const handleAddPrescriptionRefillToCart = useCallback(
    (prescription: Prescription) => {
      if (prescription.severity === 'severe') {
        addToast(
          lang === 'vi'
            ? 'Đơn bệnh nặng bắt buộc khám lại trực tiếp để có đơn thuốc mới.'
            : 'Severe prescriptions require an in-clinic revisit.'
        );
        return;
      }
      if (prescription.refillsUsed >= prescription.refillsAllowed) {
        addToast(
          lang === 'vi'
            ? 'Đơn thuốc đã hết lượt mua lại. Vui lòng đặt lịch khám mới.'
            : 'Prescription refills exhausted. Please book a new exam.'
        );
        return;
      }

      let addedCount = 0;
      const newlyAddedKeys: string[] = [];
      const backendItemsToAdd: Array<{
        productId: number;
        quantity: number;
        prescriptionItemId: number | null;
      }> = [];

      setCart((prev) => {
        let next = [...prev];
        for (const line of prescription.lines) {
          const qty = Math.max(1, Math.round(Number(line.quantity ?? 1) || 1));
          const rxItemIdStr = line.prescriptionItemId || prescription.id;
          const rxItemIdNum =
            line.prescriptionItemId &&
            Number.isInteger(Number(line.prescriptionItemId))
              ? Number(line.prescriptionItemId)
              : null;

          const matchedProduct = products.find(
            (p) =>
              p.id === line.medicineId ||
              p.medicineId === line.medicineId
          );
          const numericMedId = Number(matchedProduct?.id ?? line.medicineId);
          const fallbackProduct: Product | null =
            matchedProduct ||
            (Number.isInteger(numericMedId) && numericMedId > 0
              ? {
                  id: String(numericMedId),
                  slug: `rx-med-${numericMedId}`,
                  name: line.medicineName || `Thuốc #${numericMedId}`,
                  price: Number(line.unitPrice ?? 0),
                  category: 'medicine',
                  image: '/assets/products/rx-synulox-250mg.png',
                  stock: qty,
                  description: line.instruction || '',
                  rating: 5,
                  requiresPrescription: true,
                }
              : null);

          if (fallbackProduct && (fallbackProduct.stock ?? 0) > 0) {
            next = upsertProductInCartList(next, fallbackProduct, qty, fallbackProduct.spec, {
              prescriptionId: rxItemIdStr,
              prescriptionCode: prescription.code,
            });
            const resolvedSpecVi = resolveProductSpecDetails(
              fallbackProduct,
              fallbackProduct.spec,
              'vi'
            ).specLabelVi;
            newlyAddedKeys.push(getCartItemKey(fallbackProduct.id, resolvedSpecVi));
            if (Number.isInteger(numericMedId) && numericMedId > 0) {
              backendItemsToAdd.push({
                productId: numericMedId,
                quantity: qty,
                prescriptionItemId: rxItemIdNum,
              });
            }
            addedCount += 1;
          }
        }
        return next;
      });
      if (newlyAddedKeys.length > 0) {
        setSelectedCartKeys((prev) =>
          Array.from(new Set([...prev, ...newlyAddedKeys]))
        );
      }

      if (currentUser && backendItemsToAdd.length > 0) {
        void Promise.all(
          backendItemsToAdd.map((payload) => addCartItemApi(payload))
        )
          .then(() => syncCartFromBackend())
          .catch((err) => {
            addToast(
              err instanceof Error
                ? err.message
                : lang === 'vi'
                  ? 'Không thể đồng bộ thuốc kê đơn lên giỏ hàng máy chủ.'
                  : 'Failed to sync prescription refill items with server.'
            );
            void syncCartFromBackend();
          });
      }

      if (addedCount > 0) {
        onOpenCartDrawer();
        addToast(
          lang === 'vi'
            ? `Đã thêm thuốc từ đơn ${prescription.code} vào giỏ hàng Shop!`
            : `Added medicines from ${prescription.code} to your Shop cart!`
        );
      } else {
        addToast(
          lang === 'vi'
            ? 'Thuốc trong đơn hiện tạm hết tồn kho tại Shop.'
            : 'Prescribed medicines are currently out of stock in the Shop.'
        );
      }
    },
    [addToast, currentUser, lang, onOpenCartDrawer, products, syncCartFromBackend]
  );

  const handleCompleteOrder = useCallback(
    async (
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
      mode: 'cart' | 'buy-now' = 'cart'
    ): Promise<{
      ok: boolean;
      shopOrderId?: number;
      orderCode?: string;
      checkoutUrl?: string;
      redirecting?: boolean;
      error?: string;
    }> => {
      const isBuyNow = mode === 'buy-now';
      const checkoutItems = isBuyNow
        ? buyNowItem
          ? [buyNowItem]
          : []
        : selectedCartItems.length > 0
          ? selectedCartItems
          : cart;
      const effectiveCoupon = isBuyNow ? buyNowCoupon : appliedCoupon;
      const effectiveNote = isBuyNow ? buyNowNote : orderNote;

      if (checkoutItems.length === 0) {
        return {
          ok: false,
          error: lang === 'vi' ? 'Không có sản phẩm nào để đặt hàng.' : 'No items to checkout.',
        };
      }

      const deliveryMethod =
        orderDetails?.fulfillmentMethod === 'pickup'
          ? 'COUNTER_PICKUP'
          : 'EXTERNAL_SHIPPING';
      const paymentMethod =
        orderDetails?.paymentMethod === 'bank' ? 'BANKING_ONLINE' : 'COD';

      try {
        const createdOrder = await createOrderApi({
          deliveryMethod,
          paymentMethod,
          recipientName:
            orderDetails?.recipientName || currentUser?.fullName || 'Khách hàng Animora',
          recipientPhone: orderDetails?.phone || currentUser?.phone || '',
          shippingAddress:
            deliveryMethod === 'COUNTER_PICKUP' ? null : orderDetails?.address || '',
          voucherCode: effectiveCoupon.trim() || null,
          customerNote: orderDetails?.note || effectiveNote || null,
          items: checkoutItems.map((item) => ({
            productId: Number(item.productId),
            quantity: Number(item.quantity),
            prescriptionItemId:
              item.prescriptionId && Number.isInteger(Number(item.prescriptionId))
                ? Number(item.prescriptionId)
                : null,
          })),
        });

        if (isBuyNow) {
          setBuyNowItem(null);
          setCheckoutIntent('cart');
          setBuyNowCoupon('');
          setBuyNowNote('');
          saveScopedBuyNowSession(currentUser, {
            item: null,
            intent: 'cart',
            coupon: '',
            note: '',
          });
        } else {
          const checkedOutKeySet = new Set(
            checkoutItems.map((it) => getCartItemKey(it.productId, it.selectedSpec))
          );
          setCart((prev) => removeCheckedOutCartItems(prev, checkoutItems));
          setSelectedCartKeys((prev) =>
            prev.filter((k) => !checkedOutKeySet.has(k))
          );
          setAppliedCoupon('');
          setOrderNote('');
          void syncCartFromBackend();
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(ORDERS_SYNC_EVENT));
        }

        if (paymentMethod === 'BANKING_ONLINE' && createdOrder.shop_order_id) {
          const createdOrderId = Number(createdOrder.shop_order_id);
          try {
            const origin =
              typeof window !== 'undefined'
                ? window.location.origin
                : 'http://localhost:3000';
            const encodedCode = encodeURIComponent(createdOrder.order_code || '');
            const payosRes = await createPayosPaymentLinkApi({
              shop_order_id: createdOrderId,
              return_url: `${origin}/payment-result?provider=payos&type=shop&orderId=${createdOrderId}&shopCode=${encodedCode}`,
              cancel_url: `${origin}/payment-result?provider=payos&type=shop&cancel=true&orderId=${createdOrderId}&shopCode=${encodedCode}`,
            });
            const checkoutUrl = payosRes?.checkoutUrl || payosRes?.checkout_url;
            if (checkoutUrl && typeof window !== 'undefined') {
              addToast(
                lang === 'vi'
                  ? `Đang chuyển sang cổng thanh toán PayOS cho đơn ${createdOrder.order_code}...`
                  : `Redirecting to PayOS for order ${createdOrder.order_code}...`
              );
              window.location.assign(checkoutUrl);
              return {
                ok: true,
                redirecting: true,
                shopOrderId: createdOrderId,
                orderCode: createdOrder.order_code,
                checkoutUrl,
              };
            }
            toast.warning(
              lang === 'vi'
                ? `Đã tạo đơn ${createdOrder.order_code}, nhưng chưa nhận được đường dẫn PayOS. Bạn có thể bấm mở lại ngay bên dưới.`
                : `Order ${createdOrder.order_code} created, but PayOS checkout URL was missing. Please retry below.`
            );
            return {
              ok: true,
              redirecting: false,
              shopOrderId: createdOrderId,
              orderCode: createdOrder.order_code,
            };
          } catch (payosErr) {
            toast.warning(
              payosErr instanceof Error
                ? `Đã tạo đơn ${createdOrder.order_code}, nhưng chưa mở được trang PayOS: ${payosErr.message}`
                : lang === 'vi'
                  ? `Đã tạo đơn ${createdOrder.order_code}, vui lòng thử thanh toán lại qua PayOS.`
                  : `Order ${createdOrder.order_code} created, please retry PayOS payment.`
            );
            return {
              ok: true,
              redirecting: false,
              shopOrderId: createdOrderId,
              orderCode: createdOrder.order_code,
            };
          }
        }

        addToast(
          lang === 'vi'
            ? `Đặt hàng thành công (${createdOrder.order_code})! Đội ngũ Animora đang xử lý cho bé.`
            : `Order placed successfully (${createdOrder.order_code})!`
        );
        return {
          ok: true,
          redirecting: false,
          shopOrderId: createdOrder.shop_order_id ? Number(createdOrder.shop_order_id) : undefined,
          orderCode: createdOrder.order_code,
        };
      } catch (err) {
        const isUnauthorized = err instanceof ApiError && err.status === 401;
        const msg = isUnauthorized
          ? lang === 'vi'
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại trước khi đặt hàng.'
            : 'Your session has expired. Please sign in again before placing an order.'
          : err instanceof Error
            ? err.message
            : lang === 'vi'
              ? 'Không thể đặt đơn hàng lúc này. Vui lòng thử lại.'
              : 'Could not place order right now. Please try again.';
        toast.error(msg);
        return { ok: false, error: msg };
      }
    },
    [
      addToast,
      appliedCoupon,
      buyNowCoupon,
      buyNowItem,
      buyNowNote,
      cart,
      currentUser,
      lang,
      orderNote,
      selectedCartItems,
      syncCartFromBackend,
    ]
  );

  const handleReorderToCheckout = useCallback(
    (
      reorderItems: Array<{
        product: Product;
        quantity: number;
        selectedSpec?: string;
      }>
    ) => {
      if (!currentUser) {
        savePendingAuthAction({
          type: 'navigate',
          targetUrl: '/don-hang',
          labelVi: 'Đơn hàng của tôi',
          labelEn: 'My orders',
        });
        addToast(
          lang === 'vi'
            ? 'Vui lòng đăng nhập để mua lại sản phẩm.'
            : 'Please sign in to buy these items again.'
        );
        onNavigateCustomUrl(
          `/login?continue=${encodeURIComponent('/don-hang')}`
        );
        return;
      }

      const availableItems: Array<{
        product: Product;
        quantity: number;
        selectedSpec?: string;
      }> = [];
      let skippedCount = 0;

      for (const entry of reorderItems) {
        const liveProd =
          products.find((p) => p.id === entry.product.id) || entry.product;
        const resolved = resolveProductSpecDetails(
          liveProd,
          entry.selectedSpec,
          'vi'
        );
        const outOfStock =
          liveProd.requiresPrescription ||
          resolved.stock <= 0 ||
          liveProd.stock === 0 ||
          liveProd.badges?.includes('out_of_stock');

        if (outOfStock) {
          skippedCount += 1;
        } else {
          availableItems.push({
            product: liveProd,
            quantity: Math.max(1, entry.quantity || 1),
            selectedSpec: resolved.specLabelVi,
          });
        }
      }

      if (availableItems.length === 0) {
        addToast(
          lang === 'vi'
            ? 'Các sản phẩm trong đơn này hiện tạm hết hàng hoặc cần đơn thuốc mới.'
            : 'Items in this order are currently out of stock or require a new prescription.'
        );
        return;
      }

      if (availableItems.length === 1) {
        const only = availableItems[0];
        const singleItem = buildBuyNowCartItem(
          only.product,
          only.quantity,
          only.selectedSpec
        );
        setBuyNowItem(singleItem);
        setCheckoutIntent('buy-now');
        setBuyNowCoupon('');
        setBuyNowNote('');
        saveScopedBuyNowSession(currentUser, {
          item: singleItem,
          intent: 'buy-now',
          coupon: '',
          note: '',
        });
        onCloseCartDrawer();
        onNavigateCustomUrl('/thanh-toan?mode=buy-now');
        addToast(
          lang === 'vi'
            ? skippedCount > 0
              ? `Đã chuyển 1 sản phẩm khả dụng sang trang thanh toán (${skippedCount} sản phẩm tạm hết hàng).`
              : 'Đã chuyển sản phẩm sang trang thanh toán!'
            : skippedCount > 0
              ? `Moved 1 available item to checkout (${skippedCount} currently unavailable).`
              : 'Moved item to checkout!'
        );
        return;
      }

      const reorderedKeys: string[] = [];
      setCart((prev) => {
        let next = [...prev];
        for (const entry of availableItems) {
          next = upsertProductInCartList(
            next,
            entry.product,
            entry.quantity,
            entry.selectedSpec
          );
          const resolvedSpecVi = resolveProductSpecDetails(
            entry.product,
            entry.selectedSpec,
            'vi'
          ).specLabelVi;
          reorderedKeys.push(getCartItemKey(entry.product.id, resolvedSpecVi));
        }
        return next;
      });
      setSelectedCartKeys(Array.from(new Set(reorderedKeys)));
      setCheckoutIntent('cart');
      setBuyNowItem(null);
      saveScopedBuyNowSession(currentUser, {
        item: null,
        intent: 'cart',
        coupon: '',
        note: '',
      });
      void Promise.all(
        availableItems
          .map((entry) => {
            const numericProdId = Number(entry.product.id);
            if (!Number.isInteger(numericProdId) || numericProdId <= 0) return null;
            return addCartItemApi({
              productId: numericProdId,
              quantity: entry.quantity,
            });
          })
          .filter((p): p is Promise<{ cart_item_id: number; product_id: number; quantity: number }> => Boolean(p))
      )
        .then(() => syncCartFromBackend())
        .catch(() => void syncCartFromBackend());
      onCloseCartDrawer();
      onNavigateCustomUrl('/thanh-toan');
      addToast(
        lang === 'vi'
          ? skippedCount > 0
            ? `Đã chuyển ${availableItems.length} sản phẩm khả dụng sang trang thanh toán (${skippedCount} món tạm hết hàng).`
            : `Đã chuyển ${availableItems.length} sản phẩm sang trang thanh toán!`
          : skippedCount > 0
            ? `Moved ${availableItems.length} available items to checkout (${skippedCount} unavailable).`
            : `Moved ${availableItems.length} items to checkout!`
      );
    },
    [addToast, currentUser, lang, onCloseCartDrawer, onNavigateCustomUrl, products, syncCartFromBackend]
  );

  const totalCartCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  return {
    cart,
    selectedCartKeys,
    selectedCartItems,
    savedForLater,
    appliedCoupon,
    setAppliedCoupon,
    orderNote,
    setOrderNote,
    cartRedirectNotice,
    setCartRedirectNotice,
    buyNowItem,
    checkoutIntent,
    buyNowCoupon,
    setBuyNowCoupon,
    buyNowNote,
    setBuyNowNote,
    totalCartCount,
    hydrateCartFromStorage,
    handleMergeCartOnUserLogin,
    resumePendingAddToCart,
    resumePendingBuyNow,
    handleAddToCart,
    handleBuyNow,
    handleReorderToCheckout,
    handleStartCartCheckout,
    handleToggleCartItemSelection,
    handleToggleSelectAllCart,
    handleRemoveSelectedCartItems,
    handleUpdateBuyNowQuantity,
    handleUpdateCartQuantity,
    handleSetCartQuantity,
    handleRemoveItemWithUndo,
    handleSaveForLater,
    handleMoveSavedToCart,
    handleRemoveSavedItem,
    handleChangeCartItemSpec,
    handleAcceptCartPriceChange,
    handleAddPrescriptionRefillToCart,
    handleCompleteOrder,
  };
}

