"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_SYSTEM_SETTINGS,
  SYSTEM_SETTINGS_SYNC_EVENT,
  buildPhoneTelHref,
  formatDerivedOpeningHoursEn,
  formatDerivedOpeningHoursShortEn,
  formatDerivedOpeningHoursShortVi,
  formatDerivedOpeningHoursVi,
  formatTransferContentPreview,
  readLiveSystemSettings,
  type ClinicContactSettings,
  type PaymentGatewaySettings,
  type SystemPolicySettings,
  type SystemSettingsSnapshot,
} from "@/utils/systemSettingsPolicy";

export interface LiveClinicSettingsView {
  settings: SystemSettingsSnapshot;
  policies: SystemPolicySettings;
  clinic: ClinicContactSettings;
  payment: PaymentGatewaySettings;
  phoneHref: string;
  mailtoHref: string;
  openingHoursVi: string;
  openingHoursShortVi: string;
  openingHoursEn: string;
  openingHoursShortEn: string;
  lunchWindowLabel: string;
  transferPreviewExample: string;
}

/**
 * Hook SSOT đọc live toàn bộ Cài đặt Hệ thống (19 tham số chính sách, Thông tin phòng khám & Thanh toán/PayOS).
 * An toàn SSR/hydration: khởi tạo bằng `DEFAULT_SYSTEM_SETTINGS` rồi đồng bộ live ngay khi mount & lắng nghe sự kiện liên cổng.
 */
export function useLiveClinicSettings(): LiveClinicSettingsView {
  const [settings, setSettings] = useState<SystemSettingsSnapshot>(
    DEFAULT_SYSTEM_SETTINGS
  );

  useEffect(() => {
    const sync = () => {
      setSettings(readLiveSystemSettings());
    };
    queueMicrotask(sync);
    window.addEventListener(SYSTEM_SETTINGS_SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SYSTEM_SETTINGS_SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return useMemo(() => {
    const { policies, clinic, payment } = settings;
    return {
      settings,
      policies,
      clinic,
      payment,
      phoneHref: buildPhoneTelHref(clinic.hotline),
      mailtoHref: `mailto:${clinic.supportEmail}`,
      openingHoursVi: formatDerivedOpeningHoursVi(policies),
      openingHoursShortVi: formatDerivedOpeningHoursShortVi(policies),
      openingHoursEn: formatDerivedOpeningHoursEn(policies),
      openingHoursShortEn: formatDerivedOpeningHoursShortEn(policies),
      lunchWindowLabel: `${policies.clinicLunchStartTime} – ${policies.clinicLunchEndTime}`,
      transferPreviewExample: formatTransferContentPreview(payment.transferSyntax),
    };
  }, [settings]);
}
