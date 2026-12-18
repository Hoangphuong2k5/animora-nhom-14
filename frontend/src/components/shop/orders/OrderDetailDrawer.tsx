'use client';

import React, { useState } from 'react';
import {
  CalendarClock,
  Check,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Star,
  Store,
  Tag,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import type { Language, Product } from '@/types';
import type { CustomerOrder, ReturnRefundRequest } from '@/types/order.type';
import { formatVnd } from '@/policies/cartLogic';
import { resolveOrderDeliveryEstimate } from '@/policies/orderDeliveryEstimate';
import { getOrderStatusLabel } from '@/sync/orderSync';
import { evaluateOrderReturnEligibility } from '@/policies/orderReturnPolicy';
import {
  getOrderItemReviewKey,
  isOrderEligibleForReview,
  resolveOrderItemProduct,
  type CustomerProductReview,
  type OrderReviewableItemTarget,
} from '@/sync/productReviewSync';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';

interface OrderDetailDrawerProps {
  order: CustomerOrder | null;
  lang: Language;
  products: Product[];
  linkedReturn?: ReturnRefundRequest;
  reviewsByKey: Map<string, CustomerProductReview>;
  isPayingOrder?: boolean;
  onClose: () => void;
  onOpenCancelModal: (order: CustomerOrder) => void;
  onOpenReturnPage: (order: CustomerOrder) => void;
  onConfirmReceived: (order: CustomerOrder) => void;
  onOpenReviewDialog: (target: OrderReviewableItemTarget) => void;
  onPayOrderViaPayos?: (order: CustomerOrder) => void;
  onReorderOrder?: (order: CustomerOrder) => void;
  onNavigateUrl?: (path: string) => void;
}

const TIMELINE_STEPS = [
  { id: 'pending', vi: 'Đặt hàng thành công', en: 'Order placed', Icon: Clock },
  { id: 'packing', vi: 'Đang đóng gói', en: 'Packing', Icon: Package },
  { id: 'shipping', vi: 'Đang giao hàng', en: 'In transit', Icon: Truck },
  { id: 'received', vi: 'Khách đã nhận', en: 'Received', Icon: PackageCheck },
] as const;

function formatOrderTimestamp(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(trimmed);
  if (!match) return trimmed;
  const datePart = `${match[3]}/${match[2]}/${match[1]}`;
  return match[4] && match[5] ? `${datePart} · ${match[4]}:${match[5]}` : datePart;
}

function getDrawerStatusPillClass(status: CustomerOrder['status']): string {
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
      return 'bg-amber-500/12 border-amber-500/30 text-amber-800 dark:text-amber-300';
  }
}

function resolveStepTime(
  order: CustomerOrder,
  stepId: (typeof TIMELINE_STEPS)[number]['id']
): string | undefined {
  switch (stepId) {
    case 'pending':
      return formatOrderTimestamp(order.createdAt);
    case 'packing':
      return formatOrderTimestamp(order.packingAt);
    case 'shipping':
      return formatOrderTimestamp(order.shippingAt);
    case 'received':
      return formatOrderTimestamp(order.receivedAt || order.deliveredAt);
  }
}

