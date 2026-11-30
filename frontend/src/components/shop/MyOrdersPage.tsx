import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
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
  cancelCustomerOrderInStorage,
  createReturnRefundRequest,
  doesOrderBelongToUser,
  readOrdersFromStorage,
  readReturnsFromStorage,
  updateOrderStatusInStorage,
} from '@/utils/orderSync';
import {
  PRODUCT_REVIEWS_SYNC_EVENT,
  createCustomerProductReviewInStorage,
  getOrderItemReviewKey,
  isOrderEligibleForReview,
  readCustomerProductReviewsFromStorage,
  resolveOrderItemProduct,
  type CustomerProductReview,
  type OrderReviewableItemTarget,
} from '@/utils/productReviewSync';
import { cleanBookingPhoneDigits } from '@/data/serviceBookingData';
import { evaluateOrderReturnEligibility } from '@/utils/orderReturnPolicy';
import { OrderReturnPageView } from './OrderReturnPageView';
import { OrderCard } from './orders/OrderCard';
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
  | 'delivered'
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
  const [reviewingTarget, setReviewingTarget] =
    useState<OrderReviewableItemTarget | null>(null);

  useEffect(() => {
    const syncData = () => {
      setOrders(readOrdersFromStorage());
      setReturns(readReturnsFromStorage());
      setProductReviews(readCustomerProductReviewsFromStorage());
    };
    syncData();
    window.addEventListener(ORDERS_SYNC_EVENT, syncData);
    window.addEventListener(PRODUCT_REVIEWS_SYNC_EVENT, syncData);
    window.addEventListener('storage', syncData);
    return () => {
      window.removeEventListener(ORDERS_SYNC_EVENT, syncData);
      window.removeEventListener(PRODUCT_REVIEWS_SYNC_EVENT, syncData);
      window.removeEventListener('storage', syncData);
    };
  }, []);

  const visibleOrders = useMemo(() => {
    if (currentUser) {
      return orders.filter((o) => doesOrderBelongToUser(o, currentUser));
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
              (o) => o.status === 'packing' || o.status === 'shipping'
            )
          : statusFilter === 'returned'
            ? visibleOrders.filter(
                (o) =>
                  o.status === 'returned' ||
                  returnsByOrderCode.has(o.orderCode.toUpperCase())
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

  const handleSubmitReturn = (payload: {
    order: CustomerOrder;
    productName: string;
    requestType: ReturnRequestType;
    reason: string;
    refundAmount: number;
  }) => {
    createReturnRefundRequest({
      orderCode: payload.order.orderCode,
      userId: currentUser?.id ?? null,
      customerName: payload.order.customerName,
      phone: payload.order.phone,
      productName: payload.productName,
      requestType: payload.requestType,
      reason: payload.reason,
      refundAmount: payload.refundAmount,
    });
    setReturns(readReturnsFromStorage());
    closeReturnPage('returned');
    onShowToast(
      isVi
        ? `Đã gửi yêu cầu đổi trả/hoàn hàng cho đơn ${payload.order.orderCode}!`
        : `Submitted return/refund request for ${payload.order.orderCode}!`
    );
  };

  const handleConfirmReceived = (order: CustomerOrder) => {
    const nextOrders = updateOrderStatusInStorage(order.id, 'received');
    setOrders(nextOrders);
    onShowToast(
      isVi
        ? `Đã xác nhận nhận hàng thành công cho đơn ${order.orderCode}! Bạn có thể đánh giá sản phẩm ngay.`
        : `Confirmed receipt for order ${order.orderCode}! You can review your items now.`
    );
  };

  const handleConfirmCancelOrder = (order: CustomerOrder, finalReason: string) => {
    const result = cancelCustomerOrderInStorage(order.id, finalReason);
    if (!result.ok) {
      onShowToast(
        result.reason ||
          (isVi ? 'Không thể hủy đơn hàng này.' : 'Cannot cancel this order.')
      );
      setCancellingOrder(null);
      return;
    }

    setOrders(result.orders);
    const hadVoucher = Boolean(order.couponCode);
    setCancellingOrder(null);
    onShowToast(
      isVi
        ? `Đã hủy đơn ${order.orderCode}${hadVoucher ? ' và hoàn lại lượt dùng voucher' : ''}.`
        : `Cancelled order ${order.orderCode}${hadVoucher ? ' and restored your voucher' : ''}.`
    );
  };

  const handleSubmitProductReview = (payload: {
    target: OrderReviewableItemTarget;
    stars: 1 | 2 | 3 | 4 | 5;
    tags: string[];
    petInfoVi: string;
    petInfoEn: string;
    comment: string;
  }) => {
    const { target, stars, tags, petInfoVi, petInfoEn, comment } = payload;
    const res = createCustomerProductReviewInStorage({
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
    });

    setReviewingTarget(null);
    if (!res.ok) {
      onShowToast(
        res.reason ||
          (isVi
            ? 'Sản phẩm này đã được đánh giá trước đó.'
            : 'This product has already been reviewed.')
      );
      return;
    }

    setProductReviews(res.reviews);
    onShowToast(
      isVi
        ? `Cảm ơn bạn đã đánh giá ${stars}★ cho "${target.item.productName}"!`
        : `Thank you for rating "${target.item.productName}" ${stars}★!`
    );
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
                      id: 'delivered',
                      vi: 'Đã giao',
                      en: 'Delivered',
                      count: visibleOrders.filter((o) => o.status === 'delivered').length,
                    },
                    {
                      id: 'received',
                      vi: 'Đã nhận',
                      en: 'Received',
                      count: visibleOrders.filter((o) => o.status === 'received').length,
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
                onReorderOrder={handleReorderOrder}
                onNavigateUrl={onNavigateUrl}
              />
            );
          })}
        </div>
      )}

      {/* Dialogs */}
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
