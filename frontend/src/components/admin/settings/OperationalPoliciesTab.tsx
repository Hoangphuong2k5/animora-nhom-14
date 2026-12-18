"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CalendarOff,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  RotateCcw,
  Save,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  batchUpdateAdminSettingsApi,
  fetchScheduleConflictsApi,
  type ScheduleConflictRow,
} from "@/services/animora/adminApi";
import {
  DEFAULT_POLICY_SETTINGS,
  POLICY_GROUP_META,
  POLICY_PARAMETER_SPECS,
  SYSTEM_SETTINGS_SYNC_EVENT,
  countCustomizedPolicyKeys,
  formatDerivedOpeningHoursVi,
  validatePolicySettings,
  type PolicyGroupId,
  type SystemPolicySettings,
  type SystemSettingsSnapshot,
} from "@/policies/systemSettingsPolicy";

interface OperationalPoliciesTabProps {
  settings: SystemSettingsSnapshot;
  actorName?: string;
  onSaved: (next: SystemSettingsSnapshot) => void;
}

type PolicyViewId = PolicyGroupId | "simulation";

const REASON_PRESETS = [
  "Điều chỉnh khung chính sách theo quyết định Ban giám đốc",
  "Cập nhật ngưỡng hủy lịch & ân hạn phù hợp mùa cao điểm",
  "Đồng bộ quy chuẩn vận hành phòng khám với lịch làm việc mới",
];

const GROUP_SHORT_TITLES: Record<PolicyGroupId, string> = {
  clinic: "Giờ làm việc & Nghỉ trưa",
  booking: "Đặt lịch, Hủy & Ân hạn",
  violation: "Vi phạm & Khóa Trả sau",
  leave: "Nghỉ phép & Bồi thường",
  inventory: "Kho & Gợi ý nhập hàng",
};

const GROUP_ICONS: Record<PolicyGroupId, React.ComponentType<{ className?: string }>> = {
  clinic: Clock,
  booking: CalendarClock,
  violation: ShieldAlert,
  leave: CalendarOff,
  inventory: Package,
};

function formatDefaultBadge(val: string | number, unit: string, inputType: "time" | "number") {
  if (inputType === "time") return String(val);
  return unit ? `${val} ${unit}` : String(val);
}

