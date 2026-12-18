import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Package,
  RotateCcw,
  Search,
  ShoppingBag,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { Language, PageId, Pet, Product, UserAccount } from '@/types';
import type {
  CustomerOrder,
  ReturnRefundRequest,
  ReturnRequestType,
} from '@/types/order.type';
import {
  ORDERS_SYNC_EVENT,
} from '@/sync/orderSync';
import {
  cancelOrderApi,
  confirmReceiveOrderApi,
  createProductReviewApi,
  createReturnRequestApi,
  fetchMyOrdersApi,
  fetchMyReturnsApi,
} from '@/services/animora/orderApi';
import { createPayosPaymentLinkApi } from '@/services/animora/paymentApi';
import {
  getOrderItemReviewKey,
  isOrderEligibleForReview,
  resolveOrderItemProduct,
  type CustomerProductReview,
  type OrderReviewableItemTarget,
} from '@/sync/productReviewSync';
import { cleanBookingPhoneDigits } from '@/data/serviceBookingData';
import { evaluateOrderReturnEligibility } from '@/policies/orderReturnPolicy';
import { OrderReturnPageView } from './OrderReturnPageView';
import { OrderCard } from './orders/OrderCard';
import { OrderDetailDrawer } from './orders/OrderDetailDrawer';
import { OrderReviewsSection } from './orders/OrderReviewsSection';
import { ProductReviewDialog } from './orders/ProductReviewDialog';
import { CancelOrderDialog } from './orders/CancelOrderDialog';

interface MyOrdersPageProps {
  lang: Language;
  currentUser: UserAccount | null;
  products?: Product[];
  pets?: Pet[];
  onReorderToCheckout?: (
    items: Array<{ product: Product; quantity: number; selectedSpec?: string }>
  ) => void;
  onNavigate: (page: PageId) => void;
  onNavigateUrl?: (path: string) => void;
  onShowToast: (text: string) => void;
}

type OrderStatusFilter =
  | 'all'
  | 'pending'
  | 'in_progress'
  | 'received'
  | 'reviews'
  | 'returned'
  | 'cancelled';

function parseMyOrdersRoute(): {
  isReturnRoute: boolean;
  orderCodeParam: string | null;
  initialFilter: OrderStatusFilter;
} {
  if (typeof window === 'undefined') {
    return { isReturnRoute: false, orderCodeParam: null, initialFilter: 'all' };
  }
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const isReturnRoute = path.startsWith('/don-hang/doi-tra');
  const orderCodeParam = params.get('order');
  const tabParam = params.get('tab');
  const initialFilter: OrderStatusFilter =
    tabParam === 'returns'
      ? 'returned'
      : tabParam === 'reviews'
        ? 'reviews'
        : 'all';
  return {
    isReturnRoute,
    orderCodeParam,
    initialFilter,
  };
}

