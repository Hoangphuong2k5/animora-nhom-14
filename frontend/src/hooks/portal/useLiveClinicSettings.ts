"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_SYSTEM_SETTINGS,
  SYSTEM_SETTINGS_SYNC_EVENT,
  buildPhoneTelHref,
  formatDerivedOpeningHoursEn,
  formatDerivedOpeningHoursShortEn,
  formatDerivedOpeningHoursShortVi,
  formatDerivedOpeningHoursVi,
  formatTransferContentPreview,
  setLiveSystemSettingsCache,
  type ClinicContactSettings,
  type PaymentGatewaySettings,
  type SystemPolicySettings,
  type SystemSettingsSnapshot,
} from "@/policies/systemSettingsPolicy";
import {
  fetchPublicHolidays,
  fetchPublicSettings,
  type ClinicHolidayItem,
} from "@/services/animora/settingsApi";

export interface LiveClinicSettingsView {
  settings: SystemSettingsSnapshot;
  policies: SystemPolicySettings;
  clinic: ClinicContactSettings;
  payment: PaymentGatewaySettings;
  holidays: ClinicHolidayItem[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  phoneHref: string;
  mailtoHref: string;
  openingHoursVi: string;
  openingHoursShortVi: string;
  openingHoursEn: string;
  openingHoursShortEn: string;
  lunchWindowLabel: string;
  transferPreviewExample: string;
}

// Module-level cache shared across Header/Footer/Hero/Pages to prevent duplicate requests per page load
let cachedSettings: SystemSettingsSnapshot | null = null;
let cachedHolidays: ClinicHolidayItem[] | null = null;
let inflightFetch: Promise<{
  settings: SystemSettingsSnapshot;
  holidays: ClinicHolidayItem[];
}> | null = null;

async function loadPublicSettingsAndHolidays(forceRefresh = false): Promise<{
  settings: SystemSettingsSnapshot;
  holidays: ClinicHolidayItem[];
}> {
  if (!forceRefresh && cachedSettings && cachedHolidays) {
    return { settings: cachedSettings, holidays: cachedHolidays };
  }
  if (!forceRefresh && inflightFetch) {
    return inflightFetch;
  }

  inflightFetch = (async () => {
    const [settings, holidays] = await Promise.all([
      fetchPublicSettings(),
      fetchPublicHolidays(),
    ]);
    cachedSettings = setLiveSystemSettingsCache(settings);
    cachedHolidays = holidays;
    return { settings: cachedSettings, holidays };
  })().finally(() => {
    inflightFetch = null;
  });

  return inflightFetch;
}

/**
 * Hook SSOT đọc live toàn bộ Cài đặt Hệ thống (19 tham số chính sách, Thông tin phòng khám,
 * Thanh toán/PayOS đã che secret và Ngày nghỉ lễ) từ Backend `/api/v1/settings/public` & `/api/v1/holidays`.
 */
export function useLiveClinicSettings(): LiveClinicSettingsView {
  const [settings, setSettings] = useState<SystemSettingsSnapshot>(
    () => cachedSettings ?? DEFAULT_SYSTEM_SETTINGS
  );
  const [holidays, setHolidays] = useState<ClinicHolidayItem[]>(
    () => cachedHolidays ?? []
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !cachedSettings);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await loadPublicSettingsAndHolidays(true);
      setSettings(data.settings);
      setHolidays(data.holidays);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải cấu hình hệ thống từ máy chủ."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async (force = false) => {
      if (!cachedSettings || force) {
        setIsLoading(true);
      }
      setError(null);
      try {
        const data = await loadPublicSettingsAndHolidays(force);
        if (!cancelled) {
          setSettings(data.settings);
          setHolidays(data.holidays);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải cấu hình hệ thống từ máy chủ."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void load(false);

    const handleSync = () => {
      void load(true);
    };
    window.addEventListener(SYSTEM_SETTINGS_SYNC_EVENT, handleSync);
    return () => {
      cancelled = true;
      window.removeEventListener(SYSTEM_SETTINGS_SYNC_EVENT, handleSync);
    };
  }, []);

  return useMemo(() => {
    const { policies, clinic, payment } = settings;
    return {
      settings,
      policies,
      clinic,
      payment,
      holidays,
      isLoading,
      error,
      refetch,
      phoneHref: buildPhoneTelHref(clinic.hotline),
      mailtoHref: `mailto:${clinic.supportEmail}`,
      openingHoursVi: formatDerivedOpeningHoursVi(policies),
      openingHoursShortVi: formatDerivedOpeningHoursShortVi(policies),
      openingHoursEn: formatDerivedOpeningHoursEn(policies),
      openingHoursShortEn: formatDerivedOpeningHoursShortEn(policies),
      lunchWindowLabel: `${policies.clinicLunchStartTime} – ${policies.clinicLunchEndTime}`,
      transferPreviewExample: formatTransferContentPreview(payment.transferSyntax),
    };
  }, [settings, holidays, isLoading, error, refetch]);
}
