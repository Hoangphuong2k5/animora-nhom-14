"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CalendarOff,
  CheckCircle2,
  Clock,
  Lock,
  Send,
  Trash2,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  RECEPTIONIST_SYNC_EVENT,
  cancelReceptionistLeaveRequest,
  evaluateReceptionistMonthlyLeaveQuota,
  getMinReceptionistLeaveDateIso,
  markAllReceptionistNotificationsRead,
  readReceptionistLeaveRequests,
  readReceptionistNotifications,
  submitReceptionistLeaveRequest,
  validateReceptionistRegularLeaveDate,
  type ReceptionistLeaveRequest,
  type ReceptionistNotification,
} from "@/data/receptionistOpsData";
import { useReceptionistActor } from "@/hooks/receptionist/useReceptionistActor";
import { getTodayLocalIso } from "@/data/serviceBookingData";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";

export default function ReceptionistLeavePage() {
  const actor = useReceptionistActor();
  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const minAllowedDate = useMemo(
    () => getMinReceptionistLeaveDateIso(todayIso),
    [todayIso]
  );

  const [requests, setRequests] = useState<ReceptionistLeaveRequest[]>(() =>
    typeof window !== "undefined" ? readReceptionistLeaveRequests() : []
  );
  const [notifications, setNotifications] = useState<ReceptionistNotification[]>(() =>
    typeof window !== "undefined" ? readReceptionistNotifications(actor.actorId) : []
  );
  const [date, setDate] = useState<string>(minAllowedDate);
  const [reason, setReason] = useState<string>("");

  const reload = useCallback(() => {
    setRequests(readReceptionistLeaveRequests());
    setNotifications(readReceptionistNotifications(actor.actorId));
  }, [actor.actorId]);

  const unreadCount = notifications.filter((n) => n.unread).length;

  useEffect(() => {
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, reload);
      window.removeEventListener("storage", reload);
    };
  }, [reload]);

  const myRequests = useMemo(
    () =>
      requests
        .filter((r) => r.staffId === actor.actorId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [requests, actor.actorId]
  );

  const targetMonthIso = date || todayIso;
  const quota = useMemo(
    () =>
      evaluateReceptionistMonthlyLeaveQuota(
        requests,
        actor.actorId,
        targetMonthIso
      ),
    [requests, actor.actorId, targetMonthIso]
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
    Math.round((quota.usedDays / quota.maxDays) * 100)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitReceptionistLeaveRequest({
      staffId: actor.actorId,
      staffName: actor.actorName,
      staffEmail: actor.actorEmail,
      date,
      reason,
      referenceDateIso: todayIso,
    });
    if (!res.ok) {
      toast.error(res.error || "Không thể gửi đơn xin nghỉ phép.");
      return;
    }
    toast.success(
      res.request?.exceedsMonthlyLeaveLimit
        ? "Đã gửi đơn xin nghỉ phép (gắn cờ Vượt hạn mức — Nghỉ không lương) tới Quản lý."
        : "Đã gửi đơn xin nghỉ phép tới Quản lý (không ảnh hưởng lịch hẹn khách hàng)."
    );
    setReason("");
    reload();
  };

  const handleCancel = (reqId: string) => {
    const res = cancelReceptionistLeaveRequest(reqId, {
      id: actor.actorId,
      name: actor.actorName,
    });
    if (!res.ok) {
      toast.error(res.error || "Không thể hủy đơn.");
      return;
    }
    toast.success("Đã hủy đơn xin nghỉ phép.");
    reload();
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
            Gửi đơn nghỉ nguyên ngày lên Quản lý để theo dõi chấm công &amp; bố
            trí người trực quầy.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-muted text-xs font-semibold text-zinc-700 dark:text-zinc-300 w-fit">
          <span>Nhân sự:</span>
          <span className="font-bold text-zinc-900 dark:text-foreground">
            {actor.actorName}
          </span>
        </div>
      </div>

      {/* Thông báo 2 chiều từ Quản lý (BR-STF-03 / Câu 6 Option C) */}
      {notifications.length > 0 && (
        <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-900 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 font-bold text-sky-900 dark:text-sky-200">
              <Bell className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>
                Thông báo phản hồi từ Quản lý ({notifications.length}
                {unreadCount > 0 ? ` • ${unreadCount} chưa đọc` : ""})
              </span>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  markAllReceptionistNotificationsRead(actor.actorId);
                  reload();
                }}
                className="text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
              >
                Đánh dấu đã đọc
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {notifications.slice(0, 3).map((n) => (
              <div
                key={n.id}
                className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
                  n.unread
                    ? "bg-white dark:bg-card border-sky-300 dark:border-sky-800"
                    : "bg-white/60 dark:bg-card/60 border-zinc-200/70 dark:border-border"
                }`}
              >
                <div className="font-bold text-zinc-900 dark:text-foreground">
                  {n.title}
                </div>
                <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
                  {n.body}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quota Summary Cards (4 nhóm khớp 100% v1.5) */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span className="font-semibold">Quỹ nghỉ tháng {quota.month}</span>
            <Clock className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
          </div>
          <div className="text-2xl font-extrabold text-zinc-900 dark:text-foreground">
            {quota.usedDays} / {quota.maxDays}{" "}
            <span className="text-xs font-semibold text-zinc-500">ngày</span>
          </div>
          <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-muted overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all ${
                quota.isAtOrOverLimit
                  ? "bg-rose-500"
                  : quota.usedDays === quota.maxDays - 1
                  ? "bg-amber-500"
                  : "bg-emerald-500"
              }`}
              style={{ width: `${usedPercent}%` }}
            />
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Đã duyệt {quota.approvedDays} • Chờ duyệt {quota.pendingDays} • Còn
            lại {quota.remainingDays} ngày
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
        {/* Submit Leave Form */}
        <form
          onSubmit={handleSubmit}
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
              placeholder="Tự viết lý do xin nghỉ của bạn (ví dụ: Bận việc gia đình, khám sức khỏe, có việc cá nhân...)"
              className="w-full p-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-background text-sm resize-none"
            />
          </div>

          {quota.exceedsOnNewRequest && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{quota.warningMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              !dateValidation.valid || isDuplicateDate || reason.trim().length < 4
            }
            className="w-full h-10 rounded-xl bg-[#6B1F2E] hover:bg-[#581825] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Gửi Đơn Xin Nghỉ Phép
          </button>
        </form>

        {/* Request History Table */}
        <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-card border border-zinc-200/80 dark:border-border shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
              Lịch Sử Đơn Xin Nghỉ ({myRequests.length})
            </h2>
            <span className="text-xs text-zinc-400">
              Đồng bộ 2 chiều với Quản lý
            </span>
          </div>

          {myRequests.length === 0 ? (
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
                        {req.leaveType === "emergency"
                          ? "Nghỉ gấp (QL tạo hộ)"
                          : "Nghỉ cả ngày"}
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

                    {req.coverStaffName && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <UserCheck className="w-3.5 h-3.5" />
                        Người trực quầy thay thế: {req.coverStaffName}
                      </div>
                    )}

                    {req.exceedsMonthlyLeaveLimit && (
                      <div className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Vượt quỹ 4 ngày/tháng (Nghỉ không lương)
                      </div>
                    )}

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
                        onClick={() => handleCancel(req.id)}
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
