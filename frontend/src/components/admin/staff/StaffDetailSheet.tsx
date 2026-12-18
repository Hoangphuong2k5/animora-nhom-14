"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Banknote,
  Calendar,
  CalendarOff,
  CheckCircle2,
  ExternalLink,
  Mail,
  Phone,
  ShieldCheck,
  Star,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  evaluateMonthlyLeaveQuota,
  getLeaveTypeLabel,
} from "@/policies/expertPolicy";
import type { StaffSalaryRecord } from "@/sync/clinicalSync";
import {
  evaluateReceptionistMonthlyLeaveQuota,
  type ReceptionistLeaveRequest,
} from "@/data/receptionistOpsData";
import type { ExpertStoreState, LeaveReasonType } from "@/types/expert.type";
import type { StaffItem } from "./staffData";

interface StaffDetailSheetProps {
  selectedStaff: StaffItem | null;
  expertStores: Record<string, ExpertStoreState>;
  recLeaveReqs?: ReceptionistLeaveRequest[];
  salaries?: StaffSalaryRecord[];
  readOnly?: boolean;
  onNavigateTab?: (tab: "requests" | "quota" | "salary" | "directory" | "audit") => void;
  onClose: () => void;
}

/**
 * BR-STF-09 / Câu 5 Option C — Hồ sơ 360° Nhân sự:
 * - Bỏ hoàn toàn duyệt chứng chỉ trên hệ thống (chỉ hiển thị hồ sơ chuyên môn đã xác minh thủ công khi cấp tài khoản).
 * - Tích hợp quỹ nghỉ tháng 4 nhóm, 5 đơn nghỉ gần nhất, mức lương cơ bản & lối tắt sang Tab Lương / Lịch làm việc.
 */
