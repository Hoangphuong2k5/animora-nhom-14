import React, { useEffect, useState } from 'react';
import { CalendarClock, Store, Truck } from 'lucide-react';
import type { Language } from '@/types';
import { useLiveClinicSettings } from '@/hooks/portal/useLiveClinicSettings';
import { resolveOrderDeliveryEstimate } from '@/policies/orderDeliveryEstimate';

export type OrderFulfillmentMethod = 'delivery' | 'pickup';

interface FulfillmentMethodSelectorProps {
  lang: Language;
  value: OrderFulfillmentMethod;
  onChange: (method: OrderFulfillmentMethod) => void;
}

/**
 * Nghiệp vụ v1.5 Module 6.3 — Hai hình thức nhận đơn Shop:
 * 1) Giao hàng tận nơi qua đơn vị vận chuyển bên ngoài (`delivery`)
 * 2) Nhận trực tiếp tại quầy phòng khám Animora (`pickup`, 0đ phí giao hàng)
 */
export const FulfillmentMethodSelector = ({
  lang,
  value,
  onChange,
}: FulfillmentMethodSelectorProps) => {
  const isVi = lang === 'vi';
  const { clinic, openingHoursShortVi, openingHoursShortEn } =
    useLiveClinicSettings();
  const [todayRef, setTodayRef] = useState<Date | null>(null);

  useEffect(() => {
    queueMicrotask(() => setTodayRef(new Date()));
  }, []);

  const deliveryEstimate = todayRef
    ? resolveOrderDeliveryEstimate(
        { status: 'pending', fulfillmentMethod: 'delivery', createdAt: todayRef },
        lang
      )
    : null;
  const pickupEstimate = todayRef
    ? resolveOrderDeliveryEstimate(
        { status: 'pending', fulfillmentMethod: 'pickup', createdAt: todayRef },
        lang
      )
    : null;

  return (
    <div data-testid="fulfillment-method-selector" className="space-y-2.5">
      <span className="block text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
        {isVi ? 'Hình thức nhận hàng *' : 'Fulfillment method *'}
      </span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          data-testid="fulfillment-delivery-btn"
          onClick={() => onChange('delivery')}
          className="p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all cursor-pointer"
          style={{
            backgroundColor: value === 'delivery' ? 'var(--surface-2)' : 'var(--bg)',
            borderColor: value === 'delivery' ? 'var(--primary)' : 'var(--border)',
            borderWidth: value === 'delivery' ? 2 : 1,
          }}
        >
          <Truck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
          <div>
            <div className="font-bold text-sm" style={{ color: 'var(--text)' }}>
              {isVi ? 'Giao hàng tận nơi' : 'Home delivery'}
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Giao qua đơn vị vận chuyển bên ngoài theo địa chỉ của bạn.'
                : 'Delivered via external courier to your shipping address.'}
            </p>
            {deliveryEstimate && (
              <p
                className="text-[11px] font-bold mt-1.5 inline-flex items-center gap-1"
                style={{ color: 'var(--primary)' }}
              >
                <CalendarClock className="w-3 h-3 shrink-0" />
                <span>{deliveryEstimate.headline}</span>
              </p>
            )}
          </div>
        </button>

        <button
          type="button"
          data-testid="fulfillment-pickup-btn"
          onClick={() => onChange('pickup')}
          className="p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all cursor-pointer"
          style={{
            backgroundColor: value === 'pickup' ? 'var(--surface-2)' : 'var(--bg)',
            borderColor: value === 'pickup' ? 'var(--primary)' : 'var(--border)',
            borderWidth: value === 'pickup' ? 2 : 1,
          }}
        >
          <Store className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
          <div>
            <div className="font-bold text-sm flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
              <span>{isVi ? 'Nhận tại quầy Animora' : 'Pickup at clinic counter'}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                0đ
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? `Miễn phí vận chuyển · ${openingHoursShortVi}`
                : `Free shipping · ${openingHoursShortEn}`}
            </p>
            {pickupEstimate && (
              <p
                className="text-[11px] font-bold mt-1.5 inline-flex items-center gap-1"
                style={{ color: 'var(--primary)' }}
              >
                <CalendarClock className="w-3 h-3 shrink-0" />
                <span>{pickupEstimate.headline}</span>
              </p>
            )}
          </div>
        </button>
      </div>

      {value === 'pickup' && (
        <div
          className="p-3 rounded-xl border text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--text-muted)',
          }}
        >
          <strong style={{ color: 'var(--text)' }}>
            {isVi ? 'Địa chỉ quầy nhận hàng: ' : 'Pickup counter address: '}
          </strong>
          {isVi
            ? `${clinic.clinicAddress} (Hotline: ${clinic.hotline}) · Giờ mở cửa: ${openingHoursShortVi}.`
            : `${clinic.clinicAddress} (Hotline: ${clinic.hotline}) · Hours: ${openingHoursShortEn}.`}
        </div>
      )}
    </div>
  );
};