/** Slide-over Drawer hiển thị đầy đủ chi tiết đơn hàng Cửa hàng của Khách hàng. */
export const OrderDetailDrawer = ({
  order,
  lang,
  products,
  linkedReturn,
  reviewsByKey,
  isPayingOrder = false,
  onClose,
  onOpenCancelModal,
  onOpenReturnPage,
  onConfirmReceived,
  onOpenReviewDialog,
  onPayOrderViaPayos,
  onReorderOrder,
  onNavigateUrl,
}: OrderDetailDrawerProps) => {
  const isVi = lang === 'vi';
  const [copied, setCopied] = useState(false);

  const handleCopyCode = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const normalizedPaymentStatus = String(order?.paymentStatus || '').toUpperCase();
  const isBankingPaid =
    order?.paymentMethod === 'Banking' && normalizedPaymentStatus === 'PAID';
  const needsPayosPayment =
    Boolean(order) &&
    order?.paymentMethod === 'Banking' &&
    normalizedPaymentStatus !== 'PAID' &&
    order?.status !== 'cancelled' &&
    order?.status !== 'returned' &&
    order?.status !== 'delivered' &&
    order?.status !== 'received';
  const canCancelDirectly =
    order?.status === 'pending' || order?.status === 'packing';
  const reviewEligible = order ? isOrderEligibleForReview(order) : false;
  const returnElig = order
    ? evaluateOrderReturnEligibility(order)
    : { eligible: false, reasonVi: '', reasonEn: '' };

  const computedSubtotal = order
    ? typeof order.subtotal === 'number' && order.subtotal > 0
      ? order.subtotal
      : order.items.reduce((sum, it) => sum + it.price * it.quantity, 0)
    : 0;
  const discountAmt = Math.max(0, Number(order?.discountAmount ?? 0));
  const shippingFee = order
    ? typeof order.shippingFee === 'number'
      ? Math.max(0, order.shippingFee)
      : order.fulfillmentMethod === 'pickup'
        ? 0
        : Math.max(0, order.totalAmount - Math.max(0, computedSubtotal - discountAmt))
    : 0;

  const normalizedStepStatus =
    order?.status === 'delivered' ? 'received' : order?.status;
  const currentStepIdx = order
    ? TIMELINE_STEPS.findIndex((s) => s.id === normalizedStepStatus)
    : -1;
  const isPickup = order?.fulfillmentMethod === 'pickup';
  const deliveryEstimate = order
    ? resolveOrderDeliveryEstimate(order, lang)
    : null;

  const itemTargets: OrderReviewableItemTarget[] = order
    ? order.items.map((item) => {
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
      })
    : [];

  return (
    <Sheet
      open={Boolean(order)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        data-testid={order ? `order-detail-drawer-${order.orderCode}` : 'order-detail-drawer'}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg p-0 gap-0 flex flex-col h-full border-l shadow-2xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        {order && (
          <>
        <SheetHeader
          className="px-5 py-4 border-b shrink-0 pr-12"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="font-mono text-xs font-extrabold tracking-tight"
              style={{ color: 'var(--primary)' }}
            >
              {order.orderCode}
            </span>
            <button
              type="button"
              onClick={() => handleCopyCode(order.orderCode)}
              aria-label={isVi ? 'Sao chép mã đơn' : 'Copy order code'}
              className="p-1 rounded-md hover:bg-[var(--surface-2)] cursor-pointer transition-colors"
              style={{ color: 'var(--text-muted)' }}
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${getDrawerStatusPillClass(order.status)}`}
            >
              {getOrderStatusLabel(order.status, lang)}
            </span>
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              {isPickup ? (
                <Store className="w-3 h-3" style={{ color: 'var(--primary)' }} />
              ) : (
                <Truck className="w-3 h-3" style={{ color: 'var(--primary)' }} />
              )}
              <span>
                {isPickup
                  ? isVi
                    ? 'Nhận tại quầy'
                    : 'Clinic Pickup'
                  : isVi
                    ? 'Giao hàng tận nơi'
                    : 'Delivery'}
              </span>
            </span>
          </div>

          <SheetTitle
            className="font-heading text-lg font-extrabold pt-0.5"
            style={{ color: 'var(--text)' }}
          >
            {isVi ? 'Chi tiết đơn hàng' : 'Order Details'}
          </SheetTitle>
          <SheetDescription
            className="text-xs flex items-center gap-1.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isVi ? 'Đặt lúc' : 'Placed at'}:{' '}
              {formatOrderTimestamp(order.createdAt) || order.createdAt}
            </span>
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0 overflow-hidden">
          <div className="p-5 space-y-4 text-xs">
            {/* 0. Ngày giao hàng dự kiến */}
            {deliveryEstimate && (
              <div
                data-testid={`drawer-delivery-estimate-${order.orderCode}`}
                className="p-3.5 rounded-2xl border flex items-start gap-3"
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--primary) 6%, var(--surface))',
                  borderColor:
                    'color-mix(in srgb, var(--primary) 24%, var(--border))',
                }}
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--surface)',
                    color: 'var(--primary)',
                  }}
                >
                  <CalendarClock className="w-4 h-4" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div
                    className="font-extrabold text-[13px]"
                    style={{ color: 'var(--primary)' }}
                  >
                    {deliveryEstimate.headline}
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {deliveryEstimate.subtext}
                  </p>
                </div>
              </div>
            )}

            {/* 1. Tiến trình đơn hàng */}
            <div
              className="p-4 rounded-2xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <span
                className="font-extrabold uppercase tracking-wider text-[11px] flex items-center gap-1.5"
                style={{ color: 'var(--primary)' }}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{isVi ? 'Tiến trình xử lý' : 'Order Timeline'}</span>
              </span>

              {order.status === 'cancelled' ? (
                <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/8 space-y-1">
                  <div className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isVi ? 'Đơn hàng đã hủy' : 'Order Cancelled'}
                      {order.cancelledAt
                        ? ` · ${formatOrderTimestamp(order.cancelledAt)}`
                        : ''}
                    </span>
                  </div>
                  {order.cancelReason && (
                    <p style={{ color: 'var(--text)' }}>
                      {isVi ? 'Lý do: ' : 'Reason: '}
                      <strong>{order.cancelReason}</strong>
                    </p>
                  )}
                </div>
              ) : order.status === 'returned' ? (
                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-1">
                  <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isVi ? 'Đã xử lý Đổi trả / Hoàn tiền' : 'Returned / Refunded'}
                      {order.returnedAt
                        ? ` · ${formatOrderTimestamp(order.returnedAt)}`
                        : ''}
                    </span>
                  </div>
                  {linkedReturn && (
                    <p style={{ color: 'var(--text)' }}>
                      {linkedReturn.requestCode} · {linkedReturn.reason}
                    </p>
                  )}
                </div>
              ) : (
                <ol className="pt-1">
                  {TIMELINE_STEPS.map((st, idx) => {
                    const Icon = st.Icon;
                    const isCurrent = idx === currentStepIdx;
                    const isDone = currentStepIdx >= idx;
                    const isLast = idx === TIMELINE_STEPS.length - 1;
                    const stepTime = resolveStepTime(order, st.id);
                    return (
                      <li key={st.id} className="relative flex items-stretch gap-3">
                        <div className="flex flex-col items-center shrink-0">
                          <div
                            className="w-6 h-6 rounded-full border flex items-center justify-center shrink-0"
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
                            <Icon className="w-3 h-3" />
                          </div>
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className="w-[2px] flex-1 min-h-[14px] my-0.5 rounded-full"
                              style={{
                                backgroundColor:
                                  currentStepIdx > idx
                                    ? 'var(--primary)'
                                    : 'var(--border)',
                              }}
                            />
                          )}
                        </div>
                        <div
                          className={`flex-1 min-w-0 flex items-center justify-between gap-2 pt-0.5 ${
                            isLast ? 'pb-0' : 'pb-3'
                          }`}
                        >
                          <span
                            className={isCurrent ? 'font-extrabold' : 'font-semibold'}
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
                          <span
                            className="text-[11px] tabular-nums shrink-0"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {stepTime || (isDone ? '—' : '')}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {/* 2. Thông tin nhận hàng & Thanh toán */}
            <div
              className="p-4 rounded-2xl border space-y-2.5"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <span
                className="font-extrabold uppercase tracking-wider text-[11px] block"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Thông tin nhận hàng & thanh toán' : 'Delivery & Payment'}
              </span>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold" style={{ color: 'var(--text)' }}>
                    <User
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--primary)' }}
                    />
                    <span>{order.customerName}</span>
                  </span>
                  {order.phone && (
                    <span
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full border"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <Phone className="w-3 h-3" />
                      <span className="tabular-nums">{order.phone}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-start gap-2">
                  <MapPin
                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                    style={{ color: 'var(--primary)' }}
                  />
                  <span className="leading-relaxed" style={{ color: 'var(--text)' }}>
                    {order.shippingAddress}
                  </span>
                </div>

                <div
                  className="flex items-center justify-between gap-2 pt-2 border-t"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <CreditCard
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--primary)' }}
                    />
                    <span>
                      {order.paymentMethod === 'Banking'
                        ? 'PayOS / VietQR'
                        : isVi
                          ? 'Thanh toán khi nhận hàng (COD)'
                          : 'Cash on Delivery (COD)'}
                    </span>
                  </span>

                  {isBankingPaid ? (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      {isVi ? 'Đã thanh toán' : 'Paid'}
                    </span>
                  ) : needsPayosPayment ? (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-500/14 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                      {isVi ? 'Chờ thanh toán' : 'Unpaid'}
                    </span>
                  ) : null}
                </div>

                {order.note && (
                  <div
                    className="flex items-start gap-2 pt-2 border-t"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <FileText
                      className="w-3.5 h-3.5 shrink-0 mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    />
                    <span style={{ color: 'var(--text-muted)' }}>
                      {isVi ? 'Ghi chú: ' : 'Note: '}
                      <strong style={{ color: 'var(--text)' }}>{order.note}</strong>
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Danh sách sản phẩm */}
            <div
              className="p-4 rounded-2xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <span
                className="font-extrabold uppercase tracking-wider text-[11px] block"
                style={{ color: 'var(--primary)' }}
              >
                {isVi
                  ? `Sản phẩm (${order.items.length})`
                  : `Items (${order.items.length})`}
              </span>

              <div className="divide-y divide-[var(--border)]">
                {itemTargets.map((target, idx) => {
                  const existingReview = reviewsByKey.get(target.reviewKey);
                  const productUrl = target.productSlug
                    ? `/cua-hang/${encodeURIComponent(target.productSlug)}`
                    : null;
                  return (
                    <div
                      key={`${order.id}-drawer-item-${idx}`}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className="w-12 h-12 rounded-xl border p-1 shrink-0 flex items-center justify-center overflow-hidden"
                          style={{
                            backgroundColor: 'var(--surface)',
                            borderColor: 'var(--border)',
                          }}
                        >
                          {target.productImage ? (
                            <img
                              src={target.productImage}
                              alt={target.item.productName}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Package
                              className="w-5 h-5"
                              style={{ color: 'var(--primary)' }}
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          {productUrl && onNavigateUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onNavigateUrl(productUrl);
                              }}
                              className="text-left font-bold leading-snug hover:underline cursor-pointer"
                              style={{ color: 'var(--text)' }}
                            >
                              {target.item.productName}
                            </button>
                          ) : (
                            <p className="font-bold leading-snug" style={{ color: 'var(--text)' }}>
                              {target.item.productName}
                            </p>
                          )}

                          <div
                            className="flex flex-wrap items-center gap-1.5 text-[11px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {target.item.selectedSpec && (
                              <span
                                className="px-2 py-0.5 rounded-full font-semibold border"
                                style={{
                                  backgroundColor: 'var(--surface)',
                                  borderColor: 'var(--border)',
                                }}
                              >
                                {target.item.selectedSpec}
                              </span>
                            )}
                            {target.item.prescriptionCode && (
                              <span className="px-2 py-0.5 rounded-full font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300">
                                {target.item.prescriptionCode}
                              </span>
                            )}
                            <span className="tabular-nums">
                              {formatVnd(target.item.price)} × {target.item.quantity}
                            </span>
                          </div>

                          {reviewEligible && existingReview && (
                            <div
                              aria-label={`${existingReview.stars}/5`}
                              className="inline-flex items-center gap-0.5"
                            >
                              {[1, 2, 3, 4, 5].map((starIdx) => (
                                <Star
                                  key={starIdx}
                                  className={`w-3 h-3 ${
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

                      <div className="text-right shrink-0 space-y-1.5">
                        <div
                          className="font-extrabold tabular-nums"
                          style={{ color: 'var(--primary)' }}
                        >
                          {formatVnd(target.item.price * target.item.quantity)}
                        </div>
                        {reviewEligible && !existingReview && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenReviewDialog(target);
                            }}
                            className="px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer text-amber-800 dark:text-amber-300"
                            style={{
                              backgroundColor: 'rgba(232, 163, 61, 0.14)',
                              borderColor: 'rgba(232, 163, 61, 0.45)',
                            }}
                          >
                            <Star className="w-3 h-3 fill-[#E8A33D] text-[#E8A33D]" />
                            <span>{isVi ? 'Đánh giá' : 'Review'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Chi tiết thanh toán */}
            <div
              className="p-4 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <span
                className="font-extrabold uppercase tracking-wider text-[11px] block mb-1"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Chi tiết thanh toán' : 'Payment Breakdown'}
              </span>

              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>
                  {isVi ? 'Tạm tính' : 'Subtotal'}
                </span>
                <span className="font-bold tabular-nums">
                  {formatVnd(computedSubtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>
                  {isVi ? 'Phí vận chuyển' : 'Shipping fee'}
                </span>
                <span className="font-bold tabular-nums">
                  {shippingFee === 0
                    ? isVi
                      ? 'Miễn phí (0đ)'
                      : 'Free (0đ)'
                    : formatVnd(shippingFee)}
                </span>
              </div>

              {(order.couponCode || discountAmt > 0) && (
                <div
                  className="flex items-center justify-between gap-2 font-semibold"
                  style={{ color: 'var(--primary)' }}
                >
                  <span className="inline-flex items-center gap-1">
                    <Tag className="w-3 h-3" />
                    <span>
                      {isVi ? 'Giảm giá Voucher' : 'Voucher discount'}
                      {order.couponCode ? ` (${order.couponCode})` : ''}
                    </span>
                  </span>
                  <span className="font-bold tabular-nums">
                    -{formatVnd(discountAmt)}
                  </span>
                </div>
              )}

              <div
                className="pt-2.5 mt-1 border-t flex items-center justify-between gap-2"
                style={{ borderColor: 'var(--border)' }}
              >
                <span className="font-extrabold text-sm">
                  {isVi ? 'Tổng thanh toán' : 'Total'}
                </span>
                <span
                  className="font-heading text-lg font-extrabold tabular-nums"
                  style={{ color: 'var(--primary)' }}
                >
                  {formatVnd(order.totalAmount)}
                </span>
              </div>
            </div>

            {linkedReturn && (
              <div
                className="p-4 rounded-2xl border space-y-1.5"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="font-extrabold" style={{ color: 'var(--primary)' }}>
                  {isVi ? 'Yêu cầu đổi trả liên kết' : 'Linked Return'}:{' '}
                  {linkedReturn.requestCode}
                </div>
                <p style={{ color: 'var(--text)' }}>
                  {linkedReturn.productName} · {linkedReturn.reason}
                </p>
                <p className="font-bold tabular-nums" style={{ color: 'var(--primary)' }}>
                  {isVi ? 'Số tiền hoàn dự kiến: ' : 'Refund amount: '}
                  {formatVnd(linkedReturn.refundAmount)}
                </p>
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Footer Actions */}
        <div
          className="px-5 py-3.5 border-t shrink-0 flex flex-wrap items-center justify-end gap-2"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {needsPayosPayment && onPayOrderViaPayos && (
            <button
              type="button"
              disabled={isPayingOrder}
              onClick={() => onPayOrderViaPayos(order)}
              className="btn-primary px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isPayingOrder ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5" />
              )}
              <span>
                {isVi ? 'Thanh toán PayOS' : 'Pay via PayOS'}
              </span>
            </button>
          )}

          {canCancelDirectly && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCancelModal(order);
              }}
              className="px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border border-rose-500/35 text-rose-700 dark:text-rose-300 bg-rose-500/8 hover:bg-rose-500/15 transition-colors cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{isVi ? 'Hủy đơn hàng' : 'Cancel order'}</span>
            </button>
          )}

          {returnElig.eligible && !linkedReturn && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReturnPage(order);
              }}
              className="btn-secondary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isVi ? 'Đổi trả / Hoàn hàng' : 'Return / Refund'}</span>
            </button>
          )}

          {(order.status === 'shipping' || order.status === 'delivered') && (
            <button
              type="button"
              onClick={() => onConfirmReceived(order)}
              className="btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PackageCheck className="w-3.5 h-3.5" />
              <span>{isVi ? 'Đã nhận hàng' : 'Confirm received'}</span>
            </button>
          )}

          {onReorderOrder &&
            (order.status === 'cancelled' ||
              order.status === 'delivered' ||
              order.status === 'received') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReorderOrder(order);
                }}
                className="btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {order.status === 'cancelled' ? (
                  <RefreshCw className="w-3.5 h-3.5" />
                ) : (
                  <ShoppingBag className="w-3.5 h-3.5" />
                )}
                <span>{isVi ? 'Mua lại' : 'Buy again'}</span>
              </button>
            )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer"
            style={{
              borderColor: 'var(--border)',
              backgroundColor: 'var(--surface)',
              color: 'var(--text)',
            }}
          >
            {isVi ? 'Đóng' : 'Close'}
          </button>
        </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
