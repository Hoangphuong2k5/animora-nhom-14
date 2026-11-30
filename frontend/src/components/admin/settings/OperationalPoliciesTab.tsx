"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarOff,
  Clock,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { loadReceptionistBookings } from "@/data/receptionistOpsData";
import type { Booking } from "@/types";
import {
  DEFAULT_POLICY_SETTINGS,
  POLICY_GROUP_META,
  POLICY_PARAMETER_SPECS,
  appendSystemSettingsAuditLog,
  countCustomizedPolicyKeys,
  detectScheduleConflictWithSettings,
  formatDerivedOpeningHoursVi,
  saveLiveSystemSettings,
  validatePolicySettings,
  type SystemPolicySettings,
  type SystemSettingsSnapshot,
} from "@/utils/systemSettingsPolicy";

interface OperationalPoliciesTabProps {
  settings: SystemSettingsSnapshot;
  actorName?: string;
  onSaved: (next: SystemSettingsSnapshot) => void;
}

const REASON_PRESETS = [
  "Điều chỉnh khung chính sách theo quyết định Ban giám đốc",
  "Cập nhật ngưỡng hủy lịch & ân hạn phù hợp lưu lượng mùa cao điểm",
  "Đồng bộ quy chuẩn vận hành phòng khám với lịch làm việc mới",
];

