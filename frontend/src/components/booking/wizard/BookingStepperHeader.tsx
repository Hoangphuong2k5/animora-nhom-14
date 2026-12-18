import React from 'react';
import { CalendarDays, Check, ShieldCheck, UserRound } from 'lucide-react';
import { Language } from '@/types';

interface BookingStepperHeaderProps {
  lang: Language;
  currentStep: 1 | 2 | 3;
  onGoToStep: (step: 1 | 2 | 3) => void;
}

export const BookingStepperHeader = ({
  lang,
  currentStep,
  onGoToStep,
}: BookingStepperHeaderProps) => {
  const isVi = lang === 'vi';
  const steps = [
    {
      step: 1 as const,
      titleVi: 'Lịch hẹn & Dịch vụ',
      shortVi: 'Dịch vụ',
      titleEn: 'Service & Time',
      shortEn: 'Service',
      subVi: 'Bé · Gói · Giờ',
      subEn: 'Pet · Service · Slot',
      Icon: CalendarDays,
    },
    {
      step: 2 as const,
      titleVi: 'Thông tin liên hệ',
      shortVi: 'Liên hệ',
      titleEn: 'Your Details',
      shortEn: 'Details',
      subVi: 'Chủ nuôi · Ghi chú',
      subEn: 'Owner · Notes',
      Icon: UserRound,
    },
    {
      step: 3 as const,
      titleVi: 'Xác nhận & Thanh toán',
      shortVi: 'Xác nhận',
      titleEn: 'Review & Pay',
      shortEn: 'Review',
      subVi: 'Kiểm tra · Hoàn tất',
      subEn: 'Review · Submit',
      Icon: ShieldCheck,
    },
  ];

  return (
    <div className="mb-6">
      <ol
        aria-label={isVi ? 'Các bước đặt lịch' : 'Booking steps'}
        className="grid grid-cols-3 gap-2 sm:gap-3"
      >
        {steps.map(({ step, titleVi, shortVi, titleEn, shortEn, subVi, subEn, Icon }) => {
          const isCurrent = currentStep === step;
          const isFinished = currentStep > step;
          const canClick = step < currentStep;

          return (
            <li key={step}>
              <button
                type="button"
                disabled={!canClick && !isCurrent}
                aria-current={isCurrent ? 'step' : undefined}
                data-testid={`stepper-circle-${step}`}
                onClick={() => {
                  if (canClick) onGoToStep(step);
                }}
                className={`w-full rounded-2xl border px-2.5 sm:px-3.5 py-2.5 flex items-center gap-2.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-[#FF7F6B] focus-visible:outline-offset-2 ${
                  canClick ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                }`}
                style={{
                  backgroundColor: isCurrent
                    ? 'var(--surface-2)'
                    : isFinished
                    ? 'color-mix(in srgb, var(--primary) 6%, var(--bg))'
                    : 'var(--bg)',
                  borderColor: isCurrent
                    ? 'var(--primary)'
                    : isFinished
                    ? 'color-mix(in srgb, var(--primary) 35%, var(--border))'
                    : 'var(--border)',
                  borderWidth: isCurrent ? 2 : 1,
                }}
              >
                <span
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                  style={{
                    backgroundColor:
                      isCurrent || isFinished ? 'var(--primary)' : 'var(--surface-2)',
                    color:
                      isCurrent || isFinished
                        ? 'var(--on-primary)'
                        : 'var(--text-muted)',
                  }}
                >
                  {isFinished ? (
                    <Check className="w-4 h-4 stroke-[2.75]" />
                  ) : (
                    <Icon className="w-4 h-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className="block text-[11px] sm:text-xs font-extrabold leading-tight truncate"
                    style={{
                      color:
                        isCurrent || isFinished
                          ? 'var(--primary)'
                          : 'var(--text-muted)',
                    }}
                  >
                    <span className="sm:hidden">
                      {step}. {isVi ? shortVi : shortEn}
                    </span>
                    <span className="hidden sm:inline">
                      {step}. {isVi ? titleVi : titleEn}
                    </span>
                  </span>
                  <span
                    className="hidden sm:block text-[10.5px] font-medium truncate mt-0.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {isVi ? subVi : subEn}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
