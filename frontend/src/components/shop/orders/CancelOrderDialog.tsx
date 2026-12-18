import React, { useState } from 'react';
import { X, XCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Language } from '@/types';
import type { CustomerOrder } from '@/types/order.type';
import { formatVnd } from '@/policies/cartLogic';

const ORDER_CANCEL_REASONS = [
  { vi: 'Đổi ý, không còn nhu cầu mua nữa', en: 'Changed my mind' },
  { vi: 'Muốn đổi sản phẩm / quy cách khác', en: 'Want a different product or size' },
  { vi: 'Muốn áp dụng lại mã giảm giá khác', en: 'Want to apply another voucher' },
  { vi: 'Đặt nhầm thông tin nhận hàng / thanh toán', en: 'Wrong shipping or payment info' },
] as const;

interface CancelOrderDialogProps {
  order: CustomerOrder | null;
  lang: Language;
  onClose: () => void;
  onConfirmCancel: (order: CustomerOrder, reason: string) => void;
}

export const CancelOrderDialog = ({
  order,
  lang,
  onClose,
  onConfirmCancel,
}: CancelOrderDialogProps) => {
  const isVi = lang === 'vi';
  const defaultReason = isVi ? ORDER_CANCEL_REASONS[0].vi : ORDER_CANCEL_REASONS[0].en;
  const [selectedReason, setSelectedReason] = useState<string>(defaultReason);
  const [customReason, setCustomReason] = useState<string>('');

  const handleConfirm = () => {
    if (!order) return;
    const finalReason =
      selectedReason === '__other__'
        ? customReason.trim() ||
          (isVi ? 'Khách hàng chủ động hủy đơn' : 'Cancelled by customer')
        : selectedReason;
    onConfirmCancel(order, finalReason);
    setSelectedReason(defaultReason);
    setCustomReason('');
  };

  return (
    <Dialog
      open={Boolean(order)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        data-testid="cancel-order-dialog"
        className="sm:max-w-md rounded-[24px] border p-6 sm:p-7 gap-4"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
          color: 'var(--text)',
        }}
      >
        {order ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <DialogTitle
                  className="font-heading text-lg font-extrabold flex items-center gap-2"
                  style={{ color: 'var(--primary)' }}
                >
                  <XCircle className="w-5 h-5 shrink-0" style={{ color: 'var(--coral)' }} />
                  <span>
                    {isVi
                      ? `Hủy đơn hàng ${order.orderCode}?`
                      : `Cancel order ${order.orderCode}?`}
                  </span>
                </DialogTitle>
                <DialogDescription
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {isVi
                    ? 'Đơn chưa bàn giao vận chuyển nên hủy hoàn toàn miễn phí. Tồn kho và lượt dùng voucher (nếu có) sẽ được tự động hoàn lại.'
                    : 'Cancellation before shipping is completely free. Stock and voucher usage (if any) will be restored automatically.'}
                </DialogDescription>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={isVi ? 'Đóng' : 'Close'}
                className="min-h-[38px] min-w-[38px] rounded-full border flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                {isVi ? 'Chọn lý do hủy đơn:' : 'Select cancellation reason:'}
              </p>
              <div className="space-y-1.5">
                {[
                  ...ORDER_CANCEL_REASONS.map((r) => ({
                    value: isVi ? r.vi : r.en,
                    label: isVi ? r.vi : r.en,
                  })),
                  {
                    value: '__other__',
                    label: isVi ? 'Lý do khác...' : 'Other reason...',
                  },
                ].map((opt) => {
                  const active = selectedReason === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedReason(opt.value)}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: active ? 'var(--surface-2)' : 'var(--bg)',
                        borderColor: active ? 'var(--primary)' : 'var(--border)',
                        borderWidth: active ? 2 : 1,
                        color: active ? 'var(--primary)' : 'var(--text)',
                      }}
                    >
                      <span>{opt.label}</span>
                      <span
                        className="size-4 rounded-full border flex items-center justify-center shrink-0"
                        style={{
                          borderColor: active ? 'var(--primary)' : 'var(--border)',
                          backgroundColor: active ? 'var(--primary)' : 'transparent',
                        }}
                      >
                        {active && <span className="size-1.5 rounded-full bg-white" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedReason === '__other__' && (
                <input
                  type="text"
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder={isVi ? 'Nhập lý do hủy đơn...' : 'Enter cancellation reason...'}
                  className="form-input w-full text-xs mt-1"
                />
              )}
            </div>

            {order.paymentMethod === 'Banking' && (
              <div
                className="p-3 rounded-xl border text-[11.5px] font-medium"
                style={{
                  backgroundColor: 'var(--surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                {isVi
                  ? `Đơn thanh toán chuyển khoản (${formatVnd(order.totalAmount)}) sẽ được hoàn lại về tài khoản gốc trong 1–3 ngày làm việc.`
                  : `Bank transfer payment (${formatVnd(order.totalAmount)}) will be refunded within 1–3 business days.`}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary px-4 py-2 text-xs font-bold cursor-pointer"
              >
                {isVi ? 'Giữ lại đơn' : 'Keep order'}
              </button>
              <button
                type="button"
                data-testid="confirm-cancel-order-btn"
                onClick={handleConfirm}
                className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer shadow-sm"
                style={{
                  backgroundColor: 'var(--coral)',
                  color: '#FFFFFF',
                }}
              >
                {isVi ? 'Xác nhận hủy đơn' : 'Confirm cancel'}
              </button>
            </div>
          </>
        ) : (
          <DialogTitle className="sr-only">
            {isVi ? 'Hủy đơn hàng' : 'Cancel order'}
          </DialogTitle>
        )}
      </DialogContent>
    </Dialog>
  );
};

