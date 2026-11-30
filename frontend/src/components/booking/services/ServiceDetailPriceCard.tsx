'use client';

import React from 'react';
import { Check, Info, Scale } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Language } from '@/types';
import {
  ServiceEntity,
  formatServicePrice,
  resolveServicePaymentTiming,
} from '@/data/servicesData';

interface ServiceDetailPriceCardProps {
  lang: Language;
  activeService: ServiceEntity;
  selectedWeightIdx: number;
  onSelectWeightIdx: (idx: number) => void;
}

/**
 * Bảng giá theo cân nặng có tương tác chọn nhanh mức cân nặng của bé.
 * Đồng bộ giá ước tính trực tiếp sang Sidebar Đặt lịch & Mobile Bottom Bar.
 */
export const ServiceDetailPriceCard = ({
  lang,
  activeService,
  selectedWeightIdx,
  onSelectWeightIdx,
}: ServiceDetailPriceCardProps) => {
  const isVi = lang === 'vi';
  const paymentTiming = resolveServicePaymentTiming(activeService);

  return (
    <section
      id="pricing"
      data-testid="service-detail-pricing"
      className="rounded-[24px] border p-6 sm:p-8 space-y-5 scroll-mt-28"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <span
            className="text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
            style={{ color: 'var(--primary)' }}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>{isVi ? 'BẢNG GIÁ MINH BẠCH' : 'TRANSPARENT PRICING'}</span>
          </span>
          <h2
            className="font-heading text-2xl sm:text-3xl font-bold"
            style={{ color: 'var(--primary)' }}
          >
            {isVi ? 'Ước tính chi phí theo cân nặng' : 'Price by Pet Weight'}
          </h2>
        </div>

        <span
          className="px-3 py-1 rounded-full text-xs font-extrabold border"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--border)',
            color: 'var(--primary)',
          }}
        >
          {paymentTiming === 'prepaid'
            ? isVi
              ? 'Thanh toán trả trước (giữ chỗ)'
              : 'Prepaid booking'
            : isVi
            ? 'Thanh toán trả sau tại quầy'
            : 'Pay at clinic (Postpaid)'}
        </span>
      </div>

      {/* Interactive Quick Weight Chips */}
      {activeService.priceTable.length > 1 && (
        <div className="space-y-2">
          <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            {isVi
              ? 'Chọn nhanh cân nặng của bé để xem giá ước tính ở khung Đặt lịch:'
              : 'Tap your pet’s weight range to preview the estimated price:'}
          </p>
          <div
            role="radiogroup"
            aria-label={isVi ? 'Chọn mức cân nặng' : 'Select weight range'}
            className="flex flex-wrap gap-2"
          >
            {activeService.priceTable.map((row, idx) => {
              const active = idx === selectedWeightIdx;
              const label = isVi ? row.weightRangeVi : row.weightRangeEn;
              return (
                <button
                  key={idx}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`weight-tier-chip-${idx}`}
                  onClick={() => onSelectWeightIdx(idx)}
                  className="min-h-[42px] px-3.5 py-2 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'var(--bg)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    color: active ? 'var(--on-primary)' : 'var(--text)',
                  }}
                >
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Pricing Table */}
      <div
        className="overflow-hidden rounded-2xl border"
        style={{ borderColor: 'var(--border)' }}
      >
        <Table className="w-full text-left border-collapse">
          <TableHeader>
            <TableRow
              className="border-b-0 hover:bg-transparent"
              style={{
                backgroundColor: 'var(--surface-2)',
                color: 'var(--primary)',
              }}
            >
              <TableHead
                className="py-3.5 px-5 h-auto text-sm font-extrabold"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Mức cân nặng của bé' : 'Pet Weight Range'}
              </TableHead>
              <TableHead
                className="py-3.5 px-5 h-auto text-sm font-extrabold text-right"
                style={{ color: 'var(--primary)' }}
              >
                {isVi ? 'Chi phí niêm yết' : 'Standard Price'}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {activeService.priceTable.map((row, idx) => {
              const isSelected = idx === selectedWeightIdx;
              return (
                <TableRow
                  key={idx}
                  onClick={() => onSelectWeightIdx(idx)}
                  className="border-t cursor-pointer transition-colors"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: isSelected
                      ? 'rgba(255, 127, 107, 0.10)'
                      : 'transparent',
                  }}
                >
                  <TableCell
                    className="py-3.5 px-5 text-sm sm:text-base font-bold"
                    style={{ color: 'var(--text)' }}
                  >
                    <div className="flex items-center gap-2">
                      <span>
                        {isVi ? row.weightRangeVi : row.weightRangeEn}
                      </span>
                      {isSelected && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold"
                          style={{
                            backgroundColor: 'var(--primary)',
                            color: 'var(--on-primary)',
                          }}
                        >
                          {isVi ? 'Đang chọn' : 'Selected'}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell
                    className="py-3.5 px-5 text-sm sm:text-base font-extrabold text-right tabular-nums"
                    style={{ color: 'var(--primary)' }}
                  >
                    {formatServicePrice(row.price)}
                    {activeService.priceUnit
                      ? ` ${activeService.priceUnit[lang]}`
                      : ''}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <p
        className="text-xs sm:text-sm font-medium flex items-start gap-2"
        style={{ color: 'var(--text-muted)' }}
      >
        <Info
          className="w-4 h-4 shrink-0 mt-0.5"
          style={{ color: 'var(--coral)' }}
        />
        <span>
          {isVi
            ? 'Chi phí được xác nhận lại khi cân thực tế tại quầy. Chọn đích danh Bác sĩ / NV chăm sóc cộng thêm 10%.'
            : 'Final price is confirmed upon weighing at check-in. Picking a preferred specialist adds +10%.'}
        </span>
      </p>
    </section>
  );
};

