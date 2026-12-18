"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Building,
  Clock,
  Mail,
  MapPin,
  Phone,
  Save,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { batchUpdateAdminSettingsApi } from "@/services/animora/adminApi";
import {
  SYSTEM_SETTINGS_SYNC_EVENT,
  formatDerivedOpeningHoursVi,
  formatVietnamHotlineDisplay,
  validateClinicContactSettings,
  type ClinicContactSettings,
  type SystemSettingsSnapshot,
} from "@/policies/systemSettingsPolicy";

interface ClinicContactTabProps {
  settings: SystemSettingsSnapshot;
  actorName?: string;
  onSaved: (next: SystemSettingsSnapshot) => void;
  onGoToPoliciesTab: () => void;
}

const CONTACT_REASON_PRESETS = [
  "Cập nhật thông tin liên hệ chính thức đồng bộ toàn website",
  "Điều chỉnh đường dây nóng CSKH phòng khám",
  "Cập nhật địa chỉ cơ sở hiển thị trên Footer và hóa đơn in",
];

export function ClinicContactTab({
  settings,
  actorName = "Quản trị viên (Admin)",
  onSaved,
  onGoToPoliciesTab,
}: ClinicContactTabProps) {
  const [draft, setDraft] = useState<ClinicContactSettings>(() => ({
    ...settings.clinic,
  }));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const fieldRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const reasonRef = useRef<HTMLInputElement | null>(null);

  const derivedOpeningHours = useMemo(
    () => formatDerivedOpeningHoursVi(settings.policies),
    [settings.policies]
  );

  const hasChanges = useMemo(() => {
    const a = settings.clinic;
    return (
      draft.clinicName.trim() !== a.clinicName.trim() ||
      draft.contactPersonName.trim() !== a.contactPersonName.trim() ||
      formatVietnamHotlineDisplay(draft.hotline) !==
        formatVietnamHotlineDisplay(a.hotline) ||
      draft.supportEmail.trim().toLowerCase() !==
        a.supportEmail.trim().toLowerCase() ||
      draft.clinicAddress.trim() !== a.clinicAddress.trim()
    );
  }, [draft, settings.clinic]);

  const updateField = (field: keyof ClinicContactSettings, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!hasChanges) {
      toast.info("Thông tin phòng khám & liên hệ chưa có thay đổi.");
      return;
    }

    const normalized: ClinicContactSettings = {
      clinicName: draft.clinicName.trim(),
      contactPersonName: draft.contactPersonName.trim(),
      hotline: formatVietnamHotlineDisplay(draft.hotline),
      supportEmail: draft.supportEmail.trim(),
      clinicAddress: draft.clinicAddress.trim(),
    };

    const validation = validateClinicContactSettings(normalized);
    if (!validation.valid) {
      setErrors(validation.errors);
      if (validation.firstErrorField) {
        const el = fieldRefs.current[validation.firstErrorField];
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus();
      }
      toast.error(validation.firstErrorMessage || "Thông tin liên hệ chưa hợp lệ.");
      return;
    }

    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      setErrors({
        reason: "Vui lòng nhập lý do cập nhật thông tin phòng khám (tối thiểu 5 ký tự).",
      });
      reasonRef.current?.focus();
      toast.error("Bắt buộc nhập lý do tối thiểu 5 ký tự để ghi Audit Log.");
      return;
    }

    setSaving(true);
    try {
      const prev = settings.clinic;
      const changedItems: Array<{
        settingKey: string;
        settingValue: string;
        description: string;
      }> = [];

      if (normalized.clinicName !== prev.clinicName.trim()) {
        changedItems.push({
          settingKey: "clinic.name",
          settingValue: normalized.clinicName,
          description: "Tên trung tâm / phòng khám hiển thị toàn Website",
        });
      }
      if (normalized.contactPersonName !== prev.contactPersonName.trim()) {
        changedItems.push({
          settingKey: "clinic.contact_person",
          settingValue: normalized.contactPersonName,
          description: "Người phụ trách CSKH phòng khám",
        });
      }
      if (normalized.hotline !== formatVietnamHotlineDisplay(prev.hotline)) {
        changedItems.push({
          settingKey: "clinic.hotline",
          settingValue: normalized.hotline,
          description: "Đường dây nóng CSKH phòng khám (10 số VN)",
        });
      }
      if (normalized.supportEmail.toLowerCase() !== prev.supportEmail.trim().toLowerCase()) {
        changedItems.push({
          settingKey: "clinic.support_email",
          settingValue: normalized.supportEmail,
          description: "Email hỗ trợ khách hàng chính thức",
        });
      }
      if (normalized.clinicAddress !== prev.clinicAddress.trim()) {
        changedItems.push({
          settingKey: "clinic.address",
          settingValue: normalized.clinicAddress,
          description: "Địa chỉ cơ sở phòng khám chính",
        });
      }

      if (changedItems.length === 0) {
        toast.info("Thông tin phòng khám & liên hệ chưa có thay đổi.");
        return;
      }

      await batchUpdateAdminSettingsApi({
        items: changedItems,
        reason: cleanReason,
      });

      const nowIso = new Date().toISOString();
      const nextSnapshot: SystemSettingsSnapshot = {
        ...settings,
        clinic: normalized,
        updatedAt: nowIso,
        updatedBy: actorName,
      };
      window.dispatchEvent(new Event(SYSTEM_SETTINGS_SYNC_EVENT));
      setDraft(normalized);
      setReason("");
      setErrors({});
      onSaved(nextSnapshot);
      toast.success("Đã lưu thông tin phòng khám & đồng bộ toàn Website!");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật thông tin phòng khám lên máy chủ."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Form bên trái (7/12) */}
      <div className="xl:col-span-7 p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-5">
        <div>
          <h3 className="text-sm font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
            <Building className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Thông Tin Phòng Khám &amp; Liên Hệ Hiển Thị Toàn Website</span>
          </h3>
          <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
            Đồng bộ tức thì ra Chân trang (Footer), Trang chủ, Giới thiệu, Đặt lịch, Nhận tại quầy Shop &amp; Trợ lý AI.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="sm:col-span-2">
            <label className="font-semibold text-zinc-500 block mb-1">
              Tên trung tâm / phòng khám *
            </label>
            <div className="relative">
              <Building className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={(el) => {
                  fieldRefs.current.clinicName = el;
                }}
                type="text"
                value={draft.clinicName}
                onChange={(e) => updateField("clinicName", e.target.value)}
                className={`w-full pl-9 pr-3 py-2.5 rounded-xl border bg-zinc-50 dark:bg-muted font-semibold ${
                  errors.clinicName
                    ? "border-rose-500"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
            </div>
            {errors.clinicName && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                {errors.clinicName}
              </p>
            )}
          </div>

          <div>
            <label className="font-semibold text-zinc-500 block mb-1">
              Người phụ trách CSKH *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={(el) => {
                  fieldRefs.current.contactPersonName = el;
                }}
                type="text"
                value={draft.contactPersonName}
                onChange={(e) => updateField("contactPersonName", e.target.value)}
                className={`w-full pl-9 pr-3 py-2.5 rounded-xl border bg-zinc-50 dark:bg-muted font-semibold ${
                  errors.contactPersonName
                    ? "border-rose-500"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
            </div>
            {errors.contactPersonName && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                {errors.contactPersonName}
              </p>
            )}
          </div>

          <div>
            <label className="font-semibold text-zinc-500 block mb-1">
              Hotline CSKH (T2–T7, chuẩn 10 số VN) *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={(el) => {
                  fieldRefs.current.hotline = el;
                }}
                type="text"
                value={draft.hotline}
                onChange={(e) => updateField("hotline", e.target.value)}
                onBlur={() =>
                  updateField("hotline", formatVietnamHotlineDisplay(draft.hotline))
                }
                placeholder="0337 203 332"
                className={`w-full pl-9 pr-3 py-2.5 rounded-xl border bg-zinc-50 dark:bg-muted font-bold tabular-nums ${
                  errors.hotline
                    ? "border-rose-500"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
            </div>
            {errors.hotline && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                {errors.hotline}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="font-semibold text-zinc-500 block mb-1">
              Email hỗ trợ khách hàng *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={(el) => {
                  fieldRefs.current.supportEmail = el;
                }}
                type="email"
                value={draft.supportEmail}
                onChange={(e) => updateField("supportEmail", e.target.value)}
                className={`w-full pl-9 pr-3 py-2.5 rounded-xl border bg-zinc-50 dark:bg-muted font-semibold ${
                  errors.supportEmail
                    ? "border-rose-500"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
            </div>
            {errors.supportEmail && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                {errors.supportEmail}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="font-semibold text-zinc-500 block mb-1">
              Địa chỉ cơ sở phòng khám chính *
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={(el) => {
                  fieldRefs.current.clinicAddress = el;
                }}
                type="text"
                value={draft.clinicAddress}
                onChange={(e) => updateField("clinicAddress", e.target.value)}
                className={`w-full pl-9 pr-3 py-2.5 rounded-xl border bg-zinc-50 dark:bg-muted font-semibold ${
                  errors.clinicAddress
                    ? "border-rose-500"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
            </div>
            {errors.clinicAddress && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                {errors.clinicAddress}
              </p>
            )}
          </div>

          {/* Giờ mở cửa tự sinh từ Tab Chính sách (Read-Only chống mâu thuẫn) */}
          <div className="sm:col-span-2 p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/80 dark:border-border space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-zinc-700 dark:text-foreground inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                Giờ mở cửa &amp; Nghỉ trưa (tự đồng bộ từ Tab Chính sách)
              </span>
              <button
                type="button"
                onClick={onGoToPoliciesTab}
                className="text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Chỉnh khung giờ</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-xs font-extrabold text-zinc-900 dark:text-foreground">
              {derivedOpeningHours}
            </div>
          </div>
        </div>

        {/* Lý do bắt buộc & Submit */}
        <div className="pt-3 border-t border-zinc-100 dark:border-border/60 space-y-2.5 text-xs">
          <label
            htmlFor="clinic-contact-reason"
            className="font-bold text-zinc-700 dark:text-foreground block"
          >
            Lý do cập nhật (bắt buộc ≥ 5 ký tự để ghi Audit Log) *
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CONTACT_REASON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setReason(preset);
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.reason;
                    return next;
                  });
                }}
                className="px-2.5 py-1 rounded-full bg-zinc-100 hover:bg-zinc-200 dark:bg-muted text-[11px] text-zinc-700 dark:text-muted-foreground cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            ref={reasonRef}
            id="clinic-contact-reason"
            type="text"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (errors.reason) {
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.reason;
                  return next;
                });
              }
            }}
            placeholder="Nhập lý do cập nhật thông tin liên hệ phòng khám..."
            className={`w-full h-10 rounded-xl bg-zinc-50 dark:bg-muted border px-3.5 ${
              errors.reason
                ? "border-rose-500"
                : "border-zinc-200 dark:border-border"
            }`}
          />
          {errors.reason && (
            <p className="text-rose-600 dark:text-rose-400 font-semibold">
              {errors.reason}
            </p>
          )}

          <button
            type="submit"
            disabled={!hasChanges}
            className="w-full py-3 rounded-2xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>Cập nhật &amp; Đồng bộ toàn Website</span>
          </button>
        </div>
      </div>

      {/* Preview bên phải (5/12) */}
      <aside className="xl:col-span-5 space-y-4">
        <div className="p-6 rounded-3xl border border-[#8B2B3E]/40 bg-[#6B1F2E] text-[#FFF4E8] shadow-md space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#FF7F6B]">
            Xem trước hiển thị Website &amp; Chân trang
          </div>
          <h4 className="font-heading text-lg font-extrabold">
            {draft.clinicName || "Trung tâm Thú y & Spa Đa loài Animora"}
          </h4>
          <div className="space-y-2.5 text-xs text-[#FFF4E8]/90">
            <div className="flex items-start gap-2.5">
              <User className="w-4 h-4 shrink-0 mt-0.5 text-[#FF7F6B]" />
              <span>Liên hệ: <strong>{draft.contactPersonName}</strong></span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 shrink-0 text-[#FF7F6B]" />
              <span>Hotline CSKH: <strong>{formatVietnamHotlineDisplay(draft.hotline)}</strong></span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 shrink-0 text-[#FF7F6B]" />
              <span className="break-all">{draft.supportEmail}</span>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#FF7F6B]" />
              <span>{draft.clinicAddress}</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#FF7F6B]" />
              <span>{derivedOpeningHours}</span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card text-xs text-zinc-600 dark:text-muted-foreground space-y-1.5">
          <div className="font-bold text-zinc-900 dark:text-foreground">
            Các màn hình nhận đồng bộ tức thì
          </div>
          <ul className="list-disc pl-4 space-y-1">
            <li>Chân trang Website (Footer) &amp; Dải thông tin nhanh Trang chủ</li>
            <li>Trang Giới thiệu (About) &amp; Trợ lý tư vấn AI</li>
            <li>Cột tóm tắt Đặt lịch &amp; Tùy chọn Nhận hàng tại quầy Shop</li>
            <li>Tiêu đề Hóa đơn Quầy Lễ tân &amp; Bản in Sổ sức khỏe PDF</li>
          </ul>
        </div>
      </aside>
    </form>
  );
}
