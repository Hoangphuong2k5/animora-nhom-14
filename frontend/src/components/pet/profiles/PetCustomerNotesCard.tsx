import React, { useState } from 'react';
import { CheckCircle2, Clock, Lock, Send } from 'lucide-react';
import type { CustomerPetNote, Language } from '@/types';

interface PetCustomerNotesCardProps {
  lang: Language;
  petName: string;
  medicalLocked: boolean;
  notes: CustomerPetNote[];
  onAppendNote: (content: string) => void;
}

/**
 * Nghiệp vụ v1.5 Module 1.2:
 * Khi 4 trường y tế đã khóa bởi Bác sĩ (`medicalLocked = true`),
 * KH chỉ có thể THÊM MỚI ghi chú bổ sung kèm thời gian (append-only, không sửa/xóa dòng cũ)
 * để Bác sĩ xem và xác nhận 1-click đưa vào hồ sơ chính thức.
 */
export const PetCustomerNotesCard = ({
  lang,
  petName,
  medicalLocked,
  notes,
  onAppendNote,
}: PetCustomerNotesCardProps) => {
  const isVi = lang === 'vi';
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAppendNote(trimmed);
    setDraft('');
  };

  return (
    <div
      data-testid="pet-customer-notes-card"
      className="p-4 rounded-2xl border space-y-3"
      style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h4
            className="text-[13px] font-extrabold uppercase tracking-wider flex items-center gap-1.5"
            style={{ color: 'var(--primary)' }}
          >
            {medicalLocked && <Lock className="w-3.5 h-3.5 shrink-0" />}
            <span>
              {isVi ? 'Ghi chú bổ sung gửi Bác sĩ' : 'Supplementary Notes for Vet'}
            </span>
          </h4>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            {medicalLocked
              ? isVi
                ? `Hồ sơ y tế của ${petName} đã được Bác sĩ khóa. Bạn có thể thêm ghi chú mới (dị ứng mới, hành vi lạ...) để Bác sĩ đối chiếu & cập nhật.`
                : `${petName}'s medical fields are locked by your Vet. Add new timestamped notes below for your Vet to review.`
              : isVi
              ? 'Ghi lại biểu hiện mới phát sinh để Bác sĩ nắm thông tin trước buổi khám.'
              : 'Log any new observations for your Vet before the next visit.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          data-testid="customer-note-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, 240))}
          placeholder={
            isVi
              ? 'VD: Bé mới bị dị ứng thức ăn vị cá ngừ...'
              : 'e.g. Pet recently showed sensitivity to tuna...'
          }
          className="form-input flex-1 text-[13px] py-2"
        />
        <button
          type="submit"
          data-testid="customer-note-submit-btn"
          disabled={!draft.trim()}
          className="btn-primary px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{isVi ? 'Gửi BS' : 'Send'}</span>
        </button>
      </form>

      {notes.length > 0 && (
        <ul className="space-y-2 max-h-44 overflow-y-auto pr-1">
          {notes.map((n) => (
            <li
              key={n.id}
              className="p-2.5 rounded-xl border text-[12.5px] space-y-1"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              <p className="font-medium leading-snug" style={{ color: 'var(--text)' }}>
                {n.content}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span
                  className="inline-flex items-center gap-1 tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Clock className="w-3 h-3" />
                  {n.createdAt}
                </span>
                {n.confirmedByExpert && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    {isVi
                      ? `BS đã xác nhận (${n.confirmedTarget === 'behaviors' ? 'Hành vi' : 'Dị ứng'})`
                      : `Vet confirmed`}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

