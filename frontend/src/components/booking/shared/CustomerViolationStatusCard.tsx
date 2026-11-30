import React from 'react';
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import type { Language } from '@/types';
import type { CustomerViolationAssessment } from '@/data/receptionist/types';

interface CustomerViolationStatusCardProps {
  lang: Language;
  assessment: CustomerViolationAssessment;
  compact?: boolean;
}

/**
 * Component dùng chung duy nhất (SSOT UI) cho `MyAccountPage`, `MyBookingsPage` và `Step3ReviewConfirm`.
 * Hiển thị bộ đếm vi phạm trong 90 ngày (X/2), trạng thái khóa Trả sau,
 * và tiến độ mở khóa (X/2 ca trả trước đã hoàn thành & thanh toán thực tế).
 */
export const CustomerViolationStatusCard = ({
  lang,
  assessment,
  compact = false,
}: CustomerViolationStatusCardProps) => {
  const isVi = lang === 'vi';
  const count = assessment.violationCount;
  const unlockDone = Math.min(2, assessment.prepaidCompletedSinceLock);
  const unlockPercent = Math.round((unlockDone / 2) * 100);

  if (compact && !assessment.isPostpaidLocked && count === 0) {
    return null;
  }

  return (
    <div
      data-testid="customer-violation-status-card"
      className={`rounded-2xl border ${compact ? 'p-3.5 space-y-2' : 'p-5 space-y-3.5'}`}
      style={{
        backgroundColor: assessment.isPostpaidLocked
          ? 'rgba(225, 29, 72, 0.06)'
          : count > 0
          ? 'rgba(217, 119, 6, 0.06)'
          : 'var(--surface)',
        borderColor: assessment.isPostpaidLocked
          ? 'rgba(225, 29, 72, 0.35)'
          : count > 0
          ? 'rgba(217, 119, 6, 0.35)'
          : 'var(--border)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-sm">
          {assessment.isPostpaidLocked ? (
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
          ) : count > 0 ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span style={{ color: 'var(--text)' }}>
            {assessment.isPostpaidLocked
              ? isVi
                ? 'Đang tạm khóa thanh toán Trả sau'
                : 'Postpaid booking temporarily locked'
              : isVi
              ? 'Uy tín đặt lịch & Trạng thái thanh toán (90 ngày)'
              : 'Booking Reliability & Payment Status (90 days)'}
          </span>
        </div>

        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${
            assessment.isPostpaidLocked
              ? 'bg-rose-600 text-white'
              : count > 0
              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {isVi ? `Vi phạm: ${count}/2` : `Violations: ${count}/2`}
        </span>
      </div>

      {assessment.isPostpaidLocked ? (
        <div className="space-y-2.5 text-xs">
          <p className="leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {assessment.lockReasonMessage ||
              (isVi
                ? 'Tài khoản đã đạt 2 lần vi phạm (hủy trả sau dưới 3 giờ hoặc không đến) trong 90 ngày nên tạm thời chỉ hỗ trợ Thanh toán trước Online.'
                : 'Your account reached 2 violations within 90 days. Only online prepayment is enabled until unlocked.')}
          </p>
          <div className="space-y-1">
            <div className="flex items-center justify-between font-bold">
              <span style={{ color: 'var(--text)' }}>
                {isVi ? 'Tiến độ mở khóa Trả sau' : 'Postpaid unlock progress'}
              </span>
              <span className="tabular-nums" style={{ color: 'var(--primary)' }}>
                {unlockDone}/2 {isVi ? 'ca trả trước đã hoàn thành' : 'paid prepaid visits'}
              </span>
            </div>
            <div className="w-full h-2 rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${unlockPercent}%`,
                  backgroundColor: 'var(--primary)',
                }}
              />
            </div>
          </div>
        </div>
      ) : count > 0 ? (
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {isVi
            ? `Bạn đang có ${count}/2 vi phạm trong 90 ngày gần nhất (${assessment.lateCancelCount} hủy trả sau < 3h, ${assessment.noShowCount} không đến). Nếu đạt 2 vi phạm, hệ thống sẽ tạm khóa tùy chọn Trả sau.`
            : `You have ${count}/2 violation(s) in the last 90 days. Reaching 2 violations temporarily locks postpaid booking.`}
        </p>
      ) : (
        <p
          className="text-xs leading-relaxed flex items-center gap-1.5"
          style={{ color: 'var(--text-muted)' }}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>
            {isVi
              ? 'Tài khoản đạt uy tín tốt (0/2 vi phạm trong 90 ngày). Hỗ trợ đầy đủ cả Thanh toán trước và Trả sau tại quầy.'
              : 'Good standing (0/2 violations in 90 days). Both prepaid and postpaid options are enabled.'}
          </span>
        </p>
      )}
    </div>
  );
};

