"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarOff,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  getLeaveRequestTitle,
  isQuotaLimitedLeaveType,
  mapBackendReasonGroupToLeaveType,
} from "@/policies/expertPolicy";
import {
  RECEPTIONIST_SELF_LEAVE_TYPE_LABELS,
  evaluateReceptionistMonthlyLeaveQuota,
  getMinReceptionistLeaveDateIso,
  validateReceptionistRegularLeaveDate,
  type ReceptionistLeaveRequest,
  type ReceptionistLeaveType,
} from "@/data/receptionistOpsData";
import {
  cancelReceptionistLeaveApi,
  createReceptionistLeaveApi,
  fetchReceptionistLeavesApi,
  type ReceptionistLeaveRow,
} from "@/services/animora/receptionistApi";
import { useReceptionistActor } from "@/hooks/receptionist/useReceptionistActor";
import { getTodayLocalIso } from "@/data/serviceBookingData";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";

function mapLeaveRowToUi(
  row: ReceptionistLeaveRow,
  actorId: string,
  actorName: string,
  actorEmail: string
): ReceptionistLeaveRequest {
  const st = String(row.leave_status || "").toUpperCase();
  const status: ReceptionistLeaveRequest["status"] =
    st === "APPROVED"
      ? "approved"
      : st === "REJECTED" || st === "CANCELLED"
        ? "rejected"
        : "pending";
  return {
    id: String(row.leave_request_id),
    staffId: actorId,
    staffName: actorName,
    staffEmail: actorEmail,
    date: String(row.leave_date || "").slice(0, 10),
    reason: row.reason_detail || row.leave_reason_group || "Nghỉ phép cá nhân",
    leaveType: mapBackendReasonGroupToLeaveType(
      row.leave_category,
      row.leave_reason_group
    ),
    status,
    managerNote: row.review_note || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

export default function ReceptionistLeavePage() {
  const actor = useReceptionistActor();
  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const minAllowedDate = useMemo(
    () => getMinReceptionistLeaveDateIso(todayIso),
    [todayIso]
  );

  const [rawRows, setRawRows] = useState<ReceptionistLeaveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [date, setDate] = useState<string>(minAllowedDate);
  const [leaveType, setLeaveType] = useState<Exclude<ReceptionistLeaveType, "emergency">>("rotational");
  const [reason, setReason] = useState<string>("");

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchReceptionistLeavesApi();
      setRawRows(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách đơn xin nghỉ phép."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadLeaves();
    });
    return () => {
      cancelled = true;
    };
  }, [loadLeaves]);

  const myRequests = useMemo(() => {
    return rawRows
      .filter((r) => String(r.leave_status || "").toUpperCase() !== "CANCELLED")
      .map((r) => mapLeaveRowToUi(r, actor.actorId, actor.actorName, actor.actorEmail))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [rawRows, actor.actorId, actor.actorName, actor.actorEmail]);

  const targetMonthIso = date || todayIso;
  const quota = useMemo(
    () =>
      evaluateReceptionistMonthlyLeaveQuota(
        myRequests,
        actor.actorId,
        targetMonthIso
      ),
    [myRequests, actor.actorId, targetMonthIso]
  );

  const dateValidation = useMemo(
    () => validateReceptionistRegularLeaveDate(date, todayIso),
    [date, todayIso]
  );
  const isDuplicateDate = myRequests.some(
    (r) => r.date === date && r.status !== "rejected"
  );
  const usedPercent = Math.min(
    100,
    Math.round((quota.quotaUsedDays / quota.maxDays) * 100)
  );
  const isQuotaBlocked = isQuotaLimitedLeaveType(leaveType) && quota.isAtOrOverLimit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateValidation.valid) {
      toast.error(dateValidation.error || "Ngày nghỉ chưa hợp lệ.");
      return;
    }
    if (isQuotaBlocked) {
      toast.error(quota.warningMessage || "Đã hết quỹ nghỉ luân phiên trong tháng.");
      return;
    }
    setSubmitting(true);
    try {
      await createReceptionistLeaveApi({
        leaveDate: date,
        leaveReasonGroup:
          leaveType === "sick"
            ? "SICK"
            : leaveType === "unpaid"
              ? "UNPAID"
              : "ROTATIONAL",
        reasonDetail: reason.trim(),
      });
      toast.success(
        "Đã gửi đơn xin nghỉ phép tới Quản lý!"
      );
      setReason("");
      await loadLeaves();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể gửi đơn xin nghỉ phép."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (reqId: string) => {
    try {
      await cancelReceptionistLeaveApi(reqId);
      toast.success("Đã hủy đơn xin nghỉ phép.");
      await loadLeaves();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể hủy đơn.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <CalendarOff className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            Xin Nghỉ Phép (Lễ Tân)
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-muted-foreground mt-1">
            Gửi đơn nghỉ nguyên ngày lên Quản lý để theo dõi chấm công &amp; bố trí người trực quầy.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-muted text-xs font-semibold text-zinc-700 dark:text-zinc-300 w-fit">
            <span>Nhân sự:</span>
            <span className="font-bold text-zinc-900 dark:text-foreground">
              {actor.actorName}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadLeaves()}
            disabled={loading}
            className="p-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadLeaves()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Quota Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span className="font-semibold">Quỹ luân phiên tháng {quota.month}</span>
            <Clock className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
          </div>
          <div className="text-2xl font-extrabold text-zinc-900 dark:text-foreground">
            {quota.quotaUsedDays} / {quota.maxDays}{" "}
            <span className="text-xs font-semibold text-zinc-500">ngày</span>
          </div>
          <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-muted overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all ${
                quota.isAtOrOverLimit
                  ? "bg-rose-500"
                  : quota.quotaUsedDays === quota.maxDays - 1
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              }`}
              style={{ width: `${usedPercent}%` }}
            />
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Nghỉ ốm/K.lương: {quota.uncappedDays} ngày (không trừ quỹ) • Còn lại{" "}
            {quota.remainingDays} ngày
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs">
          <div className="text-xs font-semibold text-zinc-500">Đã duyệt</div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {quota.approvedDays}{" "}
            <span className="text-xs font-semibold text-zinc-500">ngày</span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">
            Đơn nghỉ đã được Quản lý xác nhận
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs">
          <div className="text-xs font-semibold text-zinc-500">Chờ duyệt</div>
          <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
            {quota.pendingDays}{" "}
            <span className="text-xs font-semibold text-zinc-500">ngày</span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">
            Đang chờ Quản lý phản hồi (có thể tự hủy)
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs">
          <div className="text-xs font-semibold text-zinc-500">
            Nghỉ gấp (QL tạo hộ)
          </div>
          <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            {quota.emergencyDays}{" "}
            <span className="text-xs font-semibold text-zinc-500">ngày</span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">
            Quản lý tạo hộ khi phát sinh gấp trong ngày
          </p>
        </div>
      </div>

      {/* Main 2-column layout: Form + History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs space-y-4 h-fit"
        >
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
              Tạo Đơn Xin Nghỉ Phép
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Chỉ áp dụng nghỉ nguyên ngày (Thứ 2 – Thứ 7).
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              Loại đơn nghỉ <span className="text-rose-500">*</span>
            </label>
            <select
              value={leaveType}
              onChange={(e) =>
                setLeaveType(e.target.value as Exclude<ReceptionistLeaveType, "emergency">)
              }
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-background text-sm font-medium"
            >
              {Object.entries(RECEPTIONIST_SELF_LEAVE_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              Ngày xin nghỉ (ngày trong tương lai, nguyên ngày)
            </label>
            <input
              type="date"
              value={date}
              min={minAllowedDate}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-background text-sm font-medium"
            />
            {!dateValidation.valid && dateValidation.error && (
              <p className="text-[11px] text-rose-600 font-semibold">
                {dateValidation.error}
              </p>
            )}
            {dateValidation.valid && isDuplicateDate && (
              <p className="text-[11px] text-rose-600 font-semibold">
                Bạn đã có đơn xin nghỉ phép cho ngày {formatDateDdMmYyyy(date)}.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              Lý do xin nghỉ <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              required
              placeholder="Tự viết lý do xin nghỉ của bạn..."
              className="w-full p-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-background text-sm resize-none"
            />
          </div>

          {isQuotaBlocked && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{quota.warningMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              submitting ||
              !dateValidation.valid ||
              isDuplicateDate ||
              isQuotaBlocked ||
              reason.trim().length < 4
            }
            className="w-full h-10 rounded-xl bg-[#6B1F2E] hover:bg-[#581825] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Gửi Đơn Xin Nghỉ Phép
          </button>
        </form>

        <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
              Lịch Sử Đơn Xin Nghỉ ({myRequests.length})
            </h2>
            <span className="text-xs text-zinc-400">
              Đồng bộ trực tiếp với SQL Server
            </span>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
              <span>Đang tải lịch sử nghỉ phép...</span>
            </div>
          ) : myRequests.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-400 border border-dashed border-zinc-200 dark:border-border rounded-xl">
              Chưa có đơn xin nghỉ phép nào.
            </div>
          ) : (
            <div className="space-y-3">
              {myRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-xl border border-zinc-200/80 dark:border-border bg-zinc-50/50 dark:bg-muted/20 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-zinc-900 dark:text-foreground">
                        {formatDateDdMmYyyy(req.date)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-zinc-200/70 dark:bg-muted text-zinc-700 dark:text-zinc-300">
                        {getLeaveRequestTitle(req.leaveType)}
                      </span>
                      {req.status === "pending" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          <Clock className="w-3 h-3" /> Chờ duyệt
                        </span>
                      )}
                      {req.status === "approved" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" /> Đã duyệt
                        </span>
                      )}
                      {req.status === "rejected" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                          <XCircle className="w-3 h-3" /> Từ chối
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-zinc-700 dark:text-zinc-300">
                      {req.reason}
                    </p>

                    {req.managerNote && (
                      <div className="text-xs text-zinc-600 dark:text-zinc-300 bg-white dark:bg-card border border-zinc-200/80 dark:border-border px-2.5 py-1.5 rounded-lg">
                        <span className="font-bold">Phản hồi Quản lý:</span>{" "}
                        {req.managerNote}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0">
                    {req.status === "pending" ? (
                      <button
                        type="button"
                        onClick={() => void handleCancel(req.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hủy đơn
                      </button>
                    ) : req.status === "approved" ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 italic">
                        <Lock className="w-3 h-3" /> Đã chốt lịch
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