export const MyOrdersPage = ({
  lang,
  currentUser,
  products = [],
  pets = [],
  onReorderToCheckout,
  onNavigate,
  onNavigateUrl,
  onShowToast,
}: MyOrdersPageProps) => {
  const isVi = lang === 'vi';
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [returns, setReturns] = useState<ReturnRefundRequest[]>([]);
  const [productReviews, setProductReviews] = useState<CustomerProductReview[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [lookupCode, setLookupCode] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [verifiedGuestOrderCode, setVerifiedGuestOrderCode] = useState<string | null>(
    null
  );
  const [lookupError, setLookupError] = useState<string | null>(null);

  const initialRoute = parseMyOrdersRoute();
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>(
    initialRoute.initialFilter
  );
  const [isReturnRoute, setIsReturnRoute] = useState<boolean>(initialRoute.isReturnRoute);
  const [returningOrder, setReturningOrder] = useState<CustomerOrder | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<CustomerOrder | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const lastOpenedOrderParamRef = useRef<string | null>(null);
  const [isMutatingOrder, setIsMutatingOrder] = useState<boolean>(false);
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  const [reviewingTarget, setReviewingTarget] =
    useState<OrderReviewableItemTarget | null>(null);

  const loadOrdersAndReturns = useCallback(async () => {
    if (!currentUser) {
      setOrders([]);
      setReturns([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [apiOrders, apiReturns] = await Promise.all([
        fetchMyOrdersApi(),
        fetchMyReturnsApi(),
      ]);
      setOrders(apiOrders);
      setReturns(apiReturns);

      // Hydrate đánh giá sản phẩm thật từ DB gắn theo từng dòng đơn hàng để không mất khi reload
      const hydratedReviews: CustomerProductReview[] = [];
      for (const order of apiOrders) {
        for (const item of order.items) {
          if (!item.review) continue;
          const reviewKey = getOrderItemReviewKey(
            order.orderCode,
            item.productId,
            item.productName,
            item.selectedSpec
          );
          hydratedReviews.push({
            id: String(item.review.reviewId),
            reviewKey,
            orderCode: order.orderCode,
            userId: currentUser.id ?? null,
            productId: item.productId || '',
            productName: item.productName,
            selectedSpec: item.selectedSpec,
            productImage: item.image,
            author: currentUser.fullName || order.customerName || 'Khách hàng Animora',
            petInfoVi: 'Khách hàng đã mua tại Animora',
            petInfoEn: 'Verified Animora buyer',
            stars: item.review.rating,
            textVi: item.review.comment || '',
            textEn: item.review.comment || '',
            date: item.review.createdAt ? String(item.review.createdAt).slice(0, 10) : '',
          });
        }
      }
      setProductReviews(hydratedReviews);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể tải danh sách đơn hàng từ máy chủ.'
            : 'Failed to load your orders from server.'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser, isVi]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadOrdersAndReturns();
    });
    const handleSync = () => {
      void loadOrdersAndReturns();
    };
    window.addEventListener(ORDERS_SYNC_EVENT, handleSync);
    return () => {
      cancelled = true;
      window.removeEventListener(ORDERS_SYNC_EVENT, handleSync);
    };
  }, [loadOrdersAndReturns]);

  const visibleOrders = useMemo(() => {
    if (currentUser) {
      return orders;
    }
    if (verifiedGuestOrderCode) {
      return orders.filter(
        (o) => o.orderCode.toUpperCase() === verifiedGuestOrderCode.toUpperCase()
      );
    }
    return [];
  }, [orders, currentUser, verifiedGuestOrderCode]);

  // Đồng bộ URL khi bấm Back/Forward trình duyệt hoặc truy cập trực tiếp /don-hang/doi-tra
  useEffect(() => {
    const syncRouteState = () => {
      const parsed = parseMyOrdersRoute();
      setIsReturnRoute(parsed.isReturnRoute);
      if (parsed.initialFilter === 'returned' || parsed.initialFilter === 'reviews') {
        setStatusFilter(parsed.initialFilter);
      }
      if (parsed.isReturnRoute) {
        const matched = parsed.orderCodeParam
          ? visibleOrders.find(
              (o) =>
                o.orderCode.toUpperCase() === parsed.orderCodeParam!.toUpperCase()
            )
          : visibleOrders.find((o) => o.status !== 'returned');
        setReturningOrder(matched || visibleOrders[0] || null);
      } else {
        setReturningOrder(null);
        if (parsed.orderCodeParam) {
          const targetCode = parsed.orderCodeParam.toUpperCase();
          const matchedOrder = visibleOrders.find(
            (o) => o.orderCode.toUpperCase() === targetCode
          );
          if (matchedOrder && lastOpenedOrderParamRef.current !== targetCode) {
            lastOpenedOrderParamRef.current = targetCode;
            setSelectedOrderId(matchedOrder.id);
          }
        } else {
          lastOpenedOrderParamRef.current = null;
        }
      }
    };

    syncRouteState();
    window.addEventListener('popstate', syncRouteState);
    return () => window.removeEventListener('popstate', syncRouteState);
  }, [visibleOrders]);

  const returnsByOrderCode = useMemo(() => {
    const map = new Map<string, ReturnRefundRequest>();
    for (const r of returns) {
      const key = r.orderCode.toUpperCase();
      if (!map.has(key)) {
        map.set(key, r);
      }
    }
    return map;
  }, [returns]);

  const reviewsByKey = useMemo(() => {
    const map = new Map<string, CustomerProductReview>();
    for (const rev of productReviews) {
      if (!map.has(rev.reviewKey)) {
        map.set(rev.reviewKey, rev);
      }
    }
    return map;
  }, [productReviews]);

  const visibleOrderCodesSet = useMemo(
    () => new Set(visibleOrders.map((o) => o.orderCode.toUpperCase())),
    [visibleOrders]
  );

  const userSubmittedReviews = useMemo(
    () =>
      productReviews.filter((r) =>
        visibleOrderCodesSet.has(r.orderCode.toUpperCase())
      ),
    [productReviews, visibleOrderCodesSet]
  );

  const pendingReviewTargets = useMemo<OrderReviewableItemTarget[]>(() => {
    const list: OrderReviewableItemTarget[] = [];
    for (const order of visibleOrders) {
      if (!isOrderEligibleForReview(order)) continue;
      for (const item of order.items) {
        const resolvedProduct = resolveOrderItemProduct(item, products);
        const productId = item.productId || resolvedProduct?.id || item.productName;
        const reviewKey = getOrderItemReviewKey(
          order.orderCode,
          productId,
          item.productName,
          item.selectedSpec
        );
        if (!reviewsByKey.has(reviewKey)) {
          list.push({
            reviewKey,
            order,
            item,
            resolvedProduct,
            productId,
            productSlug: resolvedProduct?.slug,
            productImage: item.image || resolvedProduct?.image,
          });
        }
      }
    }
    return list;
  }, [visibleOrders, products, reviewsByKey]);

  const eligibleOrdersForReturn = useMemo(() => {
    const requestedCodes = new Set(returns.map((r) => r.orderCode.toUpperCase()));
    return visibleOrders.filter(
      (o) =>
        !requestedCodes.has(o.orderCode.toUpperCase()) &&
        evaluateOrderReturnEligibility(o).eligible
    );
  }, [visibleOrders, returns]);

  const inProgressCount = useMemo(
    () =>
      visibleOrders.filter(
        (o) => o.status === 'pending' || o.status === 'packing' || o.status === 'shipping'
      ).length,
    [visibleOrders]
  );

  const returnRelatedCount = useMemo(
    () =>
      visibleOrders.filter(
        (o) =>
          o.status === 'returned' || returnsByOrderCode.has(o.orderCode.toUpperCase())
      ).length,
    [visibleOrders, returnsByOrderCode]
  );

  const cancelledCount = useMemo(
    () => visibleOrders.filter((o) => o.status === 'cancelled').length,
    [visibleOrders]
  );

  const filteredOrders = useMemo(() => {
    const byStatus =
      statusFilter === 'all' || statusFilter === 'reviews'
        ? visibleOrders
        : statusFilter === 'in_progress'
          ? visibleOrders.filter(
              (o) =>
                o.status === 'pending' ||
                o.status === 'packing' ||
                o.status === 'shipping'
            )
          : statusFilter === 'returned'
            ? visibleOrders.filter(
                (o) =>
                  o.status === 'returned' ||
                  returnsByOrderCode.has(o.orderCode.toUpperCase())
              )
            : statusFilter === 'received'
              ? visibleOrders.filter(
                  (o) => o.status === 'received' || o.status === 'delivered'
                )
              : visibleOrders.filter((o) => o.status === statusFilter);

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byStatus;
    return byStatus.filter(
      (o) =>
        o.orderCode.toLowerCase().includes(q) ||
        o.items.some((it) => it.productName.toLowerCase().includes(q))
    );
  }, [visibleOrders, statusFilter, returnsByOrderCode, searchQuery]);

  const openReturnPageForOrder = (order: CustomerOrder) => {
    const targetUrl = `/don-hang/doi-tra?order=${encodeURIComponent(order.orderCode)}`;
    if (
      typeof window !== 'undefined' &&
      window.location.pathname + window.location.search !== targetUrl
    ) {
      window.history.pushState({}, '', targetUrl);
    }
    setReturningOrder(order);
    setIsReturnRoute(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  };

  const closeReturnPage = (nextFilter: OrderStatusFilter = 'all') => {
    const targetUrl = '/don-hang';
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', targetUrl);
    }
    setIsReturnRoute(false);
    setReturningOrder(null);
    setStatusFilter(nextFilter);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  };

  const handleGuestLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    const codeClean = lookupCode.trim().toUpperCase();
    const phoneClean = cleanBookingPhoneDigits(lookupPhone);
    const found = orders.find(
      (o) =>
        o.orderCode.toUpperCase() === codeClean &&
        cleanBookingPhoneDigits(o.phone) === phoneClean
    );
    if (!found) {
      setVerifiedGuestOrderCode(null);
      setLookupError(
        isVi
          ? 'Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại.'
          : 'No order matched that order code and phone number.'
      );
      return;
    }
    setVerifiedGuestOrderCode(found.orderCode);
  };

  const handleSubmitReturn = async (payload: {
    order: CustomerOrder;
    productName: string;
    selectedItems?: Array<{ shopOrderItemId: number; quantity: number }>;
    requestType: ReturnRequestType;
    reason: string;
    refundAmount: number;
  }) => {
    if (isMutatingOrder) return;
    const numericOrderId = Number(payload.order.id);
    if (!Number.isInteger(numericOrderId) || numericOrderId <= 0) {
      onShowToast(isVi ? 'Mã đơn hàng không hợp lệ.' : 'Invalid order ID.');
      return;
    }

    let resolvedItems =
      payload.selectedItems && payload.selectedItems.length > 0
        ? payload.selectedItems
        : [];

    if (resolvedItems.length === 0) {
      const cleanName = payload.productName
        .replace(/\s*\(x\d+\)\s*$/i, '')
        .trim()
        .toLowerCase();
      const matchedItem =
        payload.order.items.find(
          (it) => it.productName.trim().toLowerCase() === cleanName
        ) || payload.order.items[0];
      if (matchedItem?.shopOrderItemId) {
        resolvedItems = [
          {
            shopOrderItemId: matchedItem.shopOrderItemId,
            quantity: Math.max(1, matchedItem.quantity),
          },
        ];
      }
    }

    if (resolvedItems.length === 0) {
      onShowToast(
        isVi
          ? 'Không xác định được sản phẩm trong đơn để gửi yêu cầu đổi trả.'
          : 'Could not identify order item for return request.'
      );
      return;
    }

    setIsMutatingOrder(true);
    try {
      const reasonType =
        payload.requestType === 'exchange'
          ? 'WRONG_ITEM'
          : payload.requestType === 'cancel'
            ? 'CUSTOMER_CHANGE'
            : 'DEFECTIVE';
      await createReturnRequestApi({
        shopOrderId: numericOrderId,
        reasonType,
        reasonDetail: payload.reason.trim(),
        items: resolvedItems.map((it) => ({
          shopOrderItemId: it.shopOrderItemId,
          returnQuantity: Math.max(1, it.quantity),
          itemCondition: reasonType === 'DEFECTIVE' ? 'DEFECTIVE' : 'INTACT',
        })),
      });
      await loadOrdersAndReturns();
      closeReturnPage('returned');
      onShowToast(
        isVi
          ? `Đã gửi yêu cầu đổi trả/hoàn hàng cho đơn ${payload.order.orderCode}!`
          : `Submitted return/refund request for ${payload.order.orderCode}!`
      );
    } catch (err) {
      onShowToast(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể gửi yêu cầu đổi trả lúc này.'
            : 'Could not submit return request right now.'
      );
    } finally {
      setIsMutatingOrder(false);
    }
  };

  const handleConfirmReceived = async (order: CustomerOrder) => {
    if (isMutatingOrder) return;
    setIsMutatingOrder(true);
    try {
      await confirmReceiveOrderApi(order.id);
      await loadOrdersAndReturns();
      onShowToast(
        isVi
          ? `Đã xác nhận nhận hàng thành công cho đơn ${order.orderCode}! Bạn có thể đánh giá sản phẩm ngay.`
          : `Confirmed receipt for order ${order.orderCode}! You can review your items now.`
      );
    } catch (err) {
      onShowToast(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể xác nhận đã nhận hàng lúc này.'
            : 'Could not confirm receipt right now.'
      );
    } finally {
      setIsMutatingOrder(false);
    }
  };

  const handlePayOrderViaPayos = async (order: CustomerOrder) => {
    if (payingOrderId) return;
    const numericOrderId = Number(order.id);
    if (!Number.isInteger(numericOrderId) || numericOrderId <= 0) {
      onShowToast(isVi ? 'Mã đơn hàng không hợp lệ.' : 'Invalid order ID.');
      return;
    }
    setPayingOrderId(order.id);
    try {
      const origin =
        typeof window !== 'undefined'
          ? window.location.origin
          : 'http://localhost:3000';
      const encodedCode = encodeURIComponent(order.orderCode || '');
      const payRes = await createPayosPaymentLinkApi({
        shop_order_id: numericOrderId,
        return_url: `${origin}/payment-result?provider=payos&type=shop&orderId=${numericOrderId}&shopCode=${encodedCode}`,
        cancel_url: `${origin}/payment-result?provider=payos&type=shop&cancel=true&orderId=${numericOrderId}&shopCode=${encodedCode}`,
      });
      const checkoutUrl = payRes?.checkoutUrl || payRes?.checkout_url;
      if (checkoutUrl && typeof window !== 'undefined') {
        onShowToast(
          isVi
            ? `Đang chuyển sang cổng thanh toán PayOS cho đơn ${order.orderCode}...`
            : `Redirecting to PayOS for order ${order.orderCode}...`
        );
        window.location.assign(checkoutUrl);
        return;
      }
      onShowToast(
        isVi
          ? 'Không nhận được đường dẫn thanh toán PayOS.'
          : 'Missing PayOS checkout URL.'
      );
      setPayingOrderId(null);
    } catch (err) {
      onShowToast(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể mở cổng thanh toán PayOS lúc này.'
            : 'Unable to start PayOS payment right now.'
      );
      setPayingOrderId(null);
    }
  };

  const handleConfirmCancelOrder = async (order: CustomerOrder, finalReason: string) => {
    if (isMutatingOrder) return;
    setIsMutatingOrder(true);
    try {
      await cancelOrderApi(order.id, finalReason);
      await loadOrdersAndReturns();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(ORDERS_SYNC_EVENT));
      }
      const hadVoucher = Boolean(order.couponCode);
      setCancellingOrder(null);
      onShowToast(
        isVi
          ? `Đã hủy đơn ${order.orderCode}${hadVoucher ? ' và hoàn lại lượt dùng voucher' : ''}.`
          : `Cancelled order ${order.orderCode}${hadVoucher ? ' and restored your voucher' : ''}.`
      );
    } catch (err) {
      setCancellingOrder(null);
      onShowToast(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể hủy đơn hàng này.'
            : 'Cannot cancel this order.'
      );
    } finally {
      setIsMutatingOrder(false);
    }
  };

  const handleSubmitProductReview = async (payload: {
    target: OrderReviewableItemTarget;
    stars: 1 | 2 | 3 | 4 | 5;
    tags: string[];
    petInfoVi: string;
    petInfoEn: string;
    comment: string;
  }) => {
    const { target, stars, tags, petInfoVi, petInfoEn, comment } = payload;
    const numericOrderId = Number(target.order.id);
    const numericProductId = Number(target.productId);
    if (
      !Number.isInteger(numericOrderId) ||
      numericOrderId <= 0 ||
      !Number.isInteger(numericProductId) ||
      numericProductId <= 0
    ) {
      setReviewingTarget(null);
      onShowToast(
        isVi ? 'Thông tin đơn hàng hoặc sản phẩm không hợp lệ.' : 'Invalid order or product ID.'
      );
      return;
    }

    try {
      const res = await createProductReviewApi({
        shopOrderId: numericOrderId,
        ...(target.item.shopOrderItemId ? { shopOrderItemId: target.item.shopOrderItemId } : {}),
        productId: numericProductId,
        rating: stars,
        comment: comment.trim() || undefined,
      });

      const createdReview: CustomerProductReview = {
        id: String(res.review_id),
        reviewKey: target.reviewKey,
        orderCode: target.order.orderCode,
        userId: currentUser?.id ?? null,
        productId: target.productId,
        productName: target.item.productName,
        selectedSpec: target.item.selectedSpec,
        productImage: target.productImage,
        author: currentUser?.fullName || target.order.customerName || 'Khách hàng Animora',
        petInfoVi,
        petInfoEn,
        stars,
        textVi: comment,
        textEn: comment,
        tags,
        date: new Date().toISOString().slice(0, 10),
      };
      setProductReviews((prev) => [createdReview, ...prev]);
      setReviewingTarget(null);
      onShowToast(
        isVi
          ? `Cảm ơn bạn đã đánh giá ${stars}★ cho "${target.item.productName}"!`
          : `Thank you for rating "${target.item.productName}" ${stars}★!`
      );
    } catch (err) {
      setReviewingTarget(null);
      onShowToast(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể gửi đánh giá sản phẩm lúc này.'
            : 'Could not submit product review right now.'
      );
    }
  };

  const handleReorderOrder = (order: CustomerOrder) => {
    if (!onReorderToCheckout) {
      onNavigate('shop');
      return;
    }
    const mappedItems: Array<{
      product: Product;
      quantity: number;
      selectedSpec?: string;
    }> = [];

    for (const item of order.items) {
      const matched = resolveOrderItemProduct(item, products);
      if (matched) {
        mappedItems.push({
          product: matched,
          quantity: item.quantity,
          selectedSpec: item.selectedSpec,
        });
      }
    }

    if (mappedItems.length === 0) {
      onShowToast(
        isVi
          ? 'Sản phẩm trong đơn cũ hiện không còn kinh doanh trên cửa hàng.'
          : 'Products from this order are no longer available in the shop.'
      );
      return;
    }

    onReorderToCheckout(mappedItems);
  };

  // CHẾ ĐỘ TRANG RIÊNG: /don-hang/doi-tra?order=...
  if (isReturnRoute && returningOrder) {
    return (
      <OrderReturnPageView
        order={returningOrder}
        eligibleOrders={eligibleOrdersForReturn}
        lang={lang}
        isSubmitting={isMutatingOrder}
        onSelectOrder={(nextOrd) => openReturnPageForOrder(nextOrd)}
        onBack={() => closeReturnPage('all')}
        onSubmitReturn={handleSubmitReturn}
      />
    );
  }

  return (
    <div
      data-testid="page-my-orders"
      className="min-h-screen pt-24 sm:pt-28 pb-24 shared-container space-y-6"
    >
      {/* Harmonized Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <span
            className="inline-flex items-center gap-1.5 uppercase font-bold"
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: 'var(--primary)',
            }}
          >
            <Package className="w-3.5 h-3.5" />
            <span>
              {currentUser
                ? isVi
                  ? 'ĐƠN HÀNG THÀNH VIÊN'
                  : 'MEMBER ORDERS'
                : isVi
                  ? 'TRA CỨU ĐƠN HÀNG'
                  : 'ORDER LOOKUP'}
            </span>
          </span>
          <h1
            data-testid="my-orders-title"
            className="font-heading font-extrabold leading-[1.15] tracking-[-0.02em]"
            style={{
              fontSize: 'clamp(26px, 3.2vw, 38px)',
              color: 'var(--primary)',
            }}
          >
            {currentUser
              ? isVi
                ? 'Đơn hàng của tôi'
                : 'My orders'
              : isVi
                ? 'Tra cứu đơn hàng'
                : 'Order tracking'}
          </h1>
          <p className="text-sm sm:text-[15px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {currentUser
              ? isVi
                ? 'Theo dõi hành trình giao hàng, đánh giá sản phẩm đã mua và mua lại chỉ với 1 chạm.'
                : 'Track deliveries, review purchased products, and reorder your favorites in one tap.'
              : isVi
                ? 'Tra cứu nhanh tiến độ giao hàng bằng mã đơn và số điện thoại người nhận.'
                : 'Track your package progress using order code and recipient phone number.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('shop')}
          className="btn-primary min-h-[46px] px-6 py-2.5 text-sm font-bold inline-flex items-center gap-2 shrink-0 self-start lg:self-auto cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>{isVi ? 'Tiếp tục mua sắm' : 'Continue shopping'}</span>
        </button>
      </header>

      {loading && (
        <div
          data-testid="my-orders-loading"
          className="rounded-3xl border p-10 text-center space-y-3"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <Loader2 className="w-8 h-8 mx-auto animate-spin" style={{ color: 'var(--primary)' }} />
          <p className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
            {isVi ? 'Đang tải danh sách đơn hàng...' : 'Loading your orders...'}
          </p>
        </div>
      )}

      {!loading && loadError && (
        <div
          data-testid="my-orders-error"
          className="rounded-3xl border p-10 text-center space-y-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <AlertCircle className="w-9 h-9 mx-auto text-rose-500" />
          <div className="space-y-1">
            <h2 className="font-heading text-lg font-bold" style={{ color: 'var(--text)' }}>
              {isVi ? 'Không thể tải danh sách đơn hàng' : 'Could not load orders'}
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {loadError}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOrdersAndReturns()}
            className="btn-primary px-6 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isVi ? 'Thử lại' : 'Retry'}</span>
          </button>
        </div>
      )}

      {/* Quick KPI Summary Strip */}
      {visibleOrders.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="rounded-2xl border p-4 flex items-center gap-3.5 text-left transition-all cursor-pointer hover:opacity-95"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: statusFilter === 'all' ? 'var(--primary)' : 'var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--surface-2)',
                color: 'var(--primary)',
              }}
            >
              <Package className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                {isVi ? 'Tổng đơn hàng' : 'Total orders'}
              </span>
              <span className="font-heading text-2xl font-extrabold tabular-nums" style={{ color: 'var(--primary)' }}>
                {visibleOrders.length}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('in_progress')}
            className="rounded-2xl border p-4 flex items-center gap-3.5 text-left transition-all cursor-pointer hover:opacity-95"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor:
                statusFilter === 'in_progress' || statusFilter === 'pending'
                  ? 'var(--primary)'
                  : 'var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'rgba(14, 165, 233, 0.12)',
                color: '#0369A1',
              }}
            >
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                {isVi ? 'Đang xử lý & giao' : 'Active & shipping'}
              </span>
              <span className="font-heading text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text)' }}>
                {inProgressCount}
              </span>
            </div>
          </button>

          <button
            type="button"
            data-testid="kpi-pending-reviews-btn"
            onClick={() => setStatusFilter('reviews')}
            className="rounded-2xl border p-4 flex items-center gap-3.5 text-left transition-all cursor-pointer hover:opacity-95"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: statusFilter === 'reviews' ? 'var(--primary)' : 'var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'rgba(232, 163, 61, 0.16)',
                color: '#C6821E',
              }}
            >
              <Star className="w-5 h-5 fill-[#E8A33D] text-[#E8A33D]" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                {isVi ? 'Sản phẩm chờ đánh giá' : 'Products to review'}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="font-heading text-2xl font-extrabold tabular-nums" style={{ color: '#9A6310' }}>
                  {pendingReviewTargets.length}
                </span>
                <span className="text-[11px] font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                  · {userSubmittedReviews.length} {isVi ? 'đã đánh giá' : 'reviewed'}
                </span>
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Redesigned 2-Tier Navigation & Search Toolbar */}
      {visibleOrders.length > 0 && (
        <div
          className="rounded-[24px] border overflow-hidden"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          {/* Tier 1: Primary Mode Switcher (Orders vs. Product Reviews) + Search */}
          <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              className="inline-flex items-center gap-1 p-1 rounded-full border self-start"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  if (statusFilter === 'reviews') setStatusFilter('all');
                }}
                className="px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                style={{
                  backgroundColor:
                    statusFilter !== 'reviews' ? 'var(--primary)' : 'transparent',
                  color:
                    statusFilter !== 'reviews'
                      ? 'var(--on-primary)'
                      : 'var(--text-muted)',
                }}
              >
                <Package className="w-3.5 h-3.5" />
                <span>{isVi ? 'Đơn hàng' : 'Orders'}</span>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[10.5px] font-extrabold tabular-nums"
                  style={{
                    backgroundColor:
                      statusFilter !== 'reviews'
                        ? 'rgba(255,255,255,0.2)'
                        : 'var(--surface-2)',
                    color:
                      statusFilter !== 'reviews'
                        ? 'var(--on-primary)'
                        : 'var(--primary)',
                  }}
                >
                  {visibleOrders.length}
                </span>
              </button>

              <button
                type="button"
                data-testid="order-filter-reviews"
                onClick={() => setStatusFilter('reviews')}
                className="px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                style={{
                  backgroundColor:
                    statusFilter === 'reviews' ? 'var(--primary)' : 'transparent',
                  color:
                    statusFilter === 'reviews'
                      ? 'var(--on-primary)'
                      : 'var(--text-muted)',
                }}
              >
                <Star
                  className="w-3.5 h-3.5"
                  style={{
                    fill: statusFilter === 'reviews' ? 'var(--on-primary)' : '#E8A33D',
                    color: statusFilter === 'reviews' ? 'var(--on-primary)' : '#E8A33D',
                  }}
                />
                <span>{isVi ? 'Đánh giá sản phẩm' : 'Product Reviews'}</span>
                {pendingReviewTargets.length > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10.5px] font-extrabold tabular-nums"
                    style={{
                      backgroundColor:
                        statusFilter === 'reviews'
                          ? 'rgba(255,255,255,0.2)'
                          : 'rgba(232, 163, 61, 0.2)',
                      color:
                        statusFilter === 'reviews' ? 'var(--on-primary)' : '#9A6310',
                    }}
                  >
                    {pendingReviewTargets.length}
                  </span>
                )}
              </button>
            </div>

            {statusFilter !== 'reviews' && (
              <div
                className="flex items-center gap-2 w-full sm:w-72 md:w-80 h-[40px] px-3.5 rounded-full border shrink-0 transition-shadow focus-within:ring-2 focus-within:ring-[var(--coral)] focus-within:border-transparent"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <Search
                  className="w-4 h-4 shrink-0 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  data-testid="my-orders-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isVi ? 'Tìm mã đơn hoặc tên sản phẩm...' : 'Search order code or product...'
                  }
                  className="w-full min-w-0 bg-transparent border-0 outline-none text-xs font-medium placeholder:text-[var(--text-muted)]"
                  style={{ color: 'var(--text)' }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={isVi ? 'Xóa tìm kiếm' : 'Clear search'}
                    className="p-1 rounded-full shrink-0 hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Tier 2: Single-Row Underline Status Tabs (Never wraps orphan pills) */}
          {statusFilter !== 'reviews' && (
            <div
              className="border-t px-2 sm:px-4 overflow-x-auto scrollbar-none"
              style={{ borderColor: 'var(--border)' }}
            >
              <div
                role="tablist"
                aria-label={isVi ? 'Lọc theo trạng thái đơn hàng' : 'Filter by order status'}
                className="flex items-center gap-1 min-w-max"
              >
                {(
                  [
                    {
                      id: 'all',
                      vi: 'Tất cả',
                      en: 'All',
                      count: visibleOrders.length,
                    },
                    {
                      id: 'pending',
                      vi: 'Chờ xác nhận',
                      en: 'Pending',
                      count: visibleOrders.filter((o) => o.status === 'pending').length,
                    },
                    {
                      id: 'in_progress',
                      vi: 'Đang giao',
                      en: 'Shipping',
                      count: visibleOrders.filter(
                        (o) => o.status === 'packing' || o.status === 'shipping'
                      ).length,
                    },
                    {
                      id: 'received',
                      vi: 'Đã nhận',
                      en: 'Received',
                      count: visibleOrders.filter(
                        (o) => o.status === 'received' || o.status === 'delivered'
                      ).length,
                    },
                    {
                      id: 'returned',
                      vi: 'Đổi trả / Hoàn tiền',
                      en: 'Returns',
                      count: returnRelatedCount,
                    },
                    {
                      id: 'cancelled',
                      vi: 'Đã hủy',
                      en: 'Cancelled',
                      count: cancelledCount,
                    },
                  ] as const
                ).map((flt) => {
                  const active = statusFilter === flt.id;
                  return (
                    <button
                      key={flt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`order-filter-${flt.id}`}
                      onClick={() => setStatusFilter(flt.id)}
                      className="relative px-3.5 py-3 text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:opacity-90"
                      style={{
                        color: active ? 'var(--primary)' : 'var(--text-muted)',
                      }}
                    >
                      <span>{isVi ? flt.vi : flt.en}</span>
                      {flt.count > 0 && (
                        <span
                          className="px-1.5 py-0.5 rounded-full text-[10.5px] font-extrabold tabular-nums leading-none"
                          style={{
                            backgroundColor: active
                              ? 'var(--primary)'
                              : 'var(--surface-2)',
                            color: active
                              ? 'var(--on-primary)'
                              : 'var(--text-muted)',
                          }}
                        >
                          {flt.count}
                        </span>
                      )}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 left-3 right-3 h-[3px] rounded-t-full"
                          style={{ backgroundColor: 'var(--primary)' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Guest Lookup Form */}
      {!currentUser && (
        <form
          onSubmit={handleGuestLookup}
          className="max-w-xl rounded-[24px] border p-6 space-y-4"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <h2 className="font-heading text-lg font-extrabold" style={{ color: 'var(--primary)' }}>
            {isVi ? 'Tra cứu đơn hàng nhanh' : 'Look up your order'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value)}
              placeholder={isVi ? 'Mã đơn (vd: ORD-94821)' : 'Order code'}
              className="form-input text-sm"
              required
            />
            <input
              type="tel"
              value={lookupPhone}
              onChange={(e) => setLookupPhone(e.target.value)}
              placeholder={isVi ? 'Số điện thoại đặt hàng' : 'Phone number'}
              className="form-input text-sm"
              required
            />
          </div>
          {lookupError && <p className="text-xs font-bold text-rose-600">{lookupError}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="btn-primary px-5 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{isVi ? 'Tra cứu' : 'Look up'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="btn-secondary px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              {isVi ? 'Đăng nhập xem tất cả đơn' : 'Sign in to view all'}
            </button>
          </div>
        </form>
      )}

      {/* Main Content: Product Reviews Tab vs. Orders List */}
      {visibleOrders.length === 0 ? (
        currentUser ? (
          <div
            className="rounded-[24px] border p-10 text-center space-y-4 max-w-2xl mx-auto"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <Package className="w-10 h-10 mx-auto" style={{ color: 'var(--primary)' }} />
            <h2 className="font-heading text-xl font-bold" style={{ color: 'var(--primary)' }}>
              {isVi ? 'Bạn chưa có đơn hàng nào' : 'You have no orders yet'}
            </h2>
            <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Khám phá thức ăn, phụ kiện và sản phẩm chăm sóc thú cưng chuẩn thú y tại Animora.'
                : 'Explore vet-curated food, accessories, and pet care essentials at Animora.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="btn-primary px-6 py-2.5 text-sm font-bold cursor-pointer"
            >
              {isVi ? 'Khám phá Cửa hàng' : 'Browse Shop'}
            </button>
          </div>
        ) : null
      ) : statusFilter === 'reviews' ? (
        <OrderReviewsSection
          lang={lang}
          pendingTargets={pendingReviewTargets}
          submittedReviews={userSubmittedReviews}
          products={products}
          onOpenReviewDialog={setReviewingTarget}
          onNavigateUrl={onNavigateUrl}
        />
      ) : filteredOrders.length === 0 ? (
        <div
          className="rounded-[24px] border p-8 text-center space-y-3"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <p className="text-sm font-bold" style={{ color: 'var(--primary)' }}>
            {searchQuery
              ? isVi
                ? `Không tìm thấy đơn hàng khớp với "${searchQuery}".`
                : `No orders matched "${searchQuery}".`
              : isVi
                ? 'Không có đơn hàng nào ở trạng thái này.'
                : 'No orders match this status filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="btn-secondary px-4 py-2 text-xs font-bold cursor-pointer"
          >
            {isVi ? 'Xem tất cả đơn hàng' : 'View all orders'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const linkedReturn = returns.find(
              (r) => r.orderCode.toUpperCase() === order.orderCode.toUpperCase()
            );
            return (
              <OrderCard
                key={order.id}
                order={order}
                lang={lang}
                products={products}
                linkedReturn={linkedReturn}
                reviewsByKey={reviewsByKey}
                onOpenCancelModal={setCancellingOrder}
                onOpenReturnPage={openReturnPageForOrder}
                onConfirmReceived={handleConfirmReceived}
                onOpenReviewDialog={setReviewingTarget}
                onPayOrderViaPayos={handlePayOrderViaPayos}
                isPayingOrder={payingOrderId === order.id}
                onReorderOrder={handleReorderOrder}
                onNavigateUrl={onNavigateUrl}
                onOpenDetail={(ord) => setSelectedOrderId(ord.id)}
              />
            );
          })}
        </div>
      )}

      {/* Drawers & Dialogs */}
      <OrderDetailDrawer
        order={
          selectedOrderId
            ? orders.find((o) => o.id === selectedOrderId) ?? null
            : null
        }
        lang={lang}
        products={products}
        linkedReturn={(() => {
          const target = selectedOrderId
            ? orders.find((o) => o.id === selectedOrderId)
            : null;
          if (!target) return undefined;
          return returns.find(
            (r) => r.orderCode.toUpperCase() === target.orderCode.toUpperCase()
          );
        })()}
        reviewsByKey={reviewsByKey}
        isPayingOrder={Boolean(selectedOrderId && payingOrderId === selectedOrderId)}
        onClose={() => {
          setSelectedOrderId(null);
          lastOpenedOrderParamRef.current = null;
          if (typeof window !== 'undefined' && window.location.search.includes('order=')) {
            window.history.replaceState({}, '', '/don-hang');
          }
        }}
        onOpenCancelModal={setCancellingOrder}
        onOpenReturnPage={openReturnPageForOrder}
        onConfirmReceived={handleConfirmReceived}
        onOpenReviewDialog={setReviewingTarget}
        onPayOrderViaPayos={handlePayOrderViaPayos}
        onReorderOrder={handleReorderOrder}
        onNavigateUrl={onNavigateUrl}
      />

      <CancelOrderDialog
        order={cancellingOrder}
        lang={lang}
        onClose={() => setCancellingOrder(null)}
        onConfirmCancel={handleConfirmCancelOrder}
      />

      <ProductReviewDialog
        target={reviewingTarget}
        lang={lang}
        pets={pets}
        onClose={() => setReviewingTarget(null)}
        onSubmitReview={handleSubmitProductReview}
      />
    </div>
  );
};
