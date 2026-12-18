import React, { useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Star,
  Tag,
  Truck,
  XCircle,
} from 'lucide-react';
import type { Language, Product } from '@/types';
import type { CustomerOrder, ReturnRefundRequest } from '@/types/order.type';
import { getOrderStatusLabel } from '@/sync/orderSync';
import { formatVnd } from '@/policies/cartLogic';
import { resolveOrderDeliveryEstimate } from '@/policies/orderDeliveryEstimate';
import { evaluateOrderReturnEligibility } from '@/policies/orderReturnPolicy';
import {
  getOrderItemReviewKey,
  isOrderEligibleForReview,
  resolveOrderItemProduct,
  type CustomerProductReview,
  type OrderReviewableItemTarget,
} from '@/sync/productReviewSync';

interface OrderCardProps {
  order: CustomerOrder;
  lang: Language;
  products: Product[];
  linkedReturn?: ReturnRefundRequest;
  reviewsByKey: Map<string, CustomerProductReview>;
  onOpenCancelModal: (order: CustomerOrder) => void;
  onOpenReturnPage: (order: CustomerOrder) => void;
  onConfirmReceived: (order: CustomerOrder) => void;
  onOpenReviewDialog: (target: OrderReviewableItemTarget) => void;
  onPayOrderViaPayos?: (order: CustomerOrder) => void;
  isPayingOrder?: boolean;
  onReorderOrder?: (order: CustomerOrder) => void;
  onNavigateUrl?: (path: string) => void;
  onOpenDetail?: (order: CustomerOrder) => void;
}

const DELIVERY_STEPS = [
  { id: 'pending', vi: 'Chờ xác nhận', en: 'Pending', Icon: Clock },
  { id: 'packing', vi: 'Đóng gói', en: 'Packing', Icon: Package },
  { id: 'shipping', vi: 'Đang giao', en: 'Shipping', Icon: Truck },
  { id: 'received', vi: 'Đã nhận', en: 'Received', Icon: PackageCheck },
] as const;

function getStatusPillClass(status: CustomerOrder['status']): string | null {
  switch (status) {
    case 'delivered':
    case 'received':
      return 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300';
    case 'shipping':
    case 'packing':
      return 'bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300';
    case 'cancelled':
      return 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300';
    case 'returned':
      return 'bg-amber-500/14 border-amber-500/35 text-amber-800 dark:text-amber-300';
    default:
      return null;
  }
}

