'use client';

import React, { useMemo, useState } from 'react';
import { Info, PawPrint, Scale } from 'lucide-react';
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
import type {
  LiveServiceEntity,
  SpeciesCode,
} from '@/services/animora/serviceApi';

const SPECIES_TABS: Array<{ code: SpeciesCode; labelVi: string; labelEn: string }> = [
  { code: 'DOG', labelVi: 'Chó', labelEn: 'Dog' },
  { code: 'CAT', labelVi: 'Mèo', labelEn: 'Cat' },
  { code: 'RABBIT', labelVi: 'Thỏ', labelEn: 'Rabbit' },
  { code: 'RODENT', labelVi: 'Chuột cảnh', labelEn: 'Rodent' },
];

interface ServiceDetailPriceCardProps {
  lang: Language;
  activeService: ServiceEntity & Partial<Pick<LiveServiceEntity, 'speciesPrices'>>;
  selectedSpecies?: SpeciesCode;
  onSelectSpecies?: (species: SpeciesCode) => void;
  selectedWeightIdx: number;
  onSelectWeightIdx: (idx: number) => void;
}

/**
 * Bảng giá minh bạch theo 4 loài (Chó, Mèo, Thỏ, Chuột cảnh) & 13 hạng cân sinh học từ SQL Server (`dbo.service_prices`).
 */
export const ServiceDetailPriceCard = ({
  lang,
  activeService,
  selectedSpecies: controlledSpecies,
  onSelectSpecies,
  selectedWeightIdx,
  onSelectWeightIdx,
}: ServiceDetailPriceCardProps) => {
  const isVi = lang === 'vi';
  const paymentTiming = resolveServicePaymentTiming(activeService);

  const availableSpecies = useMemo(() => {
    const raw = activeService.speciesPrices;
    if (!Array.isArray(raw) || raw.length === 0) return [];
    const present = new Set(raw.map((p) => p.species_code));
    return SPECIES_TABS.filter((tab) => present.has(tab.code));
  }, [activeService.speciesPrices]);

  const [localSpecies, setLocalSpecies] = useState<SpeciesCode>('DOG');
  const currentSpecies = controlledSpecies ?? localSpecies;
  const handleSelectSpecies = (code: SpeciesCode) => {
    setLocalSpecies(code);
    onSelectSpecies?.(code);
    onSelectWeightIdx(0);
  };
  const activeSpeciesCode: SpeciesCode =
    availableSpecies.some((s) => s.code === currentSpecies)
      ? currentSpecies
      : availableSpecies[0]?.code ?? 'DOG';

  const displayedRows = useMemo(() => {
    const raw = activeService.speciesPrices;
    if (Array.isArray(raw) && raw.length > 0) {
      const rows = raw
        .filter((p) => p.species_code === activeSpeciesCode)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      if (rows.length > 0) {
        return rows.map((r) => ({
          labelVi: r.tier_name || `${r.species_name || activeSpeciesCode} (Đồng giá)`,
          labelEn: r.tier_name || `${activeSpeciesCode} (Flat rate)`,
          price: Number(r.price),
        }));
      }
    }
    return activeService.priceTable.map((row) => ({
      labelVi: row.weightRangeVi,
      labelEn: row.weightRangeEn,
      price: row.price,
    }));
  }, [activeService.speciesPrices, activeService.priceTable, activeSpeciesCode]);

  const safeSelectedIdx =
    selectedWeightIdx < displayedRows.length ? selectedWeightIdx : 0;

  return (
    <section
      id="pricing"
      data-testid="service-detail-pricing"
      className="rounded-[24px] border p-6 sm:p-8 space-y-5 scroll-mt-36"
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
            {isVi
              ? 'Ước tính chi phí theo loài & cân nặng'
              : 'Price by Species & Weight'}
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

      {availableSpecies.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="text-xs font-bold inline-flex items-center gap-1.5 mr-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <PawPrint className="w-3.5 h-3.5" />
            <span>{isVi ? 'Chọn loài:' : 'Species:'}</span>
          </span>
          {availableSpecies.map((sp) => {
            const active = sp.code === activeSpeciesCode;
            return (
              <button
                key={sp.code}
                type="button"
                data-testid={`pricing-species-${sp.code.toLowerCase()}`}
                onClick={() => handleSelectSpecies(sp.code)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--primary)' : 'var(--bg)',
                  borderColor: active ? 'var(--primary)' : 'var(--border)',
                  color: active ? 'var(--on-primary)' : 'var(--text)',
                }}
              >
                {isVi ? sp.labelVi : sp.labelEn}
              </button>
            );
          })}
        </div>
      )}

      {displayedRows.length > 1 && (
        <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
          {isVi
            ? 'Nhấn vào dòng hạng cân của bé bên dưới để xem giá ước tính đồng bộ ngay trên phiếu tóm tắt:'
            : 'Click your pet’s weight tier row below to update the estimated total:'}
        </p>
      )}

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
                {isVi ? 'Hạng cân áp dụng' : 'Pet Weight Tier'}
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
            {displayedRows.map((row, idx) => {
              const isSelected = idx === safeSelectedIdx;
              return (
                <TableRow
                  key={`${activeSpeciesCode}-row-${idx}`}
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
                      <span>{isVi ? row.labelVi : row.labelEn}</span>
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