export function OperationalPoliciesTab({
  settings,
  actorName = "Quản trị viên (Admin)",
  onSaved,
}: OperationalPoliciesTabProps) {
  const [activeView, setActiveView] = useState<PolicyViewId>("clinic");
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState<SystemPolicySettings>(() => ({
    ...settings.policies,
  }));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conflictAcknowledged, setConflictAcknowledged] = useState(false);

  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [resetReason, setResetReason] = useState("");
  const [resetReasonError, setResetReasonError] = useState("");
  const [saving, setSaving] = useState(false);

  const fieldRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const reasonRef = useRef<HTMLInputElement | null>(null);

  const changedSpecs = useMemo(
    () =>
      POLICY_PARAMETER_SPECS.filter(
        (spec) => draft[spec.field] !== settings.policies[spec.field]
      ),
    [draft, settings.policies]
  );

  const [fetchedConflicts, setFetchedConflicts] = useState<ScheduleConflictRow[]>([]);

  const hoursChanged =
    draft.clinicWorkStartTime !== settings.policies.clinicWorkStartTime ||
    draft.clinicWorkEndTime !== settings.policies.clinicWorkEndTime ||
    draft.clinicLunchStartTime !== settings.policies.clinicLunchStartTime ||
    draft.clinicLunchEndTime !== settings.policies.clinicLunchEndTime;

  const scheduleConflicts = hoursChanged ? fetchedConflicts : [];

  useEffect(() => {
    if (!hoursChanged) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const rows = await fetchScheduleConflictsApi({
          workStart: draft.clinicWorkStartTime,
          workEnd: draft.clinicWorkEndTime,
          lunchStart: draft.clinicLunchStartTime,
          lunchEnd: draft.clinicLunchEndTime,
        });
        if (!cancelled) setFetchedConflicts(rows);
      } catch {
        if (!cancelled) setFetchedConflicts([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    hoursChanged,
    draft.clinicWorkStartTime,
    draft.clinicWorkEndTime,
    draft.clinicLunchStartTime,
    draft.clinicLunchEndTime,
  ]);

  const customizedCount = useMemo(
    () => countCustomizedPolicyKeys(draft),
    [draft]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const isSearching = normalizedSearch.length > 0;

  const visibleSpecs = useMemo(() => {
    if (isSearching) {
      return POLICY_PARAMETER_SPECS.filter((spec) => {
        const groupTitle = GROUP_SHORT_TITLES[spec.group].toLowerCase();
        return (
          spec.label.toLowerCase().includes(normalizedSearch) ||
          spec.description.toLowerCase().includes(normalizedSearch) ||
          groupTitle.includes(normalizedSearch)
        );
      });
    }
    if (activeView === "simulation") return [];
    return POLICY_PARAMETER_SPECS.filter((spec) => spec.group === activeView);
  }, [activeView, isSearching, normalizedSearch]);

  const activeGroupMeta = useMemo(
    () => POLICY_GROUP_META.find((g) => g.id === activeView) || null,
    [activeView]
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

  const handleDiscardDraft = () => {
    setDraft({ ...settings.policies });
    setErrors({});
    setReason("");
    setConflictAcknowledged(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (changedSpecs.length === 0) {
      toast.info("Chưa có tham số chính sách nào thay đổi.");
      return;
    }

    const validation = validatePolicySettings(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      if (validation.firstErrorField) {
        const matchedSpec = POLICY_PARAMETER_SPECS.find(
          (s) => s.field === validation.firstErrorField
        );
        if (matchedSpec) {
          setSearchQuery("");
          setActiveView(matchedSpec.group);
        }
        window.setTimeout(() => {
          const el = fieldRefs.current[validation.firstErrorField!];
          el?.scrollIntoView({ behavior: "smooth", block: "center" });
          el?.focus();
        }, 60);
      }
      toast.error(validation.firstErrorMessage || "Vui lòng kiểm tra lại giá trị tham số.");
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

    if (scheduleConflicts.length > 0 && !conflictAcknowledged) {
      toast.error(
        `Có ${scheduleConflicts.length} lịch hẹn tương lai xung đột khung giờ mới. Vui lòng tích xác nhận điều phối trước khi lưu.`
      );
      return;
    }

    setSaving(true);
    try {
      await batchUpdateAdminSettingsApi({
        items: changedSpecs.map((spec) => ({
          settingKey: spec.sqlKey,
          settingValue: String(draft[spec.field]),
        })),
        reason: cleanReason,
      });

      const nowIso = new Date().toISOString();
      const nextSnapshot: SystemSettingsSnapshot = {
        ...settings,
        policies: { ...draft },
        updatedAt: nowIso,
        updatedBy: actorName,
      };
      window.dispatchEvent(new Event(SYSTEM_SETTINGS_SYNC_EVENT));
      setReason("");
      setErrors({});
      setConflictAcknowledged(false);
      onSaved(nextSnapshot);
      toast.success(
        `Đã lưu ${changedSpecs.length} tham số chính sách & ghi Audit Log!`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật chính sách vào máy chủ."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmResetDefaults = async () => {
    const clean = resetReason.trim();
    if (clean.length < 5) {
      setResetReasonError("Vui lòng nhập lý do khôi phục mặc định (tối thiểu 5 ký tự).");
      return;
    }
    setSaving(true);
    try {
      await batchUpdateAdminSettingsApi({
        items: POLICY_PARAMETER_SPECS.map((spec) => ({
          settingKey: spec.sqlKey,
          settingValue: String(DEFAULT_POLICY_SETTINGS[spec.field]),
        })),
        reason: clean,
      });
      const nowIso = new Date().toISOString();
      const nextSnapshot: SystemSettingsSnapshot = {
        ...settings,
        policies: { ...DEFAULT_POLICY_SETTINGS },
        updatedAt: nowIso,
        updatedBy: actorName,
      };
      window.dispatchEvent(new Event(SYSTEM_SETTINGS_SYNC_EVENT));
      setDraft({ ...DEFAULT_POLICY_SETTINGS });
      setErrors({});
      setResetReason("");
      setResetReasonError("");
      setIsResetDialogOpen(false);
      onSaved(nextSnapshot);
      toast.success("Đã khôi phục toàn bộ 23 tham số chính sách về giá trị mặc định!");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể khôi phục tham số chính sách."
      );
    } finally {
      setSaving(false);
    }
  };

  const refundPct = Math.max(0, 100 - (Number(draft.lateCancelFeePct) || 0));

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-[256px_minmax(0,1fr)] gap-4 items-start">
        {/* Cột trái: Điều hướng 5 nhóm chính sách + Bảng mô phỏng */}
        <aside className="space-y-3 lg:sticky lg:top-20">
          <div className="p-2 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs">
            <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
              {POLICY_GROUP_META.map((group) => {
                const Icon = GROUP_ICONS[group.id];
                const groupSpecs = POLICY_PARAMETER_SPECS.filter(
                  (s) => s.group === group.id
                );
                const groupDirtyCount = groupSpecs.filter(
                  (s) => draft[s.field] !== settings.policies[s.field]
                ).length;
                const groupCustomCount = groupSpecs.filter(
                  (s) => draft[s.field] !== DEFAULT_POLICY_SETTINGS[s.field]
                ).length;
                const isSelected = !isSearching && activeView === group.id;

                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setActiveView(group.id);
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap lg:whitespace-normal text-left shrink-0 lg:w-full ${
                      isSelected
                        ? "bg-[#6B1F2E] text-white dark:bg-primary dark:text-primary-foreground shadow-xs"
                        : "text-zinc-700 dark:text-foreground/85 hover:bg-zinc-100/90 dark:hover:bg-muted/70"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isSelected
                            ? "text-white dark:text-primary-foreground"
                            : "text-[#6B1F2E] dark:text-[#FF7F6B]"
                        }`}
                      />
                      <span className="truncate">{GROUP_SHORT_TITLES[group.id]}</span>
                    </span>

                    <span className="flex items-center gap-1 shrink-0">
                      {groupDirtyCount > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            isSelected
                              ? "bg-white/20 text-white"
                              : "bg-[#6B1F2E]/12 text-[#6B1F2E] dark:bg-[#FF7F6B]/20 dark:text-[#FF7F6B]"
                          }`}
                        >
                          {groupDirtyCount} sửa
                        </span>
                      )}
                      {groupDirtyCount === 0 && groupCustomCount > 0 && (
                        <span
                          className="w-2 h-2 rounded-full bg-amber-500"
                          title={`${groupCustomCount} tham số tùy chỉnh`}
                        />
                      )}
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          isSelected ? "text-white/80" : "text-zinc-400"
                        }`}
                      >
                        {groupSpecs.length}
                      </span>
                    </span>
                  </button>
                );
              })}

              <div className="hidden lg:block my-1 border-t border-zinc-100 dark:border-border/70" />

              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setActiveView("simulation");
                }}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap lg:whitespace-normal text-left shrink-0 lg:w-full ${
                  !isSearching && activeView === "simulation"
                    ? "bg-[#6B1F2E] text-white dark:bg-primary dark:text-primary-foreground shadow-xs"
                    : "text-zinc-700 dark:text-foreground/85 hover:bg-zinc-100/90 dark:hover:bg-muted/70"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Scale
                    className={`w-4 h-4 shrink-0 ${
                      !isSearching && activeView === "simulation"
                        ? "text-white dark:text-primary-foreground"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  />
                  <span className="truncate">Mô phỏng hậu quả</span>
                </span>
              </button>
            </div>
          </div>

          {/* Ghi chú ngắn + Khôi phục mặc định */}
          <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-2.5 text-[11px]">
            <div className="flex items-start gap-2 text-zinc-600 dark:text-muted-foreground leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <span>
                Áp dụng cho <strong className="text-foreground">đơn mới</strong> (giữ nguyên đơn cũ).{" "}
                <strong className="text-foreground">Chủ Nhật nghỉ cố định</strong>, không hỗ trợ 24/7.
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setResetReason("");
                setResetReasonError("");
                setIsResetDialogOpen(true);
              }}
              disabled={customizedCount === 0}
              className="w-full h-8 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/60 hover:bg-zinc-100 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Khôi phục mặc định{customizedCount > 0 ? ` (${customizedCount})` : ""}</span>
            </button>
          </div>
        </aside>

        {/* Cột phải: Nội dung nhóm đang chọn + Thanh lưu ngay bên dưới */}
        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs overflow-hidden">
            {/* Header panel + Tìm kiếm nhanh 23 tham số */}
            <div className="px-5 py-4 border-b border-zinc-100 dark:border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-foreground">
                  {isSearching
                    ? `Kết quả tìm kiếm (${visibleSpecs.length} tham số)`
                    : activeView === "simulation"
                      ? "Bảng Mô Phỏng Hậu Quả Hủy Lịch, Không Đến & Ngoại Lệ"
                      : activeGroupMeta?.title}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
                  {isSearching
                    ? `Đang lọc trên toàn bộ ${POLICY_PARAMETER_SPECS.length} tham số chính sách vận hành.`
                    : activeView === "simulation"
                      ? "Tự động cập nhật trực tiếp theo thông số bạn đang cấu hình · Hoàn tiền về phương thức ban đầu."
                      : activeGroupMeta?.subtitle}
                </p>
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm nhanh chính sách..."
                  className="w-full h-9 pl-8 pr-7 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-muted/60 text-zinc-900 dark:text-foreground placeholder:text-zinc-400 focus:bg-white dark:focus:bg-card focus:outline-none focus:border-[#6B1F2E] focus:ring-2 focus:ring-[#6B1F2E]/15 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-foreground cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Banner tóm tắt lịch hoạt động khi ở nhóm Giờ làm việc */}
            {!isSearching && activeView === "clinic" && (
              <div className="px-5 py-2.5 bg-zinc-50/80 dark:bg-muted/30 border-b border-zinc-100 dark:border-border/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-zinc-700 dark:text-foreground font-semibold">
                  <Clock className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
                  <span>{formatDerivedOpeningHoursVi(draft)}</span>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[11px] font-bold whitespace-nowrap">
                  <CalendarOff className="w-3 h-3" />
                  Nghỉ CN cố định
                </span>
              </div>
            )}

            {/* Nội dung: Bảng mô phỏng hoặc Danh sách dòng cài đặt gọn */}
            {!isSearching && activeView === "simulation" ? (
              <div className="p-5 space-y-3">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    Khóa Trả sau: {draft.violationLockThresholdCount} lỗi / {draft.violationWindowDays} ngày · Tự mở khóa sau {draft.violationUnlockPrepaidCount} ca trả trước
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-border text-[11px] uppercase tracking-wider text-zinc-500">
                        <th className="py-2.5 pr-3 font-bold">Tình huống</th>
                        <th className="py-2.5 px-3 font-bold">Đơn Trả trước (đã thanh toán)</th>
                        <th className="py-2.5 pl-3 font-bold">Đơn Trả sau (tại quầy)</th>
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
              </div>
            ) : visibleSpecs.length === 0 ? (
              <div className="py-12 px-5 text-center text-xs text-zinc-500">
                Không tìm thấy chính sách nào khớp với từ khóa &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-border/60">
                {visibleSpecs.map((spec) => {
                  const isDirty = draft[spec.field] !== settings.policies[spec.field];
                  const isCustom =
                    draft[spec.field] !== DEFAULT_POLICY_SETTINGS[spec.field];
                  const errMsg = errors[spec.field];

                  return (
                    <div
                      key={spec.sqlKey}
                      className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        errMsg
                          ? "bg-rose-50/50 dark:bg-rose-950/20"
                          : isDirty
                            ? "bg-[#6B1F2E]/[0.03] dark:bg-[#FF7F6B]/[0.06]"
                            : "hover:bg-zinc-50/70 dark:hover:bg-muted/20"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            htmlFor={`policy-${spec.field}`}
                            className="text-[13px] font-bold text-zinc-900 dark:text-foreground cursor-pointer"
                          >
                            {spec.label}
                          </label>
                          {isSearching && (
                            <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-muted text-zinc-500 dark:text-muted-foreground text-[10px] font-semibold">
                              {GROUP_SHORT_TITLES[spec.group]}
                            </span>
                          )}
                          {isDirty ? (
                            <span className="px-1.5 py-0.5 rounded-md bg-[#6B1F2E]/12 dark:bg-[#FF7F6B]/20 text-[#6B1F2E] dark:text-[#FF7F6B] text-[10px] font-bold">
                              Chưa lưu
                            </span>
                          ) : isCustom ? (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              Tùy chỉnh
                            </span>
                          ) : null}
                          <span className="text-[11px] text-zinc-400 dark:text-muted-foreground">
                            · Mặc định: {formatDefaultBadge(spec.defaultValue, spec.unit, spec.inputType)}
                          </span>
                        </div>

                        {errMsg ? (
                          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                            {errMsg}
                          </p>
                        ) : (
                          <p className="text-xs text-zinc-500 dark:text-muted-foreground leading-relaxed">
                            {spec.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1.5 shrink-0 sm:pl-4">
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() =>
                              updateField(spec.field, DEFAULT_POLICY_SETTINGS[spec.field])
                            }
                            title={`Đưa về mặc định (${formatDefaultBadge(spec.defaultValue, spec.unit, spec.inputType)})`}
                            className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-100 dark:hover:bg-muted text-zinc-500 hover:text-foreground inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <div
                          className={`relative flex items-center ${
                            spec.inputType === "time" ? "w-[116px]" : "w-[96px]"
                          }`}
                        >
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
                            className={`w-full h-9 rounded-xl bg-zinc-50/80 dark:bg-muted/60 border px-2.5 text-xs font-extrabold tabular-nums text-zinc-900 dark:text-foreground focus:bg-white dark:focus:bg-card focus:outline-none focus:ring-2 transition-colors ${
                              errMsg
                                ? "border-rose-500 focus:ring-rose-500/25"
                                : isDirty
                                  ? "border-[#6B1F2E]/50 dark:border-[#FF7F6B]/50 focus:ring-[#6B1F2E]/20"
                                  : "border-zinc-200 dark:border-border focus:border-[#6B1F2E] focus:ring-[#6B1F2E]/15"
                            } ${spec.inputType === "number" ? "pr-11 text-right" : ""}`}
                          />
                          {spec.inputType === "number" && (
                            <span className="absolute right-2.5 text-[11px] font-semibold text-zinc-400 pointer-events-none">
                              {spec.unit}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Guard xung đột khung giờ với lịch hẹn sống (BR-SET-07 / EC-SET-06) */}
          {scheduleConflicts.length > 0 && (
            <div className="p-4 rounded-2xl border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 space-y-3">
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

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white/80 dark:bg-card/80 border border-amber-500/30 text-xs font-bold text-zinc-800 dark:text-foreground cursor-pointer">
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

          {/* Thanh Lưu & Lý do Audit Log (luôn nằm gọn ngay dưới panel) */}
          {changedSpecs.length === 0 ? (
            <div className="px-4 py-3 rounded-2xl border border-zinc-200/80 dark:border-border bg-white/80 dark:bg-card/80 flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-muted-foreground">
              <span className="inline-flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>
                  Tất cả {POLICY_PARAMETER_SPECS.length} tham số chính sách đang đồng bộ trực tiếp với SQL Server.
                </span>
              </span>
              <span className="text-[11px] hidden sm:inline">
                Chỉnh bất kỳ tham số nào để mở thanh lưu
              </span>
            </div>
          ) : (
            <div className="p-4 rounded-2xl border border-[#6B1F2E]/30 dark:border-[#FF7F6B]/35 bg-white dark:bg-card shadow-md space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] font-extrabold">
                    {changedSpecs.length} tham số đã sửa
                  </span>
                  <span className="text-zinc-500 dark:text-muted-foreground truncate max-w-[360px]">
                    {changedSpecs.map((s) => s.label).join(", ")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="text-xs font-bold text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition-colors"
                >
                  Hoàn tác nháp
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {REASON_PRESETS.map((preset) => {
                  const isActivePreset = reason.trim() === preset;
                  return (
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
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                        isActivePreset
                          ? "bg-[#6B1F2E]/10 border-[#6B1F2E]/40 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:border-[#FF7F6B]/45 dark:text-[#FF7F6B] font-semibold"
                          : "bg-zinc-50 dark:bg-muted/60 border-zinc-200 dark:border-border text-zinc-600 dark:text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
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
                  placeholder="Chọn nhanh lý do phía trên hoặc nhập lý do cập nhật (≥ 5 ký tự)..."
                  className={`flex-1 h-10 rounded-xl bg-zinc-50 dark:bg-muted border px-3.5 text-xs focus:bg-white dark:focus:bg-card focus:outline-none focus:ring-2 ${
                    errors.reason
                      ? "border-rose-500 focus:ring-rose-500/25"
                      : "border-zinc-200 dark:border-border focus:border-[#6B1F2E] focus:ring-[#6B1F2E]/15"
                  }`}
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm cursor-pointer disabled:opacity-55 transition-colors"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {saving
                      ? "Đang lưu..."
                      : `Lưu & Đồng bộ (${changedSpecs.length})`}
                  </span>
                </button>
              </div>

              {errors.reason && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {errors.reason}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Dialog xác nhận khôi phục mặc định chuẩn */}
      <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6">
          <DialogHeader className="pr-6">
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Khôi phục {POLICY_PARAMETER_SPECS.length} tham số mặc định chuẩn?</span>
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
                disabled={saving}
                onClick={handleConfirmResetDefaults}
                className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold cursor-pointer disabled:opacity-55"
              >
                {saving ? "Đang khôi phục..." : "Xác nhận khôi phục"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </form>
  );
}
