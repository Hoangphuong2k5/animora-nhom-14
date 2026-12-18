"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import {
  getAppointmentStartReadiness,
  getUnpaidWeightTopupRequirement,
} from "@/policies/expertPolicy";
import {
  AppointmentInlineActionForms,
  AppointmentInlineActionFormsProps,
} from "./AppointmentCareAndActionForms";

interface AppointmentDrawerFooterProps
  extends AppointmentInlineActionFormsProps {
  isPending: boolean;
  isUpcoming: boolean;
  isExamStarted: boolean;
  hasPendingCancelRequest: boolean;
  onConfirmAppointment: (apptId: string) => void;
  onStartAppointment: (apptId: string) => void;
  onRefreshPaymentStatus?: () => void;
}

export function AppointmentDrawerFooter({
  currentAppt,
  isVet,
  isPending,
  isUpcoming,
  isExamStarted,
  hasPendingCancelRequest,
  rejectMode,
  setRejectMode,
  rejectReason,
  setRejectReason,
  onRejectAppointment,
  completeMode,
  setCompleteMode,
  completionNote,
  setCompletionNote,
  petCondition,
  setPetCondition,
  followUpDate,
  onCompleteAppointment,
  onConfirmAppointment,
  onStartAppointment,
  onRefreshPaymentStatus,
  onClose,
}: AppointmentDrawerFooterProps) {
  const readiness = isUpcoming
    ? getAppointmentStartReadiness(currentAppt)
    : ({ ready: true } as const);
  const needsCheckIn = !readiness.ready && readiness.reason === "waiting_checkin";
  const pendingPrevItem =
    !readiness.ready && readiness.reason === "waiting_previous_item"
      ? readiness.pendingPrev
      : undefined;
  const topupReq = isExamStarted
    ? getUnpaidWeightTopupRequirement(currentAppt)
    : { blocked: false, balanceDue: 0, reasonText: "" };

  return (
    <div className="p-4 border-t border-zinc-200/80 dark:border-border bg-zinc-50/50 dark:bg-card/50 space-y-2 shrink-0">
      {/* If pending: Accept or Request Manager Reassignment (Nghỉ đột xuất) */}
      {isPending && !rejectMode && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onConfirmAppointment(currentAppt.id)}
            className="py-2.5 px-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer flex items-center justify-center gap-1"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isVet ? "Nhận lịch khám" : "Tiếp nhận ca"}</span>
          </button>
          <button
            type="button"
            disabled={hasPendingCancelRequest}
            onClick={() => setRejectMode(true)}
            className="py-2.5 px-2 rounded-xl text-xs font-bold bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-200/80 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {hasPendingCancelRequest ? "Đã gửi Quản lý" : "Báo Quản lý điều phối"}
            </span>
          </button>
        </div>
      )}

      {/* If upcoming: Start slot button (Chờ -> Đang làm) + Secondary Request Manager Reassignment */}
      {isUpcoming && !rejectMode && (
        <div className="space-y-2">
          {pendingPrevItem && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 text-[11px] font-medium text-amber-800 dark:text-amber-300">
              Đang chờ hoàn tất dịch vụ #{pendingPrevItem.sequenceOrder} (
              <strong>{pendingPrevItem.serviceName}</strong>) trước khi có thể bắt đầu ca này.
            </div>
          )}
          {!pendingPrevItem && needsCheckIn && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-800/70 text-[11px] font-semibold text-amber-900 dark:text-amber-200 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                Chưa check-in tại quầy — vui lòng yêu cầu Lễ tân check-in (và cân thực tế) trước khi bắt đầu ca.
              </span>
            </div>
          )}
          <button
            type="button"
            disabled={Boolean(pendingPrevItem) || needsCheckIn}
            title={
              needsCheckIn
                ? "Cần Lễ tân check-in tại quầy trước khi bắt đầu ca"
                : undefined
            }
            onClick={() => onStartAppointment(currentAppt.id)}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#6B1F2E] text-white hover:bg-[#521723] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-md shadow-[#6B1F2E]/20"
          >
            <Sparkles className="w-4 h-4 text-[#FF7F6B]" />
            <span>
              {isVet
                ? "Bắt đầu ca khám này"
                : "Bắt đầu thực hiện dịch vụ (Chờ → Đang làm)"}
            </span>
          </button>

          {!hasPendingCancelRequest && (
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setRejectMode(true)}
                className="py-2 px-2.5 rounded-xl text-[11px] font-bold border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5 text-amber-600" />
                <span>Báo Quản lý điều phối (Nghỉ đột xuất)</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* If in_progress: Role-aware Complete Slot button (Đang làm -> Xong) */}
      {isExamStarted && !completeMode && (
        <div className="space-y-2">
          {topupReq.blocked && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200 space-y-1.5">
              <div className="flex items-start gap-1.5 font-bold">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{topupReq.reasonText}</span>
              </div>
              {onRefreshPaymentStatus && (
                <button
                  type="button"
                  onClick={onRefreshPaymentStatus}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-amber-300 dark:border-amber-800 text-[10px] font-extrabold text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Kiểm tra lại trạng thái thanh toán</span>
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            disabled={topupReq.blocked}
            title={topupReq.blocked ? topupReq.reasonText : undefined}
            onClick={() => setCompleteMode(true)}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-sm"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>
              {topupReq.blocked
                ? `Chờ Lễ tân thu bù (+${topupReq.balanceDue.toLocaleString("vi-VN")}đ)`
                : isVet
                  ? "Hoàn tất & Đóng ca khám này"
                  : "Hoàn thành dịch vụ (Đang làm → Xong)"}
            </span>
          </button>
        </div>
      )}

      <AppointmentInlineActionForms
        currentAppt={currentAppt}
        isVet={isVet}
        rejectMode={rejectMode}
        setRejectMode={setRejectMode}
        rejectReason={rejectReason}
        setRejectReason={setRejectReason}
        onRejectAppointment={onRejectAppointment}
        completeMode={completeMode}
        setCompleteMode={setCompleteMode}
        completionNote={completionNote}
        setCompletionNote={setCompletionNote}
        petCondition={petCondition}
        setPetCondition={setPetCondition}
        followUpDate={followUpDate}
        onCompleteAppointment={onCompleteAppointment}
        onClose={onClose}
      />
    </div>
  );
}