export function StaffDetailSheet({
  selectedStaff,
  expertStores,
  recLeaveReqs = [],
  salaries = [],
  readOnly = false,
  onNavigateTab,
  onClose,
}: StaffDetailSheetProps) {
  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const currentMonthYm = todayIso.slice(0, 7);

  const staff360 = useMemo(() => {
    if (!selectedStaff) return null;
    const isRec = selectedStaff.roleGroup === "receptionist";
    const eStore = selectedStaff.linkedExpertId
      ? expertStores[selectedStaff.linkedExpertId]
      : undefined;

    const quota = isRec
      ? evaluateReceptionistMonthlyLeaveQuota(
          recLeaveReqs,
          selectedStaff.id,
          todayIso
        )
      : evaluateMonthlyLeaveQuota(
          eStore?.shiftRequests || [],
          eStore?.shifts || [],
          selectedStaff.id,
          todayIso
        );

    const recentLeaves: Array<{
      id: string;
      date: string;
      leaveType?: LeaveReasonType;
      status: "pending" | "approved" | "rejected";
      reason: string;
      exceeds?: boolean;
    }> = isRec
      ? recLeaveReqs
          .filter((r) => r.staffId === selectedStaff.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 5)
          .map((r) => ({
            id: r.id,
            date: r.date,
            leaveType: r.leaveType,
            status: r.status,
            reason: r.reason,
            exceeds: r.exceedsMonthlyLeaveLimit,
          }))
      : (eStore?.shiftRequests || [])
          .filter((r) => r.kind === "leave")
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 5)
          .map((r) => ({
            id: r.id,
            date: r.date,
            leaveType: r.leaveType,
            status: r.status,
            reason: r.reason,
            exceeds: r.exceedsMonthlyLeaveLimit,
          }));

    const salaryRec = salaries.find((s) => s.userId === selectedStaff.id);
    const monthlyCases = isRec ? null : Number(selectedStaff.monthlyCases ?? 0);

    return {
      quota,
      recentLeaves,
      salaryRec,
      monthlyCases,
      verifiedCerts:
        eStore?.profile?.certificates && eStore.profile.certificates.length > 0
          ? eStore.profile.certificates.map(
              (c) => `${c.name} — ${c.issuer} (${c.year})`
            )
          : selectedStaff.certificates,
    };
  }, [selectedStaff, expertStores, recLeaveReqs, salaries, todayIso]);

  return (
    <Sheet
      open={Boolean(selectedStaff)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
      >
        {selectedStaff && staff360 && (
          <>
            <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
              <div className="flex items-center gap-3">
                {selectedStaff.avatar ? (
                  <img
                    src={selectedStaff.avatar}
                    alt={selectedStaff.name}
                    className="w-12 h-12 rounded-2xl object-cover border-2 border-[#FF7F6B] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border-2 border-[#FF7F6B] flex items-center justify-center font-extrabold text-sm shrink-0">
                    {selectedStaff.name
                      .split(" ")
                      .filter(Boolean)
                      .slice(-2)
                      .map((p) => p[0])
                      .join("")
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <SheetTitle className="text-base font-bold text-zinc-900 dark:text-foreground">
                    {selectedStaff.name}
                  </SheetTitle>
                  <SheetDescription className="text-xs text-[#6B1F2E] dark:text-[#FF7F6B] font-semibold mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>{selectedStaff.roleType}</span>
                    <span className="text-zinc-400 font-normal">• Full-time T2–T7</span>
                  </SheetDescription>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {selectedStaff.phone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3" /> {selectedStaff.email}
                </span>
              </div>
            </SheetHeader>

            <ScrollArea className="flex-1 min-h-0 overflow-hidden">
              <div className="p-6 space-y-5 text-xs">
                {/* 360° KPI Row */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-100 dark:border-border">
                    <span className="text-[10px] text-zinc-400 block font-medium">
                      Đánh giá TB
                    </span>
                    <div className="flex items-center gap-1 text-base font-extrabold text-amber-500 mt-0.5">
                      {selectedStaff.reviewCount > 0 ? (
                        <>
                          <Star className="w-3.5 h-3.5 fill-amber-500" />
                          <span>{selectedStaff.rating.toFixed(1)}</span>
                          <span className="text-[11px] font-medium text-zinc-400">
                            ({selectedStaff.reviewCount})
                          </span>
                        </>
                      ) : (
                        <span className="text-xs font-semibold text-zinc-400">
                          Chưa có
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-100 dark:border-border">
                    <span className="text-[10px] text-zinc-400 block font-medium">
                      Hoạt động tháng
                    </span>
                    <div className="text-base font-extrabold text-zinc-900 dark:text-foreground mt-0.5">
                      {staff360.monthlyCases === null
                        ? "Quầy tiếp nhận"
                        : `${staff360.monthlyCases} ca`}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-100 dark:border-border">
                    <span className="text-[10px] text-zinc-400 block font-medium">
                      Quỹ nghỉ {currentMonthYm.slice(5)}/{currentMonthYm.slice(0, 4)}
                    </span>
                    <div
                      className={`text-base font-extrabold mt-0.5 ${
                        staff360.quota.usedDays >= staff360.quota.maxDays
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {staff360.quota.usedDays}/{staff360.quota.maxDays} ngày
                    </div>
                  </div>
                </div>

                {/* Mức lương cơ bản & Lối tắt điều hướng */}
                <div className="p-3.5 rounded-2xl bg-[#FBF6F7] dark:bg-muted/50 border border-zinc-200/70 dark:border-border space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-zinc-900 dark:text-foreground">
                      <Banknote className="w-4 h-4 text-[#FF7F6B]" />
                      <span>Mức lương cơ bản hiện tại</span>
                    </div>
                    <span className="font-extrabold text-sm tabular-nums text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {staff360.salaryRec
                        ? `${staff360.salaryRec.baseSalary.toLocaleString("vi-VN")}₫`
                        : "Chưa cấu hình"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateTab("salary");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-zinc-200 dark:border-border text-[11px] font-bold text-zinc-700 dark:text-foreground hover:border-[#6B1F2E] cursor-pointer transition-colors"
                      >
                        <Banknote className="w-3 h-3" />
                        <span>Mở Tab Lương →</span>
                      </button>
                    )}
                    <Link
                      href={readOnly ? "/admin/schedule" : "/manager/schedule"}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-zinc-200 dark:border-border text-[11px] font-bold text-zinc-700 dark:text-foreground hover:border-[#6B1F2E] transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Xem Lịch làm việc →</span>
                    </Link>
                  </div>
                </div>

                {/* Quỹ nghỉ tháng tách 4 nhóm + 5 đơn gần nhất */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                      <CalendarOff className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                      Quỹ Nghỉ Phép &amp; 5 Đơn Gần Nhất
                    </h4>
                    {staff360.quota.usedDays > staff360.quota.maxDays && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        <AlertTriangle className="w-3 h-3" />
                        Vượt {staff360.quota.usedDays - staff360.quota.maxDays} ngày
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="p-2 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/60 dark:border-border">
                      <div className="text-[10px] text-zinc-400">Luân phiên</div>
                      <div className="font-extrabold text-zinc-900 dark:text-foreground">
                        {staff360.quota.rotationalDays}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/60 dark:border-border">
                      <div className="text-[10px] text-zinc-400">Ốm/K.lương</div>
                      <div className="font-extrabold text-zinc-900 dark:text-foreground">
                        {staff360.quota.sickDays + staff360.quota.unpaidDays}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/60 dark:border-border">
                      <div className="text-[10px] text-zinc-400">Đột xuất</div>
                      <div className="font-extrabold text-rose-600 dark:text-rose-400">
                        {staff360.quota.emergencyDays}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/60 dark:border-border">
                      <div className="text-[10px] text-zinc-400">Còn lại</div>
                      <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {staff360.quota.remainingDays}
                      </div>
                    </div>
                  </div>

                  {staff360.recentLeaves.length === 0 ? (
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/40 text-[11px] text-zinc-400 italic">
                      Chưa phát sinh đơn xin nghỉ nào.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {staff360.recentLeaves.map((lv) => (
                        <div
                          key={lv.id}
                          className="p-2.5 rounded-xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/60 dark:border-border flex items-start justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-zinc-900 dark:text-foreground">
                              {formatDateDdMmYyyy(lv.date)} •{" "}
                              {getLeaveTypeLabel(lv.leaveType)}
                            </div>
                            <div className="text-zinc-500 truncate">{lv.reason}</div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              lv.status === "approved"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : lv.status === "pending"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            }`}
                          >
                            {lv.status === "approved"
                              ? "Đã duyệt"
                              : lv.status === "pending"
                              ? "Chờ duyệt"
                              : "Từ chối"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Hồ sơ chuyên môn chỉ đọc (v1.5 bỏ duyệt chứng chỉ trên hệ thống) */}
                <div>
                  <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Hồ Sơ Chuyên Môn (Đã xác minh thủ công khi cấp tài khoản)
                  </h4>
                  {selectedStaff.licenseNumber && (
                    <div className="mb-2 px-3 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-300 font-bold text-[11px]">
                      Số chứng chỉ hành nghề thú y: {selectedStaff.licenseNumber}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {staff360.verifiedCerts.map((cert, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border text-zinc-800 dark:text-zinc-200 flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{cert}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Lịch làm việc cố định */}
                <div>
                  <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#FF7F6B]" />
                    Lịch Làm Việc Cố Định (Full-time)
                  </h4>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-100 dark:border-border space-y-1">
                    {selectedStaff.scheduleShifts.map((sh, idx) => (
                      <div
                        key={idx}
                        className="font-semibold text-zinc-800 dark:text-foreground/90"
                      >
                        • {sh}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Đánh giá khách hàng gần nhất */}
                <div>
                  <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2 flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    Đánh Giá Từ Khách Hàng Gần Nhất
                  </h4>
                  <div className="space-y-2">
                    {selectedStaff.recentReviews.length === 0 ? (
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/40 text-[11px] text-zinc-400 italic">
                        Chưa có đánh giá dịch vụ nào từ khách hàng.
                      </div>
                    ) : (
                      selectedStaff.recentReviews.map((rev, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-zinc-900 dark:text-foreground">
                              {rev.customerName}
                            </span>
                            <div className="flex items-center gap-0.5 text-amber-500 font-bold">
                              <Star className="w-3 h-3 fill-amber-500" />
                              <span>{rev.rating}</span>
                            </div>
                          </div>
                          <p className="text-zinc-600 dark:text-foreground/80 italic">
                            &ldquo;{rev.comment}&rdquo;
                          </p>
                          <div className="text-[10px] text-zinc-400">
                            {formatDateDdMmYyyy(rev.date)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </ScrollArea>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
