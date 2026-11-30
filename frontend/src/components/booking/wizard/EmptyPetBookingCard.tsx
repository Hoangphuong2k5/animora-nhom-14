import React from 'react';
import { PawPrint, Plus, Sparkles } from 'lucide-react';
import type { Language } from '@/types/animora.type';

interface EmptyPetBookingCardProps {
  lang: Language;
  onOpenAddPetModal: () => void;
}

/**
 * Thẻ hướng dẫn thân thiện tại Bước 1 Đặt lịch khi khách mới chưa có hồ sơ thú cưng nào.
 * Cho phép tạo hồ sơ đầy đủ ngay tại chỗ HOẶC tiếp tục điền nhanh ở Bước 2 để tự lưu hồ sơ.
 */
export const EmptyPetBookingCard = ({
  lang,
  onOpenAddPetModal,
}: EmptyPetBookingCardProps) => {
  const isVi = lang === 'vi';

  return (
    <div
      data-testid="empty-pet-booking-card"
      className="rounded-2xl border p-4 sm:p-5 space-y-3.5"
      style={{
        backgroundColor: 'var(--surface-2)',
        borderColor: 'color-mix(in srgb, var(--primary) 24%, var(--border))',
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--on-primary)',
          }}
        >
          <PawPrint className="w-5 h-5" />
        </div>
        <div className="space-y-1 min-w-0">
          <h3
            className="font-heading text-sm sm:text-[15px] font-extrabold leading-snug"
            style={{ color: 'var(--primary)' }}
          >
            {isVi
              ? 'Bạn chưa có hồ sơ thú cưng nào'
              : "You don't have a pet profile yet"}
          </h3>
          <p
            className="text-xs sm:text-[13px] leading-relaxed"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi
              ? 'Bạn có thể tạo hồ sơ chi tiết ngay bây giờ, hoặc tiếp tục chọn dịch vụ & khung giờ rồi điền nhanh tên, loài, cân nặng của bé ở Bước 2 — Animora sẽ tự động lưu thành Hồ sơ thú cưng sau khi bạn xác nhận đặt lịch.'
              : 'You can create a full pet profile right now, or pick your service & time slot and enter your pet’s basic details in Step 2 — Animora will automatically save a pet profile when you confirm.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
        <button
          type="button"
          data-testid="empty-pet-create-profile-btn"
          onClick={onOpenAddPetModal}
          className="btn-primary min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isVi ? 'Tạo hồ sơ bé ngay' : 'Create pet profile now'}</span>
        </button>

        <span
          data-testid="empty-pet-quick-step2-hint"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11.5px] font-semibold"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--coral)' }} />
          <span>
            {isVi
              ? 'Hoặc chọn dịch vụ bên dưới & điền nhanh ở Bước 2'
              : 'Or pick a service below & fill quickly in Step 2'}
          </span>
        </span>
      </div>
    </div>
  );
};

