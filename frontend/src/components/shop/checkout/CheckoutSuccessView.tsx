import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Package, QrCode, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { Language } from '@/types';
import { formatVnd } from '@/policies/cartLogic';
import { handleSpaLinkClick } from '@/utils/spaNavigation';
import { SubmittedOrderInfo } from '@/hooks/shop/useCheckoutForm';
import { createPayosPaymentLinkApi } from '@/services/animora/paymentApi';

interface CheckoutSuccessViewProps {
  lang: Language;
  order: SubmittedOrderInfo;
  buyerName?: string;
  onNavigateUrl: (path: string) => void;
}

export const CheckoutSuccessView = ({
  lang,
  order,
  buyerName,
  onNavigateUrl,
}: CheckoutSuccessViewProps) => {
  const thankYouName = buyerName?.trim() || order.recipientName;
  const isPayosPending = order.paymentMethod === 'bank';
  const [openingPayos, setOpeningPayos] = useState(false);

  const handleOpenPayos = async () => {
    if (order.checkoutUrl) {
      window.location.assign(order.checkoutUrl);
      return;
    }
    if (!order.shopOrderId || openingPayos) return;
    setOpeningPayos(true);
    try {
      const origin =
        typeof window !== 'undefined'
          ? window.location.origin
          : 'http://localhost:3000';
      const encodedCode = encodeURIComponent(order.orderCode || '');
      const payosRes = await createPayosPaymentLinkApi({
        shop_order_id: Number(order.shopOrderId),
        return_url: `${origin}/payment-result?provider=payos&type=shop&orderId=${order.shopOrderId}&shopCode=${encodedCode}`,
        cancel_url: `${origin}/payment-result?provider=payos&type=shop&cancel=true&orderId=${order.shopOrderId}&shopCode=${encodedCode}`,
      });
      const url = payosRes?.checkoutUrl || payosRes?.checkout_url;
      if (url) {
        window.location.assign(url);
        return;
      }
      toast.error(
        lang === 'vi'
          ? 'Chưa nhận được liên kết PayOS. Vui lòng thử lại.'
          : 'Could not retrieve PayOS checkout link. Please try again.'
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể kết nối cổng thanh toán PayOS lúc này.'
            : 'Unable to connect to PayOS right now.'
      );
    } finally {
      setOpeningPayos(false);
    }
  };

  return (
    <div
      data-testid="checkout-success"
      className="pt-[calc(var(--nav-h)+32px)] pb-20 min-h-screen relative z-10"
    >
      <div className="shared-container max-w-2xl mx-auto">
        <div
          className="rounded-[24px] border p-8 sm:p-12 text-center space-y-6"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div
            className="w-20 h-20 rounded-full mx-auto flex items-center justify-center"
            style={{
              backgroundColor: 'var(--surface-2)',
              color: 'var(--primary)',
            }}
          >
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <span
              className="text-xs font-extrabold uppercase tracking-widest"
              style={{ color: 'var(--primary)' }}
            >
              {isPayosPending
                ? lang === 'vi'
                  ? 'CHỜ THANH TOÁN PAYOS'
                  : 'AWAITING PAYOS PAYMENT'
                : lang === 'vi'
                  ? 'ĐẶT HÀNG THÀNH CÔNG'
                  : 'ORDER CONFIRMED'}
            </span>
            <h1
              className="font-heading text-2xl sm:text-4xl font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {lang === 'vi'
                ? `Cảm ơn ${thankYouName}!`
                : `Thank you, ${thankYouName}!`}
            </h1>
            <p
              className="text-sm sm:text-base font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              {isPayosPending
                ? lang === 'vi'
                  ? `Đơn hàng ${order.orderCode} đã được tạo. Vui lòng hoàn tất thanh toán trên trang PayOS để Animora tiến hành đóng gói.`
                  : `Order ${order.orderCode} has been created. Please complete payment on PayOS so Animora can pack your order.`
                : lang === 'vi'
                  ? `Mã đơn hàng ${order.orderCode} đang được đội ngũ Animora chuẩn bị đóng gói.`
                  : `Order ${order.orderCode} is being prepared by the Animora team.`}
            </p>
          </div>

          <div
            className="p-5 rounded-2xl border text-left space-y-2.5 text-sm"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex justify-between gap-2">
              <span style={{ color: 'var(--text-muted)' }}>
                {lang === 'vi' ? 'Mã đơn hàng:' : 'Order code:'}
              </span>
              <span className="font-extrabold" style={{ color: 'var(--primary)' }}>
                {order.orderCode}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'var(--text-muted)' }}>
                {lang === 'vi' ? 'Người nhận:' : 'Recipient:'}
              </span>
              <span className="font-bold" style={{ color: 'var(--text)' }}>
                {order.recipientName} · {order.phone}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span style={{ color: 'var(--text-muted)' }}>
                {lang === 'vi' ? 'Địa chỉ:' : 'Address:'}
              </span>
              <span
                className="font-bold text-right"
                style={{ color: 'var(--text)' }}
              >
                {order.address}
              </span>
            </div>
            {order.note && (
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>
                  {lang === 'vi' ? 'Ghi chú:' : 'Order note:'}
                </span>
                <span
                  className="font-bold text-right"
                  style={{ color: 'var(--text)' }}
                >
                  {order.note}
                </span>
              </div>
            )}
            <div
              className="pt-2.5 border-t flex justify-between items-baseline"
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="font-bold" style={{ color: 'var(--text)' }}>
                {lang === 'vi' ? 'Tổng thanh toán:' : 'Total amount:'}
              </span>
              <span
                className="font-heading text-xl font-extrabold"
                style={{ color: 'var(--primary)' }}
              >
                {formatVnd(order.total)}
              </span>
            </div>
          </div>

          {isPayosPending && (order.checkoutUrl || order.shopOrderId) && (
            <div
              className="p-4 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-3 text-left"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--primary)',
              }}
            >
              <div className="flex items-center gap-3">
                <QrCode className="w-7 h-7 shrink-0 text-[#FF7F6B]" />
                <div className="text-xs sm:text-sm">
                  <p className="font-extrabold" style={{ color: 'var(--text)' }}>
                    {lang === 'vi'
                      ? 'Thanh toán trực tuyến qua cổng PayOS'
                      : 'Pay Online via PayOS Gateway'}
                  </p>
                  <p style={{ color: 'var(--text-muted)' }}>
                    {lang === 'vi'
                      ? 'Nếu trình duyệt chưa tự mở trang PayOS, hãy bấm nút bên cạnh để thanh toán ngay.'
                      : 'If the PayOS page did not open automatically, click the button to pay now.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={openingPayos}
                onClick={handleOpenPayos}
                className="btn-primary min-h-[42px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
              >
                {openingPayos ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="w-3.5 h-3.5" />
                )}
                <span>
                  {openingPayos
                    ? lang === 'vi'
                      ? 'Đang mở PayOS...'
                      : 'Opening PayOS...'
                    : lang === 'vi'
                      ? 'Thanh toán qua PayOS'
                      : 'Pay via PayOS'}
                </span>
              </button>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <a
              href="/don-hang"
              data-testid="checkout-view-orders-btn"
              onClick={(e) => handleSpaLinkClick(e, '/don-hang', onNavigateUrl)}
              className="btn-secondary min-h-[48px] px-6 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
            >
              <Package className="w-4 h-4" />
              <span>
                {lang === 'vi' ? 'Xem đơn hàng của tôi' : 'View my orders'}
              </span>
            </a>
            <button
              type="button"
              onClick={() => onNavigateUrl('/cua-hang')}
              className="btn-primary min-h-[48px] px-7 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {lang === 'vi' ? 'Tiếp tục mua sắm' : 'Continue shopping'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