export function OperationalPoliciesTab({
  settings,
  actorName = "Quản trị viên (Admin)",
  onSaved,
}: OperationalPoliciesTabProps) {
  const [draft, setDraft] = useState<SystemPolicySettings>(() => ({
    ...settings.policies,
  }));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conflictAcknowledged, setConflictAcknowledged] = useState(false);

  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [resetReason, setResetReason] = useState("");
  const [resetReasonError, setResetReasonError] = useState("");

  const fieldRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const reasonRef = useRef<HTMLInputElement | null>(null);

  const changedSpecs = useMemo(
    () =>
      POLICY_PARAMETER_SPECS.filter(
        (spec) => draft[spec.field] !== settings.policies[spec.field]
      ),
    [draft, settings.policies]
  );

  const isScheduleChanged =
    draft.clinicWorkStartTime !== settings.policies.clinicWorkStartTime ||
    draft.clinicWorkEndTime !== settings.policies.clinicWorkEndTime ||
    draft.clinicLunchStartTime !== settings.policies.clinicLunchStartTime ||
    draft.clinicLunchEndTime !== settings.policies.clinicLunchEndTime;

  const scheduleConflicts = useMemo(() => {
    if (!isScheduleChanged || typeof window === "undefined") return [];
    const liveBookings = loadReceptionistBookings() as unknown as Booking[];
    return detectScheduleConflictWithSettings(draft, liveBookings);
  }, [draft, isScheduleChanged]);

  const customizedCount = useMemo(
    () => countCustomizedPolicyKeys(draft),
    [draft]
  );

  const updateField = (
    field: keyof SystemPolicySettings,
    value: string | number
  ) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (
      field === "clinicWorkStartTime" ||
      field === "clinicWorkEndTime" ||
      field === "clinicLunchStartTime" ||
      field === "clinicLunchEndTime"
    ) {
      setConflictAcknowledged(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    if (changedSpecs.length === 0) {
      toast.info("Chưa có tham số chính sách nào thay đổi.");
      return;
    }

    const validation = validatePolicySettings(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      if (validation.firstErrorField) {
        const el = fieldRefs.current[validation.firstErrorField];
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus();
      }
      toast.error(validation.firstErrorMessage || "Vui lòng kiểm tra lại giá trị tham số.");
      return;
    }

    if (scheduleConflicts.length > 0 && !conflictAcknowledged) {
      toast.error(
        `Phát hiện ${scheduleConflicts.length} lịch hẹn tương lai xung đột khung giờ mới. Vui lòng tích xác nhận đã thông báo QL/LT điều phối trước khi lưu.`
      );
      return;
    }

    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      setErrors({
        reason: "Vui lòng nhập lý do điều chỉnh chính sách (tối thiểu 5 ký tự) để ghi Audit Log.",
      });
      reasonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      reasonRef.current?.focus();
      toast.error("Bắt buộc nhập lý do điều chỉnh tối thiểu 5 ký tự.");
      return;
    }

    const beforeParts = changedSpecs.map(
      (s) => `${s.sqlKey}=${settings.policies[s.field]}`
    );
    const afterParts = changedSpecs.map((s) => `${s.sqlKey}=${draft[s.field]}`);

    const nowIso = new Date().toISOString();
    const nextSnapshot = saveLiveSystemSettings({
      ...settings,
      policies: { ...draft },
      updatedAt: nowIso,
      updatedBy: actorName,
    });

    appendSystemSettingsAuditLog({
      group: "operational_policy",
      actionLabel: `Cập nhật ${changedSpecs.length} tham số chính sách vận hành`,
      actorName,
      targetKey:
        changedSpecs.length === 1
          ? changedSpecs[0].sqlKey
          : `dbo.system_settings (${changedSpecs.length} keys)`,
      beforeState: beforeParts.join(" · "),
      afterState: afterParts.join(" · "),
      reason:
        scheduleConflicts.length > 0
          ? `${cleanReason} [Đã xác nhận phối hợp điều phối ${scheduleConflicts.length} lịch hẹn xung đột]`
          : cleanReason,
      createdAt: nowIso,
    });

    setReason("");
    setErrors({});
    setConflictAcknowledged(false);
    onSaved(nextSnapshot);
    toast.success(
      `Đã lưu ${changedSpecs.length} tham số chính sách, đồng bộ toàn hệ thống & ghi Audit Log!`
    );
  };

  const handleConfirmResetDefaults = () => {
    const clean = resetReason.trim();
    if (clean.length < 5) {
      setResetReasonError("Vui lòng nhập lý do khôi phục mặc định (tối thiểu 5 ký tự).");
      return;
    }
    const nowIso = new Date().toISOString();
    const nextSnapshot = saveLiveSystemSettings({
      ...settings,
      policies: { ...DEFAULT_POLICY_SETTINGS },
      updatedAt: nowIso,
      updatedBy: actorName,
    });
    appendSystemSettingsAuditLog({
      group: "operational_policy",
      actionLabel: "Khôi phục 19 tham số chính sách về chuẩn mặc định",
      actorName,
      targetKey: "dbo.system_settings (reset)",
      beforeState: `${countCustomizedPolicyKeys(settings.policies)} tham số đang tùy chỉnh`,
      afterState: "Khôi phục đủ 19 tham số chuẩn phòng khám",
      reason: clean,
      createdAt: nowIso,
    });
    setDraft({ ...DEFAULT_POLICY_SETTINGS });
    setErrors({});
    setResetReason("");
    setResetReasonError("");
    setIsResetDialogOpen(false);
    onSaved(nextSnapshot);
    toast.success("Đã khôi phục toàn bộ 19 tham số chính sách về giá trị chuẩn mặc định!");
  };

  const refundPct = Math.max(0, 100 - (Number(draft.lateCancelFeePct) || 0));

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Banner nguyên tắc hiệu lực & khóa cứng Chủ Nhật */}
      <div className="p-4 rounded-3xl border border-indigo-500/25 bg-indigo-500/5 dark:bg-indigo-950/20 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0 text-xs space-y-1">
            <div className="font-bold text-zinc-900 dark:text-foreground">
              Quản trị tập trung 19 tham số nghiệp vụ chuẩn (đồng bộ realtime toàn hệ sinh thái)
            </div>
            <p className="text-zinc-600 dark:text-muted-foreground leading-relaxed">
              Thay đổi áp dụng cho <strong>đơn đặt mới &amp; lượt xử lý tiếp theo</strong> (bảo toàn 100% kết quả đơn cũ đã hoàn tất/hủy).{" "}
              <strong className="text-zinc-900 dark:text-foreground">Chủ Nhật khóa nghỉ cố định</strong> — không hỗ trợ lưu trú hay cấp cứu 24/7.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setResetReason("");
              setResetReasonError("");
              setIsResetDialogOpen(true);
            }}
            disabled={customizedCount === 0}
            className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Khôi phục mặc định</span>
          </button>
        </div>
      </div>

      {/* 4 Nhóm 19 tham số nghiệp vụ */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {POLICY_GROUP_META.map((group) => {
          const groupSpecs = POLICY_PARAMETER_SPECS.filter(
            (s) => s.group === group.id
          );
          return (
            <section
              key={group.id}
              className="p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4"
            >
              <div className="space-y-0.5 pb-3 border-b border-zinc-100 dark:border-border/60">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-foreground">
                  {group.title}
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                  {group.subtitle}
                </p>
              </div>

              {group.id === "clinic" && (
                <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/70 dark:border-border flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-zinc-700 dark:text-foreground font-semibold">
                    <Clock className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
                    <span>{formatDerivedOpeningHoursVi(draft)}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[10px] font-bold whitespace-nowrap shrink-0">
                    <CalendarOff className="w-3 h-3" />
                    Nghỉ CN cố định
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {groupSpecs.map((spec) => {
                  const isCustom =
                    draft[spec.field] !== DEFAULT_POLICY_SETTINGS[spec.field];
                  const errMsg = errors[spec.field];
                  return (
                    <div
                      key={spec.sqlKey}
                      className={`p-3 rounded-2xl border space-y-2 transition-colors ${
                        errMsg
                          ? "border-rose-500 bg-rose-50/40 dark:bg-rose-950/20"
                          : isCustom
                            ? "border-amber-500/40 bg-amber-50/30 dark:bg-amber-950/10"
                            : "border-zinc-200/70 dark:border-border/70 bg-zinc-50/50 dark:bg-muted/25"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label
                          htmlFor={`policy-${spec.field}`}
                          className="text-xs font-bold text-zinc-800 dark:text-foreground leading-snug"
                        >
                          {spec.label}
                        </label>
                        {isCustom && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold whitespace-nowrap shrink-0">
                            Tùy chỉnh
                          </span>
                        )}
                      </div>

                      <div className="relative flex items-center">
                        <input
                          ref={(el) => {
                            fieldRefs.current[spec.field] = el;
                          }}
                          id={`policy-${spec.field}`}
                          type={spec.inputType}
                          min={spec.min}
                          max={spec.max}
                          step={spec.step}
                          value={draft[spec.field]}
                          onChange={(e) => {
                            if (spec.inputType === "time") {
                              updateField(spec.field, e.target.value);
                            } else {
                              const parsed = parseInt(e.target.value, 10);
                              updateField(
                                spec.field,
                                Number.isNaN(parsed) ? 0 : parsed
                              );
                            }
                          }}
                          className={`w-full h-9 rounded-xl bg-white dark:bg-card border px-3 text-xs font-extrabold tabular-nums focus:outline-none focus:ring-2 ${
                            errMsg
                              ? "border-rose-500 focus:ring-rose-500/30"
                              : "border-zinc-200 dark:border-border focus:ring-[#6B1F2E]/25 dark:focus:ring-[#FF7F6B]/25"
                          } ${spec.inputType === "number" ? "pr-12" : ""}`}
                        />
                        {spec.inputType === "number" && (
                          <span className="absolute right-3 text-[11px] font-semibold text-zinc-400 pointer-events-none">
                            {spec.unit}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500 dark:text-muted-foreground">
                        <code className="px-1.5 py-0.5 rounded bg-zinc-200/60 dark:bg-muted font-mono text-[10px]">
                          {spec.sqlKey}
                        </code>
                        <span>Mặc định: {spec.defaultValue}</span>
                      </div>

                      {errMsg ? (
                        <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          {errMsg}
                        </p>
                      ) : (
                        <p className="text-[11px] text-zinc-500 dark:text-muted-foreground leading-relaxed">
                          {spec.description}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Bảng mô phỏng hậu quả Hủy lịch & Không đến cập nhật trực tiếp theo tham số đang nhập */}
      <section className="p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Bảng Mô Phỏng Hậu Quả Hủy Lịch, Không Đến &amp; Ngoại Lệ (Cập nhật trực tiếp)</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Hoàn tiền trực tiếp về phương thức thanh toán ban đầu (PayOS / Chuyển khoản) — không dùng ví nội bộ.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold">
            Khóa Trả sau: {draft.violationLockThresholdCount} lỗi / {draft.violationWindowDays} ngày · Mở lại sau {draft.violationUnlockPrepaidCount} ca trả trước
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-border text-[11px] uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 pr-3 font-bold">Tình huống</th>
                <th className="py-2.5 px-3 font-bold">Đơn Trả trước (đã thanh toán)</th>
                <th className="py-2.5 pl-3 font-bold">Đơn Trả sau (tiền mặt tại quầy)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-border/60">
              <tr>
                <td className="py-3 pr-3 font-bold text-zinc-900 dark:text-foreground">
                  Hủy trước ≥ {draft.lateCancelThresholdHours} giờ
                </td>
                <td className="py-3 px-3 text-emerald-700 dark:text-emerald-400 font-semibold">
                  Hoàn 100% tiền đã trả · 0 vi phạm
                </td>
                <td className="py-3 pl-3 text-emerald-700 dark:text-emerald-400 font-semibold">
                  Miễn phí 0đ · 0 vi phạm
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-3 font-bold text-zinc-900 dark:text-foreground">
                  Hủy trong vòng &lt; {draft.lateCancelThresholdHours} giờ
                </td>
                <td className="py-3 px-3 text-amber-700 dark:text-amber-300 font-semibold">
                  Giữ {draft.lateCancelFeePct}% phí giữ chỗ, hoàn {refundPct}% · 0 vi phạm
                </td>
                <td className="py-3 pl-3 text-rose-600 dark:text-rose-400 font-semibold">
                  0đ · Ghi nhận +1 vi phạm
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-3 font-bold text-zinc-900 dark:text-foreground">
                  Không đến (quá {draft.checkinGraceMinutes} phút ân hạn)
                </td>
                <td className="py-3 px-3 text-rose-600 dark:text-rose-400 font-semibold">
                  Giữ 100% tiền đã thanh toán (trừ đơn làm ngay tại quầy)
                </td>
                <td className="py-3 pl-3 text-rose-600 dark:text-rose-400 font-semibold">
                  0đ · Ghi nhận +1 vi phạm (LT được hoàn tác có lý do)
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-3 font-bold text-zinc-900 dark:text-foreground">
                  Ngoại lệ: Từ chối giá cân mới / Nghỉ đột xuất
                </td>
                <td className="py-3 px-3 text-emerald-700 dark:text-emerald-400 font-semibold">
                  Hoàn 100% dòng dịch vụ đó · 0 vi phạm
                </td>
                <td className="py-3 pl-3 text-emerald-700 dark:text-emerald-400 font-semibold">
                  0đ · 0 vi phạm (hoặc giảm/Voucher {draft.leaveEmergencyCompensationPct}% khi nghỉ đột xuất)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Guard xung đột khung giờ với lịch hẹn sống (BR-SET-07 / EC-SET-06) */}
      {scheduleConflicts.length > 0 && (
        <div className="p-4 rounded-3xl border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 space-y-3">
          <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="text-xs space-y-1">
              <div className="font-bold text-sm">
                Cảnh báo xung đột khung giờ: Có {scheduleConflicts.length} lịch hẹn tương lai nằm ngoài khung giờ mới
              </div>
              <p className="opacity-90">
                Vui lòng phối hợp Quản lý / Lễ tân điều phối đổi giờ các lịch hẹn dưới đây trước hoặc ngay sau khi áp dụng khung giờ mới:
              </p>
              <ul className="list-disc pl-4 space-y-0.5 pt-1">
                {scheduleConflicts.slice(0, 5).map((c) => (
                  <li key={`${c.bookingCode}-${c.date}-${c.timeSlot}`}>
                    <strong>{c.bookingCode}</strong> ({c.date} lúc {c.timeSlot} · {c.customerName} / {c.petName}): {c.conflictReason}
                  </li>
                ))}
              </ul>
              {scheduleConflicts.length > 5 && (
                <p className="font-semibold">
                  ...và {scheduleConflicts.length - 5} lịch hẹn xung đột khác.
                </p>
              )}
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-white/80 dark:bg-card/80 border border-amber-500/30 text-xs font-bold text-zinc-800 dark:text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={conflictAcknowledged}
              onChange={(e) => setConflictAcknowledged(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#6B1F2E]"
            />
            <span>
              Tôi xác nhận đã thông báo Quản lý / Lễ tân để điều phối {scheduleConflicts.length} lịch hẹn xung đột nêu trên.
            </span>
          </label>
        </div>
      )}

      {/* Khối Lý do bắt buộc & Lưu thay đổi */}
      <div className="p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="policy-change-reason"
            className="text-xs font-bold text-zinc-700 dark:text-foreground"
          >
            Lý do cập nhật chính sách (bắt buộc ≥ 5 ký tự để ghi Audit Log) *
          </label>
          <span className="text-[11px] font-semibold text-zinc-500">
            {changedSpecs.length > 0
              ? `Đang có ${changedSpecs.length} tham số thay đổi chưa lưu`
              : "Chưa có thay đổi mới"}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {REASON_PRESETS.map((preset) => (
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
              className="px-2.5 py-1 rounded-full bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 text-[11px] font-medium text-zinc-700 dark:text-muted-foreground cursor-pointer transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            ref={reasonRef}
            id="policy-change-reason"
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
            placeholder="Nhập rõ lý do điều chỉnh tham số chính sách..."
            className={`flex-1 h-10 rounded-xl bg-zinc-50 dark:bg-muted border px-3.5 text-xs focus:outline-none focus:ring-2 ${
              errors.reason
                ? "border-rose-500 focus:ring-rose-500/30"
                : "border-zinc-200 dark:border-border focus:ring-[#6B1F2E]/25"
            }`}
          />
          <button
            type="submit"
            disabled={changedSpecs.length === 0}
            className="h-10 px-5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>Lưu &amp; Đồng bộ Chính sách</span>
          </button>
        </div>

        {errors.reason && (
          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {errors.reason}
          </p>
        )}
      </div>

      {/* Dialog xác nhận khôi phục mặc định chuẩn */}
      <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          <DialogHeader className="pr-6">
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Khôi phục 19 tham số mặc định chuẩn?</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Toàn bộ tham số tùy chỉnh sẽ trở về chuẩn vận hành ban đầu (08:00–17:00, nghỉ trưa 12:00–13:00, hủy &lt; 3h giữ 30%, khóa trả sau 2/90 ngày, quỹ nghỉ 4 ngày/tháng).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 mt-2 text-xs">
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Lý do khôi phục (tối thiểu 5 ký tự) *
              </label>
              <input
                type="text"
                value={resetReason}
                onChange={(e) => {
                  setResetReason(e.target.value);
                  setResetReasonError("");
                }}
                placeholder="VD: Đưa toàn bộ chính sách về quy chuẩn gốc sau đợt thử nghiệm..."
                className="w-full h-10 rounded-xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border px-3"
              />
              {resetReasonError && (
                <p className="text-rose-600 dark:text-rose-400 font-semibold mt-1">
                  {resetReasonError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsResetDialogOpen(false)}
                className="px-4 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmResetDefaults}
                className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold cursor-pointer"
              >
                Xác nhận khôi phục
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </form>
  );
}
