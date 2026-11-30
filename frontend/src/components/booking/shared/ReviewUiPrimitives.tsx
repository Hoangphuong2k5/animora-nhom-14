import React, { useState } from 'react';
import { Sparkles, Star, Stethoscope } from 'lucide-react';
import type { Language, ReviewStaffRole } from '@/types';

export const STAR_RATING_LABELS: Record<
  1 | 2 | 3 | 4 | 5,
  { vi: string; en: string }
> = {
  1: { vi: 'Rất tệ', en: 'Very poor' },
  2: { vi: 'Chưa hài lòng', en: 'Unsatisfied' },
  3: { vi: 'Bình thường', en: 'Average' },
  4: { vi: 'Hài lòng', en: 'Satisfied' },
  5: { vi: 'Tuyệt vời!', en: 'Excellent!' },
};

export const STAFF_QUICK_TAGS: Record<
  ReviewStaffRole,
  ReadonlyArray<{ id: string; vi: string; en: string }>
> = {
  vet: [
    { id: 'thorough', vi: 'Khám kỹ lưỡng', en: 'Thorough exam' },
    { id: 'clear_advice', vi: 'Tư vấn rõ ràng', en: 'Clear advice' },
    { id: 'gentle_pet', vi: 'Nhẹ nhàng với bé', en: 'Gentle with pet' },
    { id: 'accurate', vi: 'Chẩn đoán chính xác', en: 'Accurate diagnosis' },
    { id: 'dedicated', vi: 'Tận tâm', en: 'Dedicated care' },
  ],
  care_staff: [
    { id: 'fresh_clean', vi: 'Tắm sạch & thơm', en: 'Clean & fresh' },
    { id: 'neat_trim', vi: 'Cắt tỉa thẩm mỹ', en: 'Stylish grooming' },
    { id: 'patient', vi: 'Kiên nhẫn với bé', en: 'Patient with pet' },
    { id: 'gentle_hands', vi: 'Thao tác nhẹ nhàng', en: 'Gentle handling' },
    { id: 'attentive', vi: 'Chu đáo', en: 'Attentive' },
  ],
};

export const SERVICE_QUICK_TAGS: ReadonlyArray<{
  id: string;
  vi: string;
  en: string;
}> = [
  { id: 'pro_process', vi: 'Quy trình chuyên nghiệp', en: 'Professional process' },
  { id: 'clean_space', vi: 'Không gian sạch sẽ', en: 'Clean facility' },
  { id: 'on_time', vi: 'Đúng giờ hẹn', en: 'Right on time' },
  { id: 'transparent_price', vi: 'Chi phí minh bạch', en: 'Transparent pricing' },
  { id: 'pet_relaxed', vi: 'Bé rất thoải mái', en: 'Pet felt relaxed' },
];

export function getStaffRoleLabel(
  role: ReviewStaffRole,
  lang: Language
): string {
  if (role === 'care_staff') {
    return lang === 'vi' ? 'Nhân viên chăm sóc' : 'Care Staff';
  }
  return lang === 'vi' ? 'Bác sĩ thú y' : 'Veterinarian';
}

export function StaffRoleBadge({
  role,
  lang,
  compact = false,
}: {
  role: ReviewStaffRole;
  lang: Language;
  compact?: boolean;
}) {
  const isCare = role === 'care_staff';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-extrabold border shrink-0 ${
        compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-0.5 text-[11px]'
      }`}
      style={{
        backgroundColor: isCare
          ? 'rgba(255, 127, 107, 0.14)'
          : 'rgba(107, 31, 46, 0.10)',
        borderColor: isCare
          ? 'rgba(255, 127, 107, 0.35)'
          : 'rgba(107, 31, 46, 0.25)',
        color: isCare ? '#C2410C' : 'var(--primary)',
      }}
    >
      {isCare ? (
        <Sparkles className="w-3 h-3 shrink-0" />
      ) : (
        <Stethoscope className="w-3 h-3 shrink-0" />
      )}
      <span>{getStaffRoleLabel(role, lang)}</span>
    </span>
  );
}

export function StarRatingDisplay({
  value,
  size = 'sm',
}: {
  value: number;
  size?: 'xs' | 'sm' | 'md';
}) {
  const sizeClass =
    size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-4.5 h-4.5' : 'w-3.5 h-3.5';
  const rounded = Math.round(value);
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${value} / 5`}
    >
      {([1, 2, 3, 4, 5] as const).map((star) => (
        <Star
          key={star}
          className={sizeClass}
          style={{
            fill: star <= rounded ? '#E8A33D' : 'transparent',
            color: '#E8A33D',
          }}
        />
      ))}
    </span>
  );
}

export function StarRatingInput({
  value,
  onChange,
  lang,
  testIdPrefix,
  showLabel = true,
  size = 'md',
}: {
  value: 1 | 2 | 3 | 4 | 5;
  onChange: (v: 1 | 2 | 3 | 4 | 5) => void;
  lang: Language;
  testIdPrefix: string;
  showLabel?: boolean;
  size?: 'sm' | 'md';
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const displayValue = (hovered ?? value) as 1 | 2 | 3 | 4 | 5;
  const starSize = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        className="flex items-center gap-1"
        onMouseLeave={() => setHovered(null)}
      >
        {([1, 2, 3, 4, 5] as const).map((star) => (
          <button
            key={star}
            type="button"
            data-testid={`${testIdPrefix}-${star}`}
            onMouseEnter={() => setHovered(star)}
            onClick={() => onChange(star)}
            className="p-0.5 cursor-pointer transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded"
            aria-label={`${star} ${lang === 'vi' ? 'sao' : 'stars'}`}
          >
            <Star
              className={starSize}
              style={{
                fill: star <= displayValue ? '#E8A33D' : 'transparent',
                color: '#E8A33D',
              }}
            />
          </button>
        ))}
      </div>
      {showLabel && (
        <span
          className="text-xs font-extrabold"
          style={{ color: 'var(--primary)' }}
        >
          {STAR_RATING_LABELS[displayValue][lang]}
        </span>
      )}
    </div>
  );
}