export const OrderCard = ({
  order,
  lang,
  products,
  linkedReturn,
  reviewsByKey,
  onOpenCancelModal,
  onOpenReturnPage,
  onConfirmReceived,
  onOpenReviewDialog,
  onPayOrderViaPayos,
  isPayingOrder = false,
  onReorderOrder,
  onNavigateUrl,
  onOpenDetail,
}: OrderCardProps) => {
  const isVi = lang === 'vi';
  const [copied, setCopied] = useState(false);

  const reviewEligible = isOrderEligibleForReview(order);
  const returnElig = evaluateOrderReturnEligibility(order);
  const canCancelDirectly = order.status === 'pending' || order.status === 'packing';
  const normalizedPaymentStatus = String(order.paymentStatus || '').toUpperCase();
  const isBankingPaid = order.paymentMethod === 'Banking' && normalizedPaymentStatus === 'PAID';
  const needsPayosPayment =
    order.paymentMethod === 'Banking' &&
    normalizedPaymentStatus !== 'PAID' &&
    order.status !== 'cancelled' &&
    order.status !== 'returned' &&
    order.status !== 'delivered' &&
    order.status !== 'received';
  const statusPillClass = getStatusPillClass(order.status);
  const deliveryEstimate = resolveOrderDeliveryEstimate(order, lang);

  const itemTargets: OrderReviewableItemTarget[] = order.items.map((item) => {
    const resolvedProduct = resolveOrderItemProduct(item, products);
    const productId = item.productId || resolvedProduct?.id || item.productName;
    const reviewKey = getOrderItemReviewKey(
      order.orderCode,
      productId,
      item.productName,
      item.selectedSpec
    );
    return {
      reviewKey,
      order,
      item,
      resolvedProduct,
      productId,
      productSlug: resolvedProduct?.slug,
      productImage: item.image || resolvedProduct?.image,
    };
  });

  const unreviewedTargets = reviewEligible
    ? itemTargets.filter((t) => !reviewsByKey.has(t.reviewKey))
    : [];

  const handleCopyCode = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(order.orderCode).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const renderStatusIcon = (status: CustomerOrder['status']) => {
    switch (status) {
      case 'pending':
        return <Clock className="w-3.5 h-3.5" />;
      case 'packing':
        return <Package className="w-3.5 h-3.5" />;
      case 'shipping':
        return <Truck className="w-3.5 h-3.5" />;
      case 'delivered':
        return <CheckCircle2 className="w-3.5 h-3.5" />;
      case 'received':
        return <PackageCheck className="w-3.5 h-3.5" />;
      case 'returned':
        return <RotateCcw className="w-3.5 h-3.5" />;
      case 'cancelled':
        return <XCircle className="w-3.5 h-3.5" />;
    }
  };

  const normalizedStepStatus = order.status === 'delivered' ? 'received' : order.status;
  const currentStepIdx = DELIVERY_STEPS.findIndex((s) => s.id === normalizedStepStatus);

  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!onOpenDetail) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;
    onOpenDetail(order);
  };

  return (
    <article
      data-testid={`customer-order-card-${order.orderCode}`}
      onClick={handleCardClick}
      className={`rounded-[24px] border overflow-hidden transition-all ${
        onOpenDetail ? 'cursor-pointer hover:border-[var(--primary)]/50' : ''
      }`}
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* Order Card Header Strip */}
      <div
        className="px-5 sm:px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--surface-2)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex items-center gap-1.5">
            <span
              className="font-heading text-base sm:text-lg font-extrabold tracking-tight"
              style={{ color: 'var(--primary)' }}
            >
              {order.orderCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              title={isVi ? 'Sao chép mã đơn' : 'Copy order code'}
              aria-label={isVi ? 'Sao chép mã đơn' : 'Copy order code'}
              className="p-1 rounded-md hover:opacity-80 cursor-pointer transition-opacity"
              style={{ color: 'var(--text-muted)' }}
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <span
            className="text-xs font-medium tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            {order.createdAt}
          </span>
          <span
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <CreditCard className="w-3 h-3" style={{ color: 'var(--primary)' }} />
            <span>{order.paymentMethod === 'Banking' ? 'PayOS / VietQR' : 'COD'}</span>
          </span>
          {needsPayosPayment && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border bg-amber-500/14 border-amber-500/35 text-amber-800 dark:text-amber-300">
              <Clock className="w-3 h-3" />
              <span>{isVi ? 'Chờ thanh toán PayOS' : 'Awaiting PayOS'}</span>
            </span>
          )}
          {isBankingPaid && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3 h-3" />
              <span>{isVi ? 'Đã thanh toán' : 'Paid'}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            data-testid={`order-status-badge-${order.orderCode}`}
            className={`px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 border shrink-0 ${
              statusPillClass ?? ''
            }`}
            style={
              statusPillClass
                ? undefined
                : {
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--primary)',
                  }
            }
          >
            {renderStatusIcon(order.status)}
            <span>{getOrderStatusLabel(order.status, lang)}</span>
          </span>

          {onOpenDetail && (
            <button
              type="button"
              data-testid={`order-detail-btn-${order.orderCode}`}
              onClick={() => onOpenDetail(order)}
              className="px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg)]"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--primary)',
              }}
            >
              <span>{isVi ? 'Chi tiết' : 'Details'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {/* Product Items List with Thumbnails & Per-Item Review */}
        <div className="divide-y divide-[var(--border)]">
          {itemTargets.map((target, idx) => {
            const existingReview = reviewsByKey.get(target.reviewKey);
            const productUrl = target.productSlug
              ? `/cua-hang/${encodeURIComponent(target.productSlug)}`
              : null;

            return (
              <div
                key={`${order.id}-item-${idx}`}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={!productUrl || !onNavigateUrl}
                    onClick={() => productUrl && onNavigateUrl?.(productUrl)}
                    className={`w-14 h-14 rounded-2xl border p-1.5 shrink-0 flex items-center justify-center overflow-hidden ${
                      productUrl && onNavigateUrl ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                    }`}
                    style={{
                      backgroundColor: 'var(--surface-2)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    {target.productImage ? (
                      <img
                        loading="lazy"
                        decoding="async"
                        src={target.productImage}
                        alt={target.item.productName}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Package className="w-6 h-6" style={{ color: 'var(--primary)' }} />
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    {productUrl && onNavigateUrl ? (
                      <button
                        type="button"
                        onClick={() => onNavigateUrl(productUrl)}
                        className="text-left font-bold text-sm leading-snug hover:underline cursor-pointer line-clamp-2"
                        style={{ color: 'var(--text)' }}
                      >
                        {target.item.productName}
                      </button>
                    ) : (
                      <p
                        className="font-bold text-sm leading-snug line-clamp-2"
                        style={{ color: 'var(--text)' }}
                      >
                        {target.item.productName}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {target.item.selectedSpec && (
                        <span
                          className="px-2 py-0.5 rounded-full font-semibold"
                          style={{
                            backgroundColor: 'var(--bg)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {target.item.selectedSpec}
                        </span>
                      )}
                      <span
                        className="font-semibold tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {formatVnd(target.item.price)} × {target.item.quantity}
                      </span>
                    </div>

                    {/* Read-only submitted review summary (stars only) */}
                    {reviewEligible && existingReview && (
                      <div
                        data-testid={`item-reviewed-badge-${order.orderCode}-${idx}`}
                        aria-label={`${existingReview.stars}/5`}
                        className="mt-1.5 inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full border"
                        style={{
                          backgroundColor: 'rgba(232, 163, 61, 0.08)',
                          borderColor: 'rgba(232, 163, 61, 0.35)',
                        }}
                      >
                        {[1, 2, 3, 4, 5].map((starIdx) => (
                          <Star
                            key={starIdx}
                            className={`w-3.5 h-3.5 ${
                              starIdx <= existingReview.stars
                                ? 'fill-[#E8A33D] text-[#E8A33D]'
                                : 'text-amber-300/60'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 pl-[70px] sm:pl-0 shrink-0">
                  <span
                    className="font-extrabold text-sm sm:text-base tabular-nums"
                    style={{ color: 'var(--primary)' }}
                  >
                    {formatVnd(target.item.price * target.item.quantity)}
                  </span>

                  {reviewEligible && !existingReview && (
                    <button
                      type="button"
                      data-testid={`rate-item-btn-${order.orderCode}-${idx}`}
                      onClick={() => onOpenReviewDialog(target)}
                      className="px-3 py-1.5 rounded-full text-xs font-extrabold border inline-flex items-center gap-1 cursor-pointer transition-colors hover:opacity-90 text-amber-800 dark:text-amber-300"
                      style={{
                        backgroundColor: 'rgba(232, 163, 61, 0.14)',
                        borderColor: 'rgba(232, 163, 61, 0.45)',
                      }}
                    >
                      <Star className="w-3.5 h-3.5 fill-[#E8A33D] text-[#E8A33D]" />
                      <span>{isVi ? 'Đánh giá' : 'Review'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Sleek 4-step Delivery Progress Timeline */}
        {order.status !== 'returned' && order.status !== 'cancelled' && (
          <div
            className="rounded-2xl border px-4 py-3.5"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="grid grid-cols-4 gap-1 relative">
              {DELIVERY_STEPS.map((st, idx) => {
                const Icon = st.Icon;
                const isCurrent = idx === currentStepIdx;
                const isDone = currentStepIdx >= idx;
                return (
                  <div key={st.id} className="flex flex-col items-center text-center relative">
                    {idx > 0 && (
                      <div
                        aria-hidden="true"
                        className="hidden sm:block absolute top-3.5 right-1/2 w-full h-[2px] -z-0"
                        style={{
                          backgroundColor: isDone ? 'var(--primary)' : 'var(--border)',
                        }}
                      />
                    )}
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center relative z-10 border transition-colors"
                      style={{
                        backgroundColor: isCurrent
                          ? 'var(--primary)'
                          : isDone
                            ? 'var(--surface-2)'
                            : 'var(--surface)',
                        borderColor: isDone ? 'var(--primary)' : 'var(--border)',
                        color: isCurrent
                          ? 'var(--on-primary)'
                          : isDone
                            ? 'var(--primary)'
                            : 'var(--text-muted)',
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span
                      className="mt-1.5 text-[10px] sm:text-[11px] leading-tight font-bold"
                      style={{
                        color: isCurrent
                          ? 'var(--primary)'
                          : isDone
                            ? 'var(--text)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {isVi ? st.vi : st.en}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Shipping + Total Summary Row */}
        <div
          className="pt-3.5 border-t flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="text-xs space-y-1 min-w-0 flex-1" style={{ color: 'var(--text-muted)' }}>
            <div className="flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
              <span className="leading-snug">
                {isVi ? 'Giao tới: ' : 'Ship to: '}
                <strong style={{ color: 'var(--text)' }}>{order.shippingAddress}</strong>
              </span>
            </div>
            {deliveryEstimate && (
              <div
                data-testid={`order-delivery-estimate-${order.orderCode}`}
                className="flex items-center gap-1.5 font-semibold"
                style={{
                  color: deliveryEstimate.isEstimated
                    ? 'var(--primary)'
                    : 'var(--text-muted)',
                }}
              >
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>{deliveryEstimate.headline}</span>
              </div>
            )}
            {order.couponCode && (
              <div className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--primary)' }}>
                <Tag className="w-3 h-3 shrink-0" />
                <span>
                  {isVi ? 'Voucher: ' : 'Voucher: '}
                  <span className="font-mono font-extrabold">{order.couponCode}</span>
                  {typeof order.discountAmount === 'number' && order.discountAmount > 0
                    ? ` (-${formatVnd(order.discountAmount)})`
                    : ''}
                </span>
              </div>
            )}
          </div>

          <div className="text-right shrink-0">
            <span className="block text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {isVi ? 'Tổng thanh toán' : 'Total paid'}
            </span>
            <span
              className="font-heading text-xl font-extrabold tabular-nums"
              style={{ color: 'var(--primary)' }}
            >
              {formatVnd(order.totalAmount)}
            </span>
          </div>
        </div>

        {/* Linked Return / Cancelled / Contextual Actions Footer */}
        {linkedReturn ? (
          <div
            data-testid={`order-return-status-${order.orderCode}`}
            className="p-4 rounded-2xl border space-y-2.5 text-xs"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
            }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading font-extrabold" style={{ color: 'var(--primary)' }}>
                  {isVi ? 'Yêu cầu đổi trả' : 'Return request'} {linkedReturn.requestCode}
                </span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  · {linkedReturn.createdAt}
                </span>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-bold inline-flex items-center gap-1 ${
                  linkedReturn.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : linkedReturn.status === 'rejected'
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                }`}
              >
                {linkedReturn.status === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                {linkedReturn.status === 'rejected' && <XCircle className="w-3 h-3" />}
                {linkedReturn.status === 'pending' && <Clock className="w-3 h-3" />}
                <span>
                  {linkedReturn.status === 'approved'
                    ? isVi
                      ? 'Đã duyệt hoàn tiền'
                      : 'Approved & Refunded'
                    : linkedReturn.status === 'rejected'
                      ? isVi
                        ? 'Từ chối đổi trả'
                        : 'Rejected'
                      : isVi
                        ? 'Đang chờ xét duyệt'
                        : 'Pending review'}
                </span>
              </span>
            </div>

            <div className="space-y-1">
              <div>
                <span style={{ color: 'var(--text-muted)' }}>
                  {isVi ? 'Sản phẩm đổi trả: ' : 'Returned item(s): '}
                </span>
                <strong style={{ color: 'var(--text)' }}>{linkedReturn.productName}</strong>
              </div>
              <div style={{ color: 'var(--text)' }}>
                <span style={{ color: 'var(--text-muted)' }}>
                  {isVi ? 'Lý do & Hình thức: ' : 'Reason & Method: '}
                </span>
                {linkedReturn.reason}
              </div>
            </div>

            <div
              className="pt-2 border-t flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <span style={{ color: 'var(--text-muted)' }}>
                {isVi ? 'Giá trị hoàn / đổi trả:' : 'Refund / Exchange amount:'}
              </span>
              <span className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--primary)' }}>
                {formatVnd(linkedReturn.refundAmount)}
              </span>
            </div>
          </div>
        ) : order.status === 'cancelled' ? (
          <div className="space-y-3">
            <div
              data-testid={`order-cancelled-info-${order.orderCode}`}
              className="p-3.5 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              <div className="space-y-0.5">
                <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--coral)' }}>
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isVi ? 'Đơn hàng đã được hủy' : 'Order cancelled'}
                    {order.cancelledAt ? ` · ${order.cancelledAt}` : ''}
                  </span>
                </div>
                {order.cancelReason && (
                  <p>
                    {isVi ? 'Lý do: ' : 'Reason: '}
                    <strong style={{ color: 'var(--text)' }}>{order.cancelReason}</strong>
                  </p>
                )}
              </div>
              <span className="text-[11px] font-semibold" style={{ color: 'var(--primary)' }}>
                {order.couponCode
                  ? isVi
                    ? 'Đã hoàn lại lượt dùng voucher'
                    : 'Voucher usage restored'
                  : order.paymentMethod === 'Banking'
                    ? isVi
                      ? 'Hoàn tiền chuyển khoản trong 1–3 ngày'
                      : 'Bank refund within 1–3 business days'
                    : isVi
                      ? 'Miễn phí hủy (0đ)'
                      : 'Free cancellation'}
              </span>
            </div>

            {onReorderOrder && (
              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid={`reorder-order-btn-${order.orderCode}`}
                  onClick={() => onReorderOrder(order)}
                  className="btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Mua lại' : 'Buy again'}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          order.status !== 'returned' && (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {canCancelDirectly
                  ? isVi
                    ? 'Bạn có thể hủy đơn miễn phí trước khi đơn bàn giao vận chuyển.'
                    : 'You can cancel this order for free before it ships.'
                  : order.status === 'shipping'
                    ? isVi
                      ? 'Đơn đang trên đường giao — bấm "Đã nhận" khi bạn nhận được hàng.'
                      : 'Order is on the way — click "Received" once delivered.'
                    : isVi
                      ? returnElig.reasonVi
                      : returnElig.reasonEn}
              </span>

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                {needsPayosPayment && onPayOrderViaPayos && (
                  <button
                    type="button"
                    disabled={isPayingOrder}
                    data-testid={`pay-order-payos-btn-${order.orderCode}`}
                    onClick={() => onPayOrderViaPayos(order)}
                    className="btn-primary px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isPayingOrder ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isPayingOrder
                        ? isVi
                          ? 'Đang mở PayOS...'
                          : 'Opening PayOS...'
                        : isVi
                          ? 'Thanh toán ngay qua PayOS'
                          : 'Pay now via PayOS'}
                    </span>
                  </button>
                )}

                {canCancelDirectly && (
                  <button
                    type="button"
                    data-testid={`cancel-order-btn-${order.orderCode}`}
                    onClick={() => onOpenCancelModal(order)}
                    className="px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors hover:opacity-90"
                    style={{
                      borderColor: 'var(--coral)',
                      color: 'var(--coral)',
                      backgroundColor: 'transparent',
                    }}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Hủy đơn hàng' : 'Cancel order'}</span>
                  </button>
                )}

                {returnElig.eligible && (
                  <button
                    type="button"
                    data-testid={`request-return-btn-${order.orderCode}`}
                    onClick={() => onOpenReturnPage(order)}
                    className="btn-secondary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Đổi trả / Hoàn hàng' : 'Return / Refund'}</span>
                  </button>
                )}

                {unreviewedTargets.length > 0 && (
                  <button
                    type="button"
                    data-testid={`review-order-cta-${order.orderCode}`}
                    onClick={() => onOpenReviewDialog(unreviewedTargets[0])}
                    className="px-4 py-2 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:opacity-90 text-amber-800 dark:text-amber-300"
                    style={{
                      backgroundColor: 'rgba(232, 163, 61, 0.14)',
                      borderColor: 'rgba(232, 163, 61, 0.48)',
                    }}
                  >
                    <Star className="w-3.5 h-3.5 fill-[#E8A33D] text-[#E8A33D]" />
                    <span>
                      {isVi
                        ? `Đánh giá (${unreviewedTargets.length})`
                        : `Review (${unreviewedTargets.length})`}
                    </span>
                  </button>
                )}

                {(order.status === 'shipping' || order.status === 'delivered') && (
                  <button
                    type="button"
                    data-testid={`confirm-received-btn-${order.orderCode}`}
                    onClick={() => onConfirmReceived(order)}
                    className="btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Đã nhận' : 'Received'}</span>
                  </button>
                )}

                {onReorderOrder && (order.status === 'delivered' || order.status === 'received') && (
                  <button
                    type="button"
                    data-testid={`reorder-order-btn-${order.orderCode}`}
                    onClick={() => onReorderOrder(order)}
                    className={`${
                      order.status === 'received' ? 'btn-primary' : 'btn-secondary'
                    } px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Mua lại' : 'Buy again'}</span>
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </article>
  );
};

