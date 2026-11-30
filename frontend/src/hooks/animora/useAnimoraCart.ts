import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  calculateCartSummary,
  changeCartItemSpec,
  clampQuantity,
  filterSelectedCartItems,
  getCartItemKey,
  mergeGuestCartIntoUserCart,
  removeCheckedOutCartItems,
  resolveProductSpecDetails,
} from '@/utils/cartLogic';
import {
  savePendingAuthAction,
  type PendingAddToCartAction,
  type PendingBuyNowAction,
} from '@/utils/pendingAuthAction';
import {
  clearScopedBuyNowSession,
  getScopedCartStateKey,
  loadScopedBuyNowSession,
  loadScopedCartState,
  saveScopedBuyNowSession,
  saveScopedCartState,
} from '@/utils/userCartScope';
import {
  applyPendingAddToCartToUserCart,
  buildGuestAddToCartRedirect,
  buildGuestBuyNowRedirect,
  resolvePendingBuyNowCartItem,
  upsertProductInCartList,
} from './cartPendingActions';
import { ToastOptions } from './useAnimoraPreferences';
import type { Prescription } from '@/types/expert.type';
import { MEDICINE_CATALOG } from '@/data/medicineCatalog';
import { SHOP_PRODUCTS } from '@/data/shopData';
import { recordPrescriptionRefillOrder } from '@/utils/clinicalSync';
import { createCustomerOrderInStorage } from '@/utils/orderSync';
import { recordVoucherUsageInStorage } from '@/utils/voucherSync';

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
  const loadedCartScopeKeyRef = useRef<string | null>(null);
  const [selectedCartKeys, setSelectedCartKeys] = useState<string[]>([]);
  const [savedForLater, setSavedForLater] = useState<CartItem[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<string>('');
  const [orderNote, setOrderNote] = useState<string>('');
  const [cartRedirectNotice, setCartRedirectNotice] = useState<string | null>(null);
  const [buyNowItem, setBuyNowItem] = useState<CartItem | null>(null);
  const [checkoutIntent, setCheckoutIntent] = useState<'cart' | 'buy-now'>('cart');
  const [buyNowCoupon, setBuyNowCoupon] = useState<string>('');
  const [buyNowNote, setBuyNowNote] = useState<string>('');

  const hydrateCartFromStorage = useCallback(() => {
    // Hydration & reset theo từng tài khoản được xử lý đồng bộ trong useEffect([currentUser, isStorageHydrated])
  }, []);

  // Tách biệt hoàn toàn giỏ hàng, mua sau, coupon, ghi chú và phiên mua ngay theo từng tài khoản
  useEffect(() => {
    if (!isStorageHydrated) return;
    let cancelled = false;
    const scopeKey = getScopedCartStateKey(currentUser);
    loadedCartScopeKeyRef.current = scopeKey;

    queueMicrotask(() => {
      if (cancelled) return;
      if (!currentUser) {
        cartRef.current = [];
        setCart([]);
        setSelectedCartKeys([]);
        setSavedForLater([]);
        setAppliedCoupon('');
        setOrderNote('');
        setBuyNowItem(null);
        setCheckoutIntent('cart');
        setBuyNowCoupon('');
        setBuyNowNote('');
        clearScopedBuyNowSession();
        return;
      }

      const scoped = loadScopedCartState(currentUser);
      cartRef.current = scoped.items;
      setCart(scoped.items);
      setSelectedCartKeys(scoped.selectedKeys);
      setSavedForLater(scoped.savedForLater);
      setAppliedCoupon(scoped.appliedCoupon);
      setOrderNote(scoped.orderNote);

      const scopedBuyNow = loadScopedBuyNowSession(currentUser);
      setBuyNowItem(scopedBuyNow.item);
      setCheckoutIntent(scopedBuyNow.intent);
      setBuyNowCoupon(scopedBuyNow.coupon);
      setBuyNowNote(scopedBuyNow.note);
    });

    return () => {
      cancelled = true;
    };
  }, [currentUser, isStorageHydrated]);

  useEffect(() => {
    cartRef.current = cart;
    if (!isStorageHydrated || !currentUser) return;
    if (loadedCartScopeKeyRef.current !== getScopedCartStateKey(currentUser)) {
      return;
    }
    saveScopedCartState(currentUser, {
      items: cart,
      selectedKeys: selectedCartKeys,
      savedForLater,
      appliedCoupon,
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

  const handleMergeCartOnUserLogin = useCallback((user: UserAccount) => {
    const scopeKey = getScopedCartStateKey(user);
    loadedCartScopeKeyRef.current = scopeKey;
    const scoped = loadScopedCartState(user);
    cartRef.current = scoped.items;
    setCart(scoped.items);
    setSelectedCartKeys(scoped.selectedKeys);
    setSavedForLater(scoped.savedForLater);
    setAppliedCoupon(scoped.appliedCoupon);
    setOrderNote(scoped.orderNote);
    const scopedBuyNow = loadScopedBuyNowSession(user);
    setBuyNowItem(scopedBuyNow.item);
    setCheckoutIntent(scopedBuyNow.intent);
    setBuyNowCoupon(scopedBuyNow.coupon);
    setBuyNowNote(scopedBuyNow.note);
  }, []);

  const resumePendingAddToCart = useCallback(
    (user: UserAccount, action: PendingAddToCartAction) => {
      const scopeKey = getScopedCartStateKey(user);
      loadedCartScopeKeyRef.current = scopeKey;
      const scoped = loadScopedCartState(user);
      const result = applyPendingAddToCartToUserCart(
        scoped.items,
        [],
        products,
        action,
        lang
      );
      const nextSelectedKeys = Array.from(
        new Set([...scoped.selectedKeys, ...result.nextSelectedKeys])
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
      setAppliedCoupon(scoped.appliedCoupon);
      setOrderNote(scoped.orderNote);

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
    [addToast, lang, onNavigateCustomUrl, onOpenCartDrawer, products]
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
    const removedCount = selectedCartItems.length;
    setCart((prev) => removeCheckedOutCartItems(prev, selectedCartItems));
    setSelectedCartKeys([]);
    addToast(
      lang === 'vi'
        ? `Đã xóa ${removedCount} sản phẩm đã chọn khỏi giỏ hàng.`
        : `Removed ${removedCount} selected items from your cart.`
    );
  }, [addToast, lang, selectedCartItems]);

  const handleStartCartCheckout = useCallback(() => {
    if (selectedCartItems.length === 0) {
      addToast(
        lang === 'vi'
          ? 'Vui lòng tích chọn ít nhất 1 sản phẩm để thanh toán.'
          : 'Please select at least 1 item to proceed to checkout.'
      );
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
      if (!currentUser) {
        const { actionInput, authUrl } = buildGuestAddToCartRedirect(
          product,
          quantity,
          selectedSpec
        );
        savePendingAuthAction(actionInput);
        addToast(
          lang === 'vi'
            ? 'Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.'
            : 'Please sign in to add items to your cart.'
        );
        onCloseCartDrawer();
        onNavigateCustomUrl(authUrl);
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
      if (activePage !== 'cart') {
        onOpenCartDrawer();
      }
      addToast(translations[lang].shop.addedToast);
      return true;
    },
    [
      activePage,
      addToast,
      currentUser,
      lang,
      onCloseCartDrawer,
      onNavigateCustomUrl,
      onOpenCartDrawer,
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
            : `/dang-nhap?continue=${encodeURIComponent('/ho-so-thu-cung')}`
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
            return {
              ...item,
              quantity: clampQuantity(item.quantity + delta, maxStock),
            };
          }
          return item;
        })
      );
    },
    [products]
  );

  const handleSetCartQuantity = useCallback(
    (itemKey: string, newQty: number) => {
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
            return { ...item, quantity: clampQuantity(newQty, maxStock) };
          }
          return item;
        })
      );
    },
    [products]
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
          },
        }
      );
    },
    [addToast, lang]
  );

  const handleSaveForLater = useCallback(
    (item: CartItem) => {
      const itemKey = getCartItemKey(item.productId, item.selectedSpec);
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
    [addToast, lang]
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
    [addToast, lang, products]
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
      setCart((prev) => {
        let next = [...prev];
        for (const line of prescription.lines) {
          const med = MEDICINE_CATALOG.find((m) => m.id === line.medicineId);
          const catalogSource = products.length > 0 ? products : SHOP_PRODUCTS;
          const shopProduct = catalogSource.find(
            (p) =>
              p.medicineId === line.medicineId ||
              (med && p.id === med.shopProductId)
          );
          if (shopProduct && (shopProduct.stock ?? 0) > 0) {
            next = upsertProductInCartList(next, shopProduct, 1, shopProduct.spec, {
              prescriptionId: prescription.id,
              prescriptionCode: prescription.code,
            });
            const resolvedSpecVi = resolveProductSpecDetails(
              shopProduct,
              shopProduct.spec,
              'vi'
            ).specLabelVi;
            newlyAddedKeys.push(getCartItemKey(shopProduct.id, resolvedSpecVi));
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
    [addToast, lang, onOpenCartDrawer, products]
  );

  const handleCompleteOrder = useCallback(
    (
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
    ) => {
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
      const rxIds = Array.from(
        new Set(
          checkoutItems
            .map((item) => item.prescriptionId)
            .filter((id): id is string => Boolean(id))
        )
      );
      const orderCode =
        orderDetails?.orderCode || `DH-RX-${Math.floor(1000 + Math.random() * 9000)}`;

      for (const rxId of rxIds) {
        recordPrescriptionRefillOrder(rxId, orderCode);
      }

      if (checkoutItems.length > 0) {
        const orderItems = checkoutItems.map((item) => {
          const catalogProd =
            products.find((p) => p.id === item.productId) || item.product;
          const resolved = resolveProductSpecDetails(
            catalogProd,
            item.selectedSpec,
            'vi'
          );
          return {
            productId: item.productId,
            productName: item.product.name,
            selectedSpec: resolved.specLabelVi,
            quantity: item.quantity,
            price: resolved.unitPrice,
            image: item.product.image,
            prescriptionCode: item.prescriptionCode,
          };
        });
        const subtotal = orderItems.reduce(
          (sum, it) => sum + it.price * it.quantity,
          0
        );
        const cartSummary = calculateCartSummary(
          checkoutItems,
          effectiveCoupon,
          products,
          { currentUser }
        );
        const appliedCode = cartSummary.appliedCouponCode || undefined;
        const discountAmount = cartSummary.discountAmount || 0;

        createCustomerOrderInStorage({
          id: `ord-${Date.now()}`,
          orderCode,
          userId: currentUser?.id ?? null,
          customerName:
            orderDetails?.recipientName || currentUser?.fullName || 'Khách hàng Animora',
          phone: orderDetails?.phone || currentUser?.phone || '',
          email: currentUser?.email,
          shippingAddress: orderDetails?.address || '',
          fulfillmentMethod: orderDetails?.fulfillmentMethod || 'delivery',
          stockDeducted: false,
          items: orderItems,
          subtotal,
          discountAmount,
          couponCode: appliedCode,
          totalAmount: orderDetails?.total ?? cartSummary.total,
          paymentMethod: orderDetails?.paymentMethod === 'bank' ? 'Banking' : 'COD',
          note: orderDetails?.note || effectiveNote || undefined,
          status: 'pending',
          createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        });

        if (appliedCode) {
          recordVoucherUsageInStorage({
            voucherCode: appliedCode,
            currentUser,
            orderCode,
            discountAmount,
          });
        }
      }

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
      }
      addToast(
        lang === 'vi'
          ? 'Thanh toán đơn hàng thành công! Đội ngũ Animora đang đóng gói cho bé.'
          : 'Order placed successfully! Animora team is packing your items.'
      );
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
      products,
      selectedCartItems,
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
          `/dang-nhap?continue=${encodeURIComponent('/don-hang')}`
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
    [addToast, currentUser, lang, onCloseCartDrawer, onNavigateCustomUrl, products]
  );

  const totalCartCount = currentUser
    ? cart.reduce((acc, item) => acc + item.quantity, 0)
    : 0;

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

