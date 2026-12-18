import React from 'react';
import { Check } from 'lucide-react';
import { Language } from '@/types';
import { evaluatePasswordStrength } from '@/policies/petLogic';

interface PasswordStrengthMeterProps {
  lang: Language;
  password: string;
  confirmPassword: string;
  showChecklist?: boolean;
}

/** Shared password strength meter using evaluatePasswordStrength. */
export const PasswordStrengthMeter = ({
  lang,
  password,
  confirmPassword,
  showChecklist = true,
}: PasswordStrengthMeterProps) => {
  if (password.length === 0) return null;

  const strength = evaluatePasswordStrength(password);
  const isMinLengthMet = password.length >= 6;
  const isConfirmMatch = password.length > 0 && password === confirmPassword;

  const labelColorClass =
    strength.level === 'weak'
      ? 'text-red-500'
      : strength.level === 'medium'
      ? 'text-amber-500'
      : 'text-emerald-500';

  const activeBarClass =
    strength.level === 'weak'
      ? 'bg-red-500'
      : strength.level === 'medium'
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  return (
    <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[11px] animate-fadeIn">
      <div className="flex items-center gap-2">
        <div className="grid grid-cols-4 gap-1 h-1.5 w-16 sm:w-20 shrink-0">
          {[1, 2, 3, 4].map((step) => (
            <div
              key={step}
              className={`rounded-full transition-all duration-300 ${
                strength.score >= step
                  ? activeBarClass
                  : 'bg-stone-200 dark:bg-stone-700'
              }`}
            />
          ))}
        </div>

        <span className={`font-extrabold shrink-0 ${labelColorClass}`}>
          {lang === 'vi' ? strength.labelVi : strength.labelEn}
        </span>
      </div>

      {showChecklist && (
        <div className="flex items-center gap-2.5">
          <div
            className={`inline-flex items-center gap-0.5 font-medium ${
              isMinLengthMet
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Check className="w-3 h-3 shrink-0" />
            <span>{lang === 'vi' ? '≥6 ký tự' : '6+ chars'}</span>
          </div>
          <div
            className={`inline-flex items-center gap-0.5 font-medium ${
              isConfirmMatch
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Check className="w-3 h-3 shrink-0" />
            <span>{lang === 'vi' ? 'Khớp' : 'Match'}</span>
          </div>
        </div>
      )}
    </div>
  );
};
