import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  MessageSquareText,
  Search,
  Sparkles,
  Star,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import type { Booking, Language } from '@/types';
import type { ServiceEntity } from '@/data/servicesData';
import type { DoctorDirectoryItem } from '@/data/doctorsDirectory';
import {
  fetchPublicDoctors,
  type LiveDoctorDirectoryItem,
} from '@/services/animora/doctorApi';
import { StaffRoleBadge } from '../shared/ReviewUiPrimitives';
import { StaffReviewsModal } from '../shared/StaffReviewsModal';

interface PreferredStaffSelectorProps {
  lang: Language;
  selectedService: ServiceEntity;
  bookings: Booking[];
  liveDoctors?: LiveDoctorDirectoryItem[];
  doctorId: string;
  isPreferredStaff: boolean;
  onSelectAutoAssign: () => void;
  onSelectPreferredDoctor: (doctorId: string, doctorName: string) => void;
}

/**
 * Nghiệp vụ v1.5 Module 2.4 — Chọn nhân sự đích danh (+10% phụ phí) vs Tự phân công (0đ).
 * Mặc định thu gọn danh sách nhân sự khi dùng "Tự phân công", chỉ mở khi khách chọn đích danh.
 */
export const PreferredStaffSelector = ({
  lang,
  selectedService,
  bookings,
  liveDoctors,
  doctorId,
  isPreferredStaff,
  onSelectAutoAssign,
  onSelectPreferredDoctor,
}: PreferredStaffSelectorProps) => {
  const isVi = lang === 'vi';
  const [expandedPicker, setExpandedPicker] = useState(isPreferredStaff);
  const [doctorQuery, setDoctorQuery] = useState('');
  const [minDoctorRating, setMinDoctorRating] = useState<number>(0);
  const [viewingStaff, setViewingStaff] = useState<DoctorDirectoryItem | null>(null);
  const [fetchedDoctors, setFetchedDoctors] = useState<LiveDoctorDirectoryItem[]>([]);
  const [hasLoadedDoctors, setHasLoadedDoctors] = useState(false);

  useEffect(() => {
    if (Array.isArray(liveDoctors)) return;
    let cancelled = false;
    fetchPublicDoctors()
      .then((rows) => {
        if (!cancelled) setFetchedDoctors(rows);
      })
      .catch(() => {
        if (!cancelled) setFetchedDoctors([]);
      })
      .finally(() => {
        if (!cancelled) setHasLoadedDoctors(true);
      });
    return () => {
      cancelled = true;
    };
  }, [liveDoctors]);

  const isLoadingDoctors = !Array.isArray(liveDoctors) && !hasLoadedDoctors;

  const isPickerOpen = expandedPicker || isPreferredStaff;

  const matchingDoctors = useMemo(() => {
    const source = Array.isArray(liveDoctors) ? liveDoctors : fetchedDoctors;
    const isSpaCategory = selectedService.category === 'spa';
    const q = doctorQuery.trim().toLowerCase();
    return source
      .filter((d) =>
        isSpaCategory ? d.staffRole === 'care_staff' : d.staffRole === 'vet'
      )
      .filter((d) => {
        if (d.rating < minDoctorRating) return false;
        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          d.specialtyVi.toLowerCase().includes(q) ||
          d.specialtyEn.toLowerCase().includes(q) ||
          d.roleTitleVi.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  }, [liveDoctors, fetchedDoctors, selectedService.category, doctorQuery, minDoctorRating]);

  return (
    <div className="space-y-3" data-testid="doctor-finder-section">
      {/* 2 lựa chọn chế độ phân công gọn gàng */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          data-testid="doctor-option-auto"
          onClick={() => {
            setExpandedPicker(false);
            onSelectAutoAssign();
          }}
          className="text-left rounded-2xl p-3.5 flex items-start justify-between gap-2.5 transition-all cursor-pointer"
          style={{
            backgroundColor: !isPickerOpen ? 'var(--surface-2)' : 'var(--bg)',
            border: !isPickerOpen
              ? '2px solid var(--primary)'
              : '1px solid var(--border)',
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: !isPickerOpen ? 'var(--primary)' : 'var(--surface-2)',
                color: !isPickerOpen ? 'var(--on-primary)' : 'var(--primary)',
              }}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-xs sm:text-sm leading-snug" style={{ color: 'var(--text)' }}>
                {isVi ? 'Hệ thống tự phân công' : 'Auto-assign specialist'}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {isVi ? 'Ưu tiên nhân sự trống lịch phù hợp nhất' : 'Best available specialist'}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
            0đ
          </span>
        </button>

        <button
          type="button"
          data-testid="doctor-option-preferred-toggle"
          onClick={() => setExpandedPicker(true)}
          className="text-left rounded-2xl p-3.5 flex items-start justify-between gap-2.5 transition-all cursor-pointer"
          style={{
            backgroundColor: isPickerOpen ? 'var(--surface-2)' : 'var(--bg)',
            border: isPickerOpen
              ? '2px solid var(--primary)'
              : '1px solid var(--border)',
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: isPickerOpen ? 'var(--primary)' : 'var(--surface-2)',
                color: isPickerOpen ? 'var(--on-primary)' : 'var(--primary)',
              }}
            >
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-xs sm:text-sm leading-snug" style={{ color: 'var(--text)' }}>
                {isVi ? 'Chọn đích danh chuyên viên' : 'Pick specific specialist'}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {isVi ? 'Chỉ định đúng Bác sĩ / NV quen thuộc' : 'Choose your favorite staff'}
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
            +10%
          </span>
        </button>
      </div>

      {/* Chỉ mở danh sách tìm & chọn Bác sĩ khi khách chọn chế độ Đích danh */}
      {isPickerOpen && (
        <div
          className="p-3.5 rounded-2xl border space-y-3"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex-1 min-w-[180px] flex items-center gap-2 h-[40px] px-3 rounded-[14px] border transition-shadow focus-within:ring-2 focus-within:ring-[var(--coral)]"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              <Search
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                data-testid="doctor-search-input"
                value={doctorQuery}
                onChange={(e) => setDoctorQuery(e.target.value)}
                placeholder={
                  isVi
                    ? 'Tìm tên Bác sĩ / Chuyên viên...'
                    : 'Search specialist name...'
                }
                className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
                style={{ color: 'var(--text)' }}
              />
            </div>

            <div className="flex items-center gap-1">
              {([
                { val: 0, labelVi: 'Tất cả', labelEn: 'All' },
                { val: 4.8, labelVi: '4.8★+', labelEn: '4.8★+' },
                { val: 4.9, labelVi: '4.9★+', labelEn: '4.9★+' },
              ] as const).map((chip) => {
                const active = minDoctorRating === chip.val;
                return (
                  <button
                    key={chip.val}
                    type="button"
                    onClick={() => setMinDoctorRating(chip.val)}
                    className="px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                      color: active ? 'var(--on-primary)' : 'var(--text)',
                      borderColor: active ? 'var(--primary)' : 'var(--border)',
                    }}
                  >
                    {isVi ? chip.labelVi : chip.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {isLoadingDoctors ? (
            <p className="text-xs text-center py-3" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Đang tải danh sách chuyên viên trực tiếp từ hệ thống...'
                : 'Loading live specialists...'}
            </p>
          ) : matchingDoctors.length === 0 ? (
            <p className="text-xs text-center py-3" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Không tìm thấy chuyên viên phù hợp với bộ lọc.'
                : 'No matching specialists found.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {matchingDoctors.map((doc) => {
                const resolvedUserId = String(doc.userId || doc.id);
                const isDocSelected =
                  isPreferredStaff &&
                  (doctorId === resolvedUserId || doctorId === doc.id);
                const handleToggleSelect = () => {
                  if (isDocSelected) {
                    setExpandedPicker(false);
                    onSelectAutoAssign();
                  } else {
                    onSelectPreferredDoctor(resolvedUserId, doc.name);
                  }
                };
                return (
                  <div
                    key={doc.id}
                    className="rounded-xl p-3 flex flex-col gap-2 transition-all relative"
                    style={{
                      backgroundColor: isDocSelected
                        ? 'var(--surface-2)'
                        : 'var(--surface)',
                      border: isDocSelected
                        ? '2px solid var(--primary)'
                        : '1px solid var(--border)',
                    }}
                  >
                    <button
                      type="button"
                      data-testid={`doctor-option-${doc.id}`}
                      onClick={handleToggleSelect}
                      className="text-left flex items-center gap-2.5 cursor-pointer w-full"
                    >
                      <img
                        src={doc.avatar}
                        alt={doc.name}
                        className="w-10 h-10 rounded-full object-cover shrink-0 border"
                        style={{ borderColor: 'var(--border)' }}
                      />
                      <div className="min-w-0 flex-1 pr-5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className="font-bold text-xs sm:text-[13px] truncate"
                            style={{ color: 'var(--text)' }}
                          >
                            {doc.name}
                          </span>
                          <StaffRoleBadge role={doc.staffRole} lang={lang} compact />
                        </div>
                        <div
                          className="text-[11px] truncate mt-0.5"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {isVi ? doc.roleTitleVi : doc.roleTitleEn}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] font-bold">
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>{doc.rating.toFixed(1)}</span>
                          </span>
                          <span
                            className="text-[10.5px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            ({doc.reviewCount} {isVi ? 'đánh giá' : 'reviews'})
                          </span>
                        </div>
                      </div>
                    </button>

                    <div
                      className="pt-2 border-t flex items-center justify-between gap-2"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <button
                        type="button"
                        data-testid={`preferred-staff-reviews-btn-${doc.id}`}
                        onClick={() => setViewingStaff(doc)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold hover:underline cursor-pointer"
                        style={{ color: 'var(--primary)' }}
                      >
                        <MessageSquareText className="w-3 h-3" />
                        <span>{isVi ? 'Xem đánh giá' : 'View reviews'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleSelect}
                        className="text-[11px] font-extrabold cursor-pointer"
                        style={{ color: isDocSelected ? 'var(--primary)' : 'var(--coral)' }}
                      >
                        {isDocSelected
                          ? isVi
                            ? 'Đang chọn'
                            : 'Selected'
                          : isVi
                          ? 'Chọn (+10%)'
                          : 'Pick (+10%)'}
                      </button>
                    </div>

                    {isDocSelected && (
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center absolute top-2.5 right-2.5 pointer-events-none"
                        style={{
                          backgroundColor: 'var(--primary)',
                          color: 'var(--on-primary)',
                        }}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!isPreferredStaff && (
            <p className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
              <Stethoscope className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--primary)' }} />
              <span>
                {isVi
                  ? 'Chạm vào 1 chuyên viên bên trên để áp dụng chọn đích danh (+10% phụ phí).'
                  : 'Tap a specialist above to apply preferred assignment (+10% surcharge).'}
              </span>
            </p>
          )}
        </div>
      )}

      <StaffReviewsModal
        staff={viewingStaff}
        bookings={bookings}
        lang={lang}
        onClose={() => setViewingStaff(null)}
        primaryActionLabel={
          isVi ? 'Chọn chuyên viên này (+10%)' : 'Select this specialist (+10%)'
        }
        onPrimaryAction={(doc) => {
          const liveDoc = doc as LiveDoctorDirectoryItem;
          onSelectPreferredDoctor(String(liveDoc.userId || doc.id), doc.name);
        }}
      />
    </div>
  );
};
