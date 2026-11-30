'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  MessageSquareText,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Stethoscope,
  X,
} from 'lucide-react';
import type { Booking, Language, ReviewStaffRole } from '@/types';
import type { ServiceCategoryId } from '@/data/servicesData';
import {
  DoctorDirectoryItem,
  getDoctorsWithLiveRatings,
} from '@/data/doctorsDirectory';
import { StaffReviewsModal } from '../shared/StaffReviewsModal';

interface ServiceSpecialistStripProps {
  lang: Language;
  bookings: Booking[];
  variant: 'directory' | 'service-team';
  categoryFilter?: ServiceCategoryId;
  onBookService: (serviceSlug?: string) => void;
  bookServiceSlugOverride?: string;
}

function extractSpecialtyTags(raw: string): string[] {
  const cleaned = (raw || '')
    .replace(/^Thực hiện toàn bộ dịch vụ chăm sóc:\s*/i, '')
    .replace(/^Full pet care services:\s*/i, '')
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(/[,&·]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((tag) => tag.charAt(0).toUpperCase() + tag.slice(1));
}

/**
 * Khu vực Đội ngũ Chuyên môn Animora theo bố cục Editorial Clinic Showcase:
 * - Phân nhóm cân đối (3 Bác sĩ thú y = lưới 3 cột; 2 Nhân viên chăm sóc = lưới 2 cột — 0 ô trống).
 * - Thanh điều khiển hợp nhất 1 dòng gọn gàng (Segmented Role Tabs + Tìm kiếm + Lọc sao).
 * - Dùng chung cho `/dich-vu` (`directory`) và `/dich-vu/[slug]` (`service-team`).
 */
export const ServiceSpecialistStrip = ({
  lang,
  bookings,
  variant,
  categoryFilter = 'all',
  onBookService,
  bookServiceSlugOverride,
}: ServiceSpecialistStripProps) => {
  const isVi = lang === 'vi';
  const [doctorQuery, setDoctorQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | ReviewStaffRole>('all');
  const [minRating, setMinRating] = useState<0 | 4.8 | 4.9>(0);
  const [viewingStaff, setViewingStaff] = useState<DoctorDirectoryItem | null>(
    null
  );

  const isDirectory = variant === 'directory';
  const isSpaTeam = !isDirectory && categoryFilter === 'spa';

  const baseSpecialists = useMemo(
    () =>
      getDoctorsWithLiveRatings(
        bookings,
        categoryFilter === 'all' ? undefined : categoryFilter
      ),
    [bookings, categoryFilter]
  );

  const roleCounts = useMemo(() => {
    const vet = baseSpecialists.filter((d) => d.staffRole === 'vet').length;
    const care = baseSpecialists.filter(
      (d) => d.staffRole === 'care_staff'
    ).length;
    return { all: baseSpecialists.length, vet, care };
  }, [baseSpecialists]);

  const specialists = useMemo(() => {
    if (!isDirectory) return baseSpecialists;
    const q = doctorQuery.toLowerCase().trim();
    return baseSpecialists.filter((d) => {
      if (roleFilter !== 'all' && d.staffRole !== roleFilter) return false;
      if (d.rating < minRating) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.specialtyVi.toLowerCase().includes(q) ||
        d.specialtyEn.toLowerCase().includes(q) ||
        d.roleTitleVi.toLowerCase().includes(q) ||
        d.bioVi.toLowerCase().includes(q)
      );
    });
  }, [baseSpecialists, isDirectory, doctorQuery, roleFilter, minRating]);

  const vetSpecialists = useMemo(
    () => specialists.filter((d) => d.staffRole === 'vet'),
    [specialists]
  );
  const careSpecialists = useMemo(
    () => specialists.filter((d) => d.staffRole === 'care_staff'),
    [specialists]
  );

  const showGroupedShowcase =
    isDirectory &&
    roleFilter === 'all' &&
    vetSpecialists.length > 0 &&
    careSpecialists.length > 0;

  const resetFilters = () => {
    setDoctorQuery('');
    setRoleFilter('all');
    setMinRating(0);
  };

  const getBalancedGridClass = (count: number) => {
    if (count === 1) return 'grid-cols-1 max-w-xl';
    if (count === 2) return 'grid-cols-1 md:grid-cols-2';
    return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
  };

  const renderSpecialistCard = (doc: DoctorDirectoryItem) => {
    const targetSlug =
      bookServiceSlugOverride ||
      (doc.serviceCategories.includes('vet') ? 'kham-tong-quat' : 'spa-tam');
    const tags = extractSpecialtyTags(isVi ? doc.specialtyVi : doc.specialtyEn);
    const isCare = doc.staffRole === 'care_staff';

    return (
      <article
        key={doc.id}
        className="group rounded-[22px] border p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
        style={{
          backgroundColor: 'var(--bg)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="space-y-4">
          {/* Portrait + Floating Star Badge + Identity */}
          <div className="flex items-start gap-4">
            <div className="relative shrink-0 pb-2">
              <img
                src={doc.avatar}
                alt={doc.name}
                className="w-[68px] h-[68px] rounded-2xl object-cover border-2 shadow-xs"
                style={{
                  borderColor: isCare
                    ? 'rgba(255, 127, 107, 0.5)'
                    : 'var(--border)',
                }}
              />
              <span
                className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[11px] font-extrabold border shadow-xs inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                <span>{doc.rating.toFixed(2)}</span>
              </span>
            </div>

            <div className="min-w-0 flex-1 space-y-1 pt-0.5">
              <h3
                className="font-heading text-base sm:text-[17px] font-extrabold leading-snug truncate"
                style={{ color: 'var(--primary)' }}
                title={doc.name}
              >
                {doc.name}
              </h3>
              <p
                className="text-xs font-semibold line-clamp-1"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? doc.roleTitleVi : doc.roleTitleEn}
              </p>
              <div
                className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] font-bold pt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <Award
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: isCare ? 'var(--coral)' : 'var(--primary)' }}
                  />
                  <span>
                    {doc.experienceYears}{' '}
                    {isVi ? 'năm kinh nghiệm' : 'yrs exp'}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {doc.reviewCount} {isVi ? 'đánh giá' : 'reviews'}
                </span>
              </div>
            </div>
          </div>

          {/* Scannable Specialty Chips */}
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold border"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Concise Bio */}
          <p
            className="text-xs sm:text-[13px] leading-relaxed line-clamp-2 min-h-[38px]"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi ? doc.bioVi : doc.bioEn}
          </p>
        </div>

        {/* Clean Action Footer */}
        <div
          className="pt-3.5 border-t flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            data-testid={`catalog-staff-reviews-btn-${doc.id}`}
            onClick={() => setViewingStaff(doc)}
            className="min-h-[40px] px-1 text-xs font-extrabold inline-flex items-center gap-1.5 hover:underline cursor-pointer"
            style={{ color: 'var(--primary)' }}
          >
            <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isVi
                ? `Xem đánh giá (${doc.reviewCount})`
                : `Reviews (${doc.reviewCount})`}
            </span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>

          <button
            type="button"
            onClick={() => onBookService(targetSlug)}
            className="btn-primary min-h-[40px] px-4 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{isVi ? 'Đặt lịch' : 'Book'}</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <section
      id={isDirectory ? 'specialists-directory' : 'specialists'}
      data-testid={
        isDirectory ? 'services-doctor-directory' : 'service-detail-specialists'
      }
      className="rounded-[26px] border p-6 sm:p-8 space-y-6 scroll-mt-28"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* 1. Clean Single-Block Header */}
      <div className="space-y-1.5 max-w-2xl">
        <span
          className="text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
          style={{ color: 'var(--primary)' }}
        >
          {isSpaTeam ? (
            <Sparkles className="w-4 h-4" />
          ) : (
            <Stethoscope className="w-4 h-4" />
          )}
          <span>
            {isDirectory
              ? isVi
                ? 'ĐỘI NGŨ CHUYÊN MÔN ANIMORA'
                : 'ANIMORA SPECIALISTS'
              : isSpaTeam
              ? isVi
                ? 'NHÂN VIÊN CHĂM SÓC PHỤ TRÁCH'
                : 'CARE STAFF FOR THIS SERVICE'
              : isVi
              ? 'BÁC SĨ THÚ Y PHỤ TRÁCH'
              : 'VETERINARIANS FOR THIS SERVICE'}
          </span>
        </span>
        <h2
          className="font-heading text-2xl sm:text-[30px] font-extrabold leading-tight"
          style={{ color: 'var(--primary)' }}
        >
          {isDirectory
            ? isVi
              ? 'Bác sĩ thú y & Nhân viên chăm sóc được đánh giá cao'
              : 'Top-rated veterinarians & pet care staff'
            : isSpaTeam
            ? isVi
              ? 'Đội ngũ Nhân viên chăm sóc trực tiếp thực hiện'
              : 'Meet the care staff performing this service'
            : isVi
            ? 'Đội ngũ Bác sĩ thú y trực tiếp thăm khám'
            : 'Meet the veterinarians performing this service'}
        </h2>
        <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
          {isDirectory
            ? isVi
              ? 'Tất cả điểm số và nhận xét đều được tổng hợp trực tiếp từ các buổi khám & chăm sóc đã hoàn thành.'
              : 'All ratings and reviews are verified directly from completed Animora visits.'
            : isVi
            ? 'Bạn có thể để hệ thống tự phân công (0đ) hoặc chọn đích danh (+10%) khi đặt lịch.'
            : 'Choose auto-assign (0₫) or pick a preferred specialist (+10%) during booking.'}
        </p>
      </div>

      {/* 2. Unified Single-Row Control Bar (Directory only) */}
      {isDirectory && (
        <div
          className="p-2 rounded-2xl border flex flex-col xl:flex-row xl:items-center justify-between gap-2.5"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Segmented Role Tabs */}
          <div
            role="tablist"
            aria-label={isVi ? 'Lọc theo vai trò chuyên môn' : 'Filter by role'}
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl"
            style={{ backgroundColor: 'var(--surface)' }}
          >
            {(
              [
                { id: 'all', vi: 'Tất cả', en: 'All', count: roleCounts.all },
                {
                  id: 'vet',
                  vi: 'Bác sĩ thú y',
                  en: 'Veterinarians',
                  count: roleCounts.vet,
                },
                {
                  id: 'care_staff',
                  vi: 'NV chăm sóc',
                  en: 'Care Staff',
                  count: roleCounts.care,
                },
              ] as const
            ).map((tab) => {
              const active = roleFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRoleFilter(tab.id)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'transparent',
                    color: active ? 'var(--on-primary)' : 'var(--text)',
                  }}
                >
                  <span>{isVi ? tab.vi : tab.en}</span>
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10.5px] font-extrabold tabular-nums"
                    style={{
                      backgroundColor: active
                        ? 'rgba(255,255,255,0.2)'
                        : 'var(--bg)',
                      color: active ? 'var(--on-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search + Compact Rating Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 xl:justify-end">
            <div
              className="flex-1 sm:max-w-xs flex items-center gap-2.5 h-[42px] px-3.5 rounded-xl border transition-shadow focus-within:ring-2 focus-within:ring-[var(--coral)]"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              <Search
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={doctorQuery}
                onChange={(e) => setDoctorQuery(e.target.value)}
                aria-label={
                  isVi
                    ? 'Tìm bác sĩ hoặc nhân viên chăm sóc'
                    : 'Search veterinarians or care staff'
                }
                placeholder={
                  isVi
                    ? 'Tìm tên, chuyên khoa...'
                    : 'Search name, skill...'
                }
                className="w-full min-w-0 bg-transparent text-xs sm:text-sm outline-none placeholder:text-[var(--text-muted)]"
                style={{ color: 'var(--text)' }}
              />
              {doctorQuery && (
                <button
                  type="button"
                  onClick={() => setDoctorQuery('')}
                  aria-label={isVi ? 'Xóa từ khóa' : 'Clear search'}
                  className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5 shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl border self-start sm:self-auto"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              {(
                [
                  { val: 0, vi: 'Mọi sao', en: 'All' },
                  { val: 4.8, vi: '4.8★+', en: '4.8★+' },
                  { val: 4.9, vi: '4.9★+', en: '4.9★+' },
                ] as const
              ).map((f) => {
                const active = minRating === f.val;
                return (
                  <button
                    key={f.val}
                    type="button"
                    onClick={() => setMinRating(f.val)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--primary)' : 'transparent',
                      color: active ? 'var(--on-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {isVi ? f.vi : f.en}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Balanced Showcase Grids (3 Vets + 2 Care Staff = Zero Orphan Empty Slots) */}
      {specialists.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center space-y-3"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
          }}
        >
          <p className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            {isVi
              ? 'Không tìm thấy bác sĩ / nhân viên phù hợp với bộ lọc.'
              : 'No specialists match your current filters.'}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="btn-secondary min-h-[40px] px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isVi ? 'Đặt lại bộ lọc' : 'Reset filters'}</span>
          </button>
        </div>
      ) : showGroupedShowcase ? (
        <div className="space-y-6">
          {/* Group 1: Veterinarians (3 cards -> full 3-col row) */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border"
                style={{
                  backgroundColor: 'rgba(107, 31, 46, 0.08)',
                  borderColor: 'rgba(107, 31, 46, 0.22)',
                  color: 'var(--primary)',
                }}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>
                  {isVi
                    ? `Đội ngũ Bác sĩ Thú y (${vetSpecialists.length})`
                    : `Veterinary Doctors (${vetSpecialists.length})`}
                </span>
              </span>
              <div
                className="h-px flex-1"
                style={{ backgroundColor: 'var(--border)' }}
              />
            </div>

            <div
              className={`grid ${getBalancedGridClass(vetSpecialists.length)} gap-4`}
            >
              {vetSpecialists.map(renderSpecialistCard)}
            </div>
          </div>

          {/* Group 2: Pet Care Staff (2 cards -> full balanced 2-col row) */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border"
                style={{
                  backgroundColor: 'rgba(255, 127, 107, 0.12)',
                  borderColor: 'rgba(255, 127, 107, 0.35)',
                  color: '#C2410C',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isVi
                    ? `Đội ngũ Nhân viên Chăm sóc (${careSpecialists.length})`
                    : `Pet Care Staff (${careSpecialists.length})`}
                </span>
              </span>
              <div
                className="h-px flex-1"
                style={{ backgroundColor: 'var(--border)' }}
              />
            </div>

            <div
              className={`grid ${getBalancedGridClass(careSpecialists.length)} gap-4`}
            >
              {careSpecialists.map(renderSpecialistCard)}
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`grid ${getBalancedGridClass(specialists.length)} gap-4`}
        >
          {specialists.map(renderSpecialistCard)}
        </div>
      )}

      <StaffReviewsModal
        staff={viewingStaff}
        bookings={bookings}
        lang={lang}
        onClose={() => setViewingStaff(null)}
        primaryActionLabel={
          isVi ? 'Đặt lịch với chuyên viên' : 'Book with specialist'
        }
        onPrimaryAction={(doc) =>
          onBookService(
            bookServiceSlugOverride ||
              (doc.serviceCategories.includes('vet')
                ? 'kham-tong-quat'
                : 'spa-tam')
          )
        }
      />
    </section>
  );
};
