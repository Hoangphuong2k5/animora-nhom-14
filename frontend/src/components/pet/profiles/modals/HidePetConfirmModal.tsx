import React, { useState } from 'react';
import { AlertTriangle, EyeOff, ShieldAlert, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import type { Language } from '@/types';
import type { PetProfileEntity } from '@/data/petProfilesData';
import type { PetHideGuardResult } from '@/policies/petHideGuard';

interface HidePetConfirmModalProps {
  open: boolean;
  lang: Language;
  activePet: PetProfileEntity;
  guard: PetHideGuardResult;
  onOpenChange: (open: boolean) => void;
  onConfirmHide: (petId: string, reason: string) => void;
}

export const HidePetConfirmModal = ({
  open,
  lang,
  activePet,
  guard,
  onOpenChange,
  onConfirmHide,
}: HidePetConfirmModalProps) => {
  const isVi = lang === 'vi';
  const [reason, setReason] = useState('');
  const [acknowledgedPenalty, setAcknowledgedPenalty] = useState(false);

  const needsAck = guard.canHide && guard.affectedUpcomingBookings.length > 0;
  const submitDisabled = !guard.canHide || (needsAck && !acknowledgedPenalty);

  const handleClose = () => {
    setReason('');
    setAcknowledgedPenalty(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? handleClose() : onOpenChange(true))}>
      <DialogContent
        showCloseButton={false}
        aria-label={isVi ? 'Xác nhận ẩn hồ sơ thú cưng' : 'Confirm hide pet profile'}
        className="animora-card sm:max-w-lg p-6 gap-4 max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label={isVi ? 'Đóng' : 'Close'}
          className="absolute top-5 right-5 p-2 rounded-full hover:bg-[var(--surface-2)] cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="w-5 h-5" />
        </button>

        <DialogTitle
          className="font-heading text-xl font-bold flex items-center gap-2 pr-8"
          style={{ color: 'var(--text)' }}
        >
          {guard.canHide ? (
            <EyeOff className="w-5 h-5 text-amber-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span>
            {guard.canHide
              ? isVi
                ? `Ẩn hồ sơ bé ${activePet.name}?`
                : `Hide ${activePet.name}'s profile?`
              : isVi
              ? `Không thể ẩn hồ sơ bé ${activePet.name}`
              : `Cannot hide ${activePet.name}'s profile`}
          </span>
        </DialogTitle>

        {!guard.canHide ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-sm space-y-2">
              <p className="font-bold">
                {isVi
                  ? 'Thú cưng đang có giao dịch/lịch hẹn đang diễn ra cần hoàn tất trước khi ẩn:'
                  : 'This pet has active visits or unpaid invoices that must be settled first:'}
              </p>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                {guard.hardBlockReasons.map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
              >
                {isVi ? 'Đã hiểu' : 'Got it'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? `Theo quy định y tế Animora, hồ sơ, bệnh án và đơn thuốc của bé ${activePet.name} sẽ được ẩn khỏi danh sách đặt lịch mới nhưng vẫn được lưu giữ an toàn để phục vụ đối chiếu y khoa.`
                : `${activePet.name}'s profile will be hidden from new bookings while preserving medical records and prescriptions safely.`}
            </p>

            {guard.affectedUpcomingBookings.length > 0 && (
              <div className="p-3.5 rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100 text-xs space-y-2">
                <div className="flex items-start gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {isVi
                      ? `Bé đang có ${guard.affectedUpcomingBookings.length} lịch hẹn sắp tới sẽ tự động bị hủy khi ẩn hồ sơ:`
                      : `${guard.affectedUpcomingBookings.length} upcoming appointment(s) will be automatically cancelled:`}
                  </span>
                </div>
                <ul className="space-y-1.5 pl-6 list-disc">
                  {guard.affectedUpcomingBookings.map(({ booking, assessment }) => (
                    <li key={booking.id}>
                      <strong>{booking.code || booking.id}</strong> ({booking.service} ·{' '}
                      {booking.date} {booking.startTime || booking.timeSlot}):{' '}
                      <span>{assessment.label}</span>
                    </li>
                  ))}
                </ul>
                {guard.hasPenaltyWarning && (
                  <p className="font-bold pt-1 border-t border-amber-300/60">
                    {guard.totalRetentionFee > 0
                      ? isVi
                        ? `Tổng phí giữ chỗ 30% khấu trừ: ${guard.totalRetentionFee.toLocaleString('vi-VN')}đ (Hoàn lại ${guard.totalRefundAmount.toLocaleString('vi-VN')}đ). `
                        : `Total 30% retention fee: ${guard.totalRetentionFee.toLocaleString('vi-VN')}đ. `
                      : ''}
                    {guard.totalViolationsToAdd > 0
                      ? isVi
                        ? `Ghi nhận +${guard.totalViolationsToAdd} vi phạm hủy < 3h (đạt 2 lần/90 ngày sẽ khóa Trả sau).`
                        : `+${guard.totalViolationsToAdd} late-cancel violation(s) recorded.`
                      : ''}
                  </p>
                )}

                <label className="flex items-start gap-2 pt-1.5 cursor-pointer select-none font-semibold">
                  <input
                    type="checkbox"
                    data-testid="acknowledge-hide-pet-penalty"
                    checked={acknowledgedPenalty}
                    onChange={(e) => setAcknowledgedPenalty(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    {isVi
                      ? 'Tôi đã đọc rõ chính sách hủy lịch hẹn liên quan và xác nhận ẩn hồ sơ bé.'
                      : 'I understand the cancellation impact and confirm hiding this pet profile.'}
                  </span>
                </label>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold block" style={{ color: 'var(--text)' }}>
                {isVi ? 'Lý do ẩn hồ sơ (không bắt buộc)' : 'Reason for hiding (optional)'}
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value.slice(0, 160))}
                placeholder={
                  isVi
                    ? 'VD: Đã chuyển nhà, bé đã có chủ mới...'
                    : 'e.g. Relocated, rehomed...'
                }
                className="form-input w-full text-sm"
              />
            </div>

            <div className="pt-1 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleClose}
                className="btn-secondary px-5 py-2.5 text-sm font-bold cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="confirm-delete-pet-btn"
                disabled={submitDisabled}
                onClick={() => {
                  onConfirmHide(
                    activePet.id,
                    reason.trim() || (isVi ? 'Khách hàng chủ động ẩn hồ sơ' : 'Hidden by owner')
                  );
                  handleClose();
                }}
                className="px-5 py-2.5 rounded-full bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-sm font-bold shadow-md cursor-pointer transition-colors"
              >
                {isVi ? 'Xác nhận ẩn hồ sơ' : 'Confirm hide profile'}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
