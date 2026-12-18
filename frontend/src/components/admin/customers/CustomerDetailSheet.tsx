"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Dog,
  ExternalLink,
  EyeOff,
  Lock,
  Mail,
  MessageSquarePlus,
  MessageSquareText,
  Phone,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Unlock,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  TablePagination,
  usePagination,
} from "@/components/ui/table-pagination";
import type {
  CustomerWorkspaceMode,
  UnifiedCustomerPet,
  UnifiedCustomerProfile,
} from "@/policies/customerPolicy";
import {
  formatDateDdMmYyyy,
  formatDateTimeDdMmYyyy,
} from "@/utils/dateFormat";

interface CustomerDetailSheetProps {
  mode: CustomerWorkspaceMode;
  customer: UnifiedCustomerProfile | null;
  onClose: () => void;
  onRequestToggleLock: (customer: UnifiedCustomerProfile) => void;
  onRequestRestorePet: (
    customer: UnifiedCustomerProfile,
    pet: UnifiedCustomerPet
  ) => void;
  onAddInternalNote: (
    customer: UnifiedCustomerProfile,
    content: string
  ) => boolean;
}

/** 4-tab 360° Customer Detail Drawer: Overview & 90d Violations · Pets (Active & Hidden) · Live Bookings & Shop · Internal Care Notes. */
export function CustomerDetailSheet({
  mode,
  customer,
  onClose,
  onRequestToggleLock,
  onRequestRestorePet,
  onAddInternalNote,
}: CustomerDetailSheetProps) {
  const [activeTab, setActiveTab] = useState("overview");
  const [noteDraft, setNoteDraft] = useState("");

  const bookingsPager = usePagination(customer?.bookingHistory ?? [], 5);
  const ordersPager = usePagination(customer?.orderHistory ?? [], 5);

  const bookingsRoutePrefix =
    mode === "admin" ? "/admin/bookings" : "/manager/bookings";
  const petsRoutePrefix = mode === "admin" ? "/admin/pets" : "/manager/pets";

  const handleSaveNote = () => {
    if (!customer) return;
    const ok = onAddInternalNote(customer, noteDraft);
    if (ok) {
      setNoteDraft("");
    }
  };

  return (
    <Sheet
      open={Boolean(customer)}
      onOpenChange={(open) => {
        if (!open) {
          setActiveTab("overview");
          setNoteDraft("");
          onClose();
        }
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-2xl p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
      >
        {customer && (
          <>
            {/* Header */}
            <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
              <div className="flex items-center gap-3.5">
                {customer.avatar ? (
                  <img
                    src={customer.avatar}
                    alt={customer.fullName}
                    className="w-12 h-12 rounded-full object-cover border-2 border-[#FF7F6B] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border-2 border-[#FF7F6B] font-extrabold text-base flex items-center justify-center shrink-0">
                    {(customer.fullName || "K").trim().charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <SheetTitle className="text-base font-heading font-extrabold text-zinc-900 dark:text-foreground">
                      {customer.fullName}
                    </SheetTitle>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        customer.accountType === "web"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                      }`}
                    >
                      {customer.accountType === "web"
                        ? "Tài khoản Web"
                        : "Khách vãng lai"}
                    </span>
                    {customer.accountType === "web" && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          customer.status === "active"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                            : "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                        }`}
                      >
                        {customer.status === "active"
                          ? "TK Hoạt động"
                          : "TK Bị khóa"}
                      </span>
                    )}
                  </div>
                  <SheetDescription className="text-[11px] text-muted-foreground flex items-center gap-3 flex-wrap mt-1">
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-zinc-700 dark:text-foreground/80">
                      <Phone className="w-3 h-3 text-[#FF7F6B]" />
                      {customer.displayPhone}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3 h-3 text-zinc-400" />
                      {customer.email || "Chưa có email (Khách vãng lai)"}
                    </span>
                    <span>
                      Tham gia: {formatDateDdMmYyyy(customer.registeredDate)}
                    </span>
                  </SheetDescription>
                </div>
              </div>
            </SheetHeader>

            {/* 4-Tab Bar (Single Row) */}
            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              className="flex-1 min-h-0 flex flex-col"
            >
              <div className="px-6 pt-3 pb-2 border-b border-border/70 shrink-0">
                <TabsList className="w-full h-auto! grid grid-cols-4 gap-1 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-2xl">
                  <TabsTrigger
                    value="overview"
                    className="py-1.5 px-2 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Tổng quan &amp; Vi phạm
                  </TabsTrigger>
                  <TabsTrigger
                    value="pets"
                    className="py-1.5 px-2 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Thú cưng ({customer.allPets.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="history"
                    className="py-1.5 px-2 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Lịch hẹn &amp; Shop
                  </TabsTrigger>
                  <TabsTrigger
                    value="notes"
                    className="py-1.5 px-2 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Ghi chú ({customer.internalNotes.length})
                  </TabsTrigger>
                </TabsList>
              </div>

              <ScrollArea className="flex-1 min-h-0 overflow-hidden">
                <div className="p-6 text-xs">
                  {/* TAB 1: TỔNG QUAN & VI PHẠM 90 NGÀY */}
                  <TabsContent value="overview" className="mt-0 space-y-5">
                    {/* 3 thẻ tóm tắt chi tiêu & lượt */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-200/70 dark:border-border">
                        <span className="text-[11px] text-zinc-400 block font-medium">
                          Tổng chi tiêu thực tế
                        </span>
                        <span className="text-lg font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                          {customer.totalSpent.toLocaleString("vi-VN")}₫
                        </span>
                        <span className="text-[10px] text-zinc-500 block mt-0.5">
                          DV: {customer.serviceSpent.toLocaleString("vi-VN")}₫ ·
                          Shop: {customer.shopSpent.toLocaleString("vi-VN")}₫
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-200/70 dark:border-border">
                        <span className="text-[11px] text-zinc-400 block font-medium">
                          Lịch hẹn &amp; Đơn Shop
                        </span>
                        <span className="text-lg font-extrabold text-zinc-900 dark:text-foreground">
                          {customer.bookingsCount} lịch
                        </span>
                        <span className="text-[10px] text-zinc-500 block mt-0.5">
                          {customer.orderHistory.length} đơn hàng Shop
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-200/70 dark:border-border">
                        <span className="text-[11px] text-zinc-400 block font-medium">
                          Thú cưng quản lý
                        </span>
                        <span className="text-lg font-extrabold text-zinc-900 dark:text-foreground">
                          {customer.petCount} hiện
                        </span>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 block mt-0.5 font-semibold">
                          {customer.hiddenPetCount > 0
                            ? `${customer.hiddenPetCount} thú cưng đã ẩn`
                            : "Không có thú cưng ẩn"}
                        </span>
                      </div>
                    </div>

                    {/* Thông tin định danh & tài khoản */}
                    <div className="p-4 rounded-2xl bg-zinc-50/80 dark:bg-muted/40 border border-zinc-200/70 dark:border-border space-y-2">
                      <div className="font-bold text-zinc-900 dark:text-foreground">
                        Thông tin định danh &amp; Nguồn hồ sơ
                      </div>
                      <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 text-[11px]">
                        <div className="text-zinc-500">SĐT chuẩn hóa:</div>
                        <div className="font-mono font-bold text-zinc-900 dark:text-foreground">
                          {customer.phone}
                        </div>
                        <div className="text-zinc-500">Nguồn khởi tạo:</div>
                        <div className="font-semibold text-zinc-800 dark:text-foreground">
                          {customer.createdBy}
                          {customer.isWalkInUpgraded &&
                            " → Đã nâng cấp lên Tài khoản Web"}
                        </div>
                        {customer.webAccountActivatedAt && (
                          <>
                            <div className="text-zinc-500">
                              Kích hoạt TK Web lúc:
                            </div>
                            <div className="font-mono text-zinc-700 dark:text-foreground/80">
                              {formatDateTimeDdMmYyyy(
                                customer.webAccountActivatedAt
                              )}{" "}
                              ({customer.webAccountMethod?.toUpperCase()})
                            </div>
                          </>
                        )}
                      </div>

                      {customer.status === "locked" && (
                        <div className="mt-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-[11px] space-y-0.5">
                          <div className="font-bold flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" />
                            <span>
                              Tài khoản Web đang bị khóa bởi{" "}
                              {customer.lockedBy || "Admin"}
                              {customer.lockedAt
                                ? ` (${formatDateTimeDdMmYyyy(customer.lockedAt)})`
                                : ""}
                            </span>
                          </div>
                          <div>Lý do: {customer.lockedReason}</div>
                        </div>
                      )}
                    </div>

                    {/* Khối Vi phạm 90 ngày & Quyền Trả sau (Module 3.3) */}
                    {customer.accountType === "walk_in" ? (
                      <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50 dark:bg-muted/40 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-bold text-zinc-900 dark:text-foreground">
                            <ShieldCheck className="w-4 h-4 text-zinc-500" />
                            <span>Quyền Trả sau Online (90 ngày)</span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200/80 dark:bg-muted text-zinc-600 dark:text-muted-foreground">
                            Không áp dụng (Vãng lai)
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                          Khách vãng lai chưa có tài khoản Web — Lễ tân tiếp nhận và thực hiện dịch vụ trực tiếp tại quầy, không áp dụng đặt lịch Trả sau Online.
                        </p>
                      </div>
                    ) : (
                    <div
                      className={`p-4 rounded-2xl border space-y-3 ${
                        customer.violationLevel === "locked_postpaid"
                          ? "bg-rose-500/8 border-rose-500/30"
                          : customer.violationLevel === "warning"
                          ? "bg-amber-500/8 border-amber-500/30"
                          : "bg-emerald-500/8 border-emerald-500/25"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 font-bold text-zinc-900 dark:text-foreground">
                          {customer.violationLevel === "locked_postpaid" ? (
                            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                          ) : customer.violationLevel === "warning" ? (
                            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          ) : (
                            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          )}
                          <span>
                            Giám sát Vi phạm 90 ngày &amp; Quyền Trả sau (Module
                            3.3)
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            customer.violationLevel === "locked_postpaid"
                              ? "bg-rose-600 text-white"
                              : customer.violationLevel === "warning"
                              ? "bg-amber-500 text-zinc-950"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {customer.violationLevel === "locked_postpaid"
                            ? `Đang khóa Trả sau (${customer.violation.violationCount}/2)`
                            : customer.violationLevel === "warning"
                            ? `Cảnh báo (${customer.violation.violationCount}/2)`
                            : "Trả sau bình thường (0/2)"}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2 rounded-xl bg-white/80 dark:bg-card/80 border border-zinc-200/70 dark:border-border">
                          <div className="text-[10px] text-zinc-400">
                            Hủy muộn (&lt;3h)
                          </div>
                          <div className="font-extrabold text-sm text-zinc-900 dark:text-foreground">
                            {customer.violation.lateCancelCount}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white/80 dark:bg-card/80 border border-zinc-200/70 dark:border-border">
                          <div className="text-[10px] text-zinc-400">
                            Không đến (No-show)
                          </div>
                          <div className="font-extrabold text-sm text-zinc-900 dark:text-foreground">
                            {customer.violation.noShowCount}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white/80 dark:bg-card/80 border border-zinc-200/70 dark:border-border">
                          <div className="text-[10px] text-zinc-400">
                            Tiến độ tự mở khóa
                          </div>
                          <div className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400">
                            {customer.violation.isPostpaidLocked
                              ? `${customer.violation.prepaidCompletedSinceLock}/2 ca`
                              : "Đang mở"}
                          </div>
                        </div>
                      </div>

                      {customer.violation.isPostpaidLocked && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-zinc-700 dark:text-foreground">
                              Tiến độ hoàn thành 2 ca Trả trước (paid) từ lúc
                              khóa:
                            </span>
                            <span className="font-bold text-rose-600 dark:text-rose-400">
                              {customer.violation.prepaidCompletedSinceLock}/2
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-zinc-200 dark:bg-muted overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 transition-all"
                              style={{
                                width: `${Math.min(
                                  100,
                                  (customer.violation.prepaidCompletedSinceLock /
                                    2) *
                                    100
                                )}%`,
                              }}
                            />
                          </div>
                          <p className="text-[11px] text-zinc-600 dark:text-muted-foreground">
                            Nguyên tắc hệ thống: Hệ thống tự mở lại quyền Trả sau
                            khi khách hoàn thành đủ <strong>2 ca Trả trước đã thanh toán (paid)</strong>{" "}
                            — Quản lý &amp; Lễ tân{" "}
                            <strong>không mở khóa thủ công</strong>.
                          </p>
                        </div>
                      )}

                      {customer.violation.postpaidUnlockedAt && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Mốc tự mở khóa gần nhất (violation_reset_at):{" "}
                            {formatDateTimeDdMmYyyy(
                              customer.violation.postpaidUnlockedAt
                            )}
                          </span>
                        </div>
                      )}

                      {/* Danh sách ca vi phạm cụ thể trong chu kỳ 90 ngày */}
                      {(customer.violation.violatingBookings?.length ?? 0) >
                        0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[11px] font-bold text-zinc-700 dark:text-foreground">
                            Chi tiết các ca vi phạm trong chu kỳ 90 ngày hiện
                            hành:
                          </div>
                          {customer.violation.violatingBookings!.map((vb) => (
                            <div
                              key={`${vb.bookingId}-${vb.occurredAt}`}
                              className="p-2.5 rounded-xl bg-white dark:bg-card border border-rose-500/20 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <Link
                                    href={`${bookingsRoutePrefix}?code=${encodeURIComponent(
                                      vb.code
                                    )}`}
                                    className="font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
                                  >
                                    {vb.code}
                                    <ExternalLink className="w-3 h-3" />
                                  </Link>
                                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400">
                                    {vb.kind === "no_show"
                                      ? "Không đến"
                                      : "Hủy muộn < 3h"}
                                  </span>
                                  <span className="text-zinc-500">
                                    {formatDateDdMmYyyy(vb.date)}
                                  </span>
                                </div>
                                <div className="text-zinc-600 dark:text-muted-foreground truncate mt-0.5">
                                  {vb.service}
                                  {vb.petName ? ` · Bé ${vb.petName}` : ""}
                                </div>
                                {vb.reason && (
                                  <div className="text-[10px] text-zinc-400 mt-0.5">
                                    {vb.reason}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {(customer.violation.qualifyingPrepaidBookings?.length ??
                        0) > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            Các ca Trả trước hợp lệ đã hoàn thành từ lúc khóa:
                          </div>
                          {customer.violation.qualifyingPrepaidBookings!.map(
                            (pb) => (
                              <div
                                key={pb.bookingId}
                                className="p-2 rounded-xl bg-white dark:bg-card border border-emerald-500/20 flex items-center justify-between text-[11px]"
                              >
                                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                  {pb.code} · {pb.service}
                                </span>
                                <span className="text-zinc-500">
                                  {formatDateDdMmYyyy(pb.date)}
                                </span>
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </TabsContent>

                  {/* TAB 2: THÚ CƯNG (4 LOÀI CHUẨN, BỎ MICROCHIP, KHÔI PHỤC PET ẨN) */}
                  <TabsContent value="pets" className="mt-0 space-y-5">
                    {/* Nhóm 1: Thú cưng đang hoạt động */}
                    <div className="space-y-2.5">
                      <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                        <Dog className="w-4 h-4 text-[#FF7F6B]" />
                        <span>
                          Thú cưng đang hoạt động ({customer.activePets.length})
                        </span>
                      </h4>
                      {customer.activePets.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Chưa có thú cưng đang hoạt động.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {customer.activePets.map((p) => (
                            <div
                              key={p.id}
                              className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-bold text-sm text-zinc-900 dark:text-foreground">
                                    {p.name}
                                  </div>
                                  <div className="text-[11px] text-zinc-500">
                                    {p.species} · {p.breed} · {p.age}
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                    p.weightSource === "vet_locked"
                                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25"
                                      : "bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25"
                                  }`}
                                >
                                  {p.weightSource === "vet_locked"
                                    ? "Phòng khám đã khóa 🔒"
                                    : "Khách tự khai"}
                                </span>
                              </div>

                              <div className="text-[11px] text-zinc-600 dark:text-muted-foreground space-y-0.5">
                                {p.weightLabel && (
                                  <div>
                                    Cân nặng: <strong>{p.weightLabel}</strong>
                                  </div>
                                )}
                                {p.allergies && (
                                  <div>Dị ứng / Lưu ý: {p.allergies}</div>
                                )}
                              </div>

                              {p.restoredAt && (
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-lg">
                                  Đã khôi phục ngày{" "}
                                  {formatDateTimeDdMmYyyy(p.restoredAt)} bởi{" "}
                                  {p.restoredBy}
                                  {p.restoredReason
                                    ? ` — "${p.restoredReason}"`
                                    : ""}
                                </div>
                              )}

                              <div className="pt-1 border-t border-zinc-200/60 dark:border-border/60 flex justify-end">
                                <Link
                                  href={`${petsRoutePrefix}?petId=${encodeURIComponent(
                                    p.id
                                  )}&ownerPhone=${encodeURIComponent(
                                    customer.phone
                                  )}`}
                                  className="text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
                                >
                                  <span>Mở sổ sức khỏe</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Nhóm 2: Thú cưng đã ẩn (QL khôi phục có lý do + Audit Log) */}
                    <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-border">
                      <h4 className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <EyeOff className="w-4 h-4" />
                        <span>
                          Thú cưng đã ẩn ({customer.hiddenPets.length})
                        </span>
                      </h4>
                      {customer.hiddenPets.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Khách hàng này không có hồ sơ thú cưng nào đang bị ẩn.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {customer.hiddenPets.map((p) => (
                            <div
                              key={p.id}
                              className="p-4 rounded-2xl bg-amber-500/8 border border-amber-500/30 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-3 flex-wrap">
                                <div>
                                  <div className="font-bold text-sm text-zinc-900 dark:text-foreground flex items-center gap-2">
                                    <span>{p.name}</span>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-200">
                                      Đã ẩn khỏi bước đặt lịch
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-zinc-600 dark:text-muted-foreground mt-0.5">
                                    {p.species} · {p.breed} · {p.age}
                                    {p.weightLabel ? ` · ${p.weightLabel}` : ""}
                                  </div>
                                </div>

                                {mode === "manager" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onRequestRestorePet(customer, p)
                                    }
                                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Khôi phục thú cưng</span>
                                  </button>
                                ) : (
                                  <span className="text-[10px] font-semibold text-zinc-500 italic">
                                    Chỉ Quản lý phòng khám khôi phục (AD chỉ
                                    xem)
                                  </span>
                                )}
                              </div>

                              <div className="text-[11px] text-zinc-600 dark:text-muted-foreground space-y-0.5">
                                {p.hiddenReason && (
                                  <div>
                                    <strong>Lý do ẩn từ khách:</strong>{" "}
                                    {p.hiddenReason}
                                  </div>
                                )}
                                {p.hiddenAt && (
                                  <div>
                                    <strong>Thời điểm ẩn:</strong>{" "}
                                    {formatDateTimeDdMmYyyy(p.hiddenAt)}
                                  </div>
                                )}
                                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                                  <span className="text-[10px] text-zinc-500">
                                    Toàn bộ bệnh án, đơn thuốc &amp; lịch sử khám
                                    trước đây vẫn được bảo toàn 100%.
                                  </span>
                                  <Link
                                    href={`${petsRoutePrefix}?petId=${encodeURIComponent(
                                      p.id
                                    )}&visibility=hidden`}
                                    className="text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
                                  >
                                    <span>Mở sổ sức khỏe</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </Link>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  {/* TAB 3: LỊCH HẸN SỐNG (DEEP-LINK) & ĐƠN SHOP */}
                  <TabsContent value="history" className="mt-0 space-y-5">
                    {/* Lịch hẹn dịch vụ */}
                    <div className="space-y-2.5">
                      <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-[#FF7F6B]" />
                        <span>
                          Lịch sử Đặt lịch ({customer.bookingHistory.length})
                        </span>
                      </h4>
                      {customer.bookingHistory.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Chưa có lịch hẹn dịch vụ nào.
                        </p>
                      ) : (
                        <>
                          <div className="space-y-2">
                            {bookingsPager.paginatedItems.map((b) => (
                              <div
                                key={b.id}
                                className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="font-bold text-zinc-900 dark:text-foreground">
                                    {b.service}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 flex items-center gap-2 flex-wrap">
                                    {b.isLiveBooking ? (
                                      <Link
                                        href={`${bookingsRoutePrefix}?code=${encodeURIComponent(
                                          b.code
                                        )}`}
                                        className="font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
                                        title="Mở chi tiết lịch hẹn này"
                                      >
                                        {b.code}
                                        <ExternalLink className="w-3 h-3" />
                                      </Link>
                                    ) : (
                                      <span className="font-mono font-semibold text-zinc-500">
                                        {b.code}
                                      </span>
                                    )}
                                    <span>· {formatDateDdMmYyyy(b.date)}</span>
                                    {b.timeSlot && <span>· {b.timeSlot}</span>}
                                    {b.petName && <span>· Bé {b.petName}</span>}
                                  </div>
                                  {b.staffName && (
                                    <div className="text-[10px] text-zinc-400">
                                      Chuyên viên: {b.staffName}
                                    </div>
                                  )}
                                </div>
                                <div className="text-right shrink-0 space-y-1">
                                  <div className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                                    {b.total.toLocaleString("vi-VN")}₫
                                  </div>
                                  <span
                                    className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                      b.status === "Hoàn thành"
                                        ? "text-emerald-700 dark:text-emerald-400 bg-emerald-500/12"
                                        : b.status === "Đã hủy" ||
                                          b.status === "Không đến"
                                        ? "text-rose-600 dark:text-rose-400 bg-rose-500/12"
                                        : "text-sky-700 dark:text-sky-400 bg-sky-500/12"
                                    }`}
                                  >
                                    {b.status}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                          <TablePagination
                            currentPage={bookingsPager.currentPage}
                            totalPages={bookingsPager.totalPages}
                            onPageChange={bookingsPager.setCurrentPage}
                            tone="manager"
                          />
                        </>
                      )}
                    </div>

                    {/* Đơn hàng Shop */}
                    <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-border">
                      <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                        <ShoppingBag className="w-4 h-4 text-[#FF7F6B]" />
                        <span>
                          Lịch sử Mua hàng Shop ({customer.orderHistory.length})
                        </span>
                      </h4>
                      {customer.orderHistory.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Chưa có đơn hàng nào tại cửa hàng.
                        </p>
                      ) : (
                        <>
                          <div className="space-y-2">
                            {ordersPager.paginatedItems.map((o) => (
                              <div
                                key={o.id}
                                className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold font-mono text-zinc-900 dark:text-foreground">
                                    {o.code}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 line-clamp-2">
                                    {o.items}
                                  </div>
                                  <div className="text-[10px] text-zinc-400 mt-0.5">
                                    Ngày {formatDateDdMmYyyy(o.date)}
                                  </div>
                                </div>
                                <div className="text-right shrink-0 space-y-1">
                                  <div className="font-extrabold text-zinc-900 dark:text-foreground">
                                    {o.total.toLocaleString("vi-VN")}₫
                                  </div>
                                  <span className="inline-block text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/12 px-2 py-0.5 rounded-full">
                                    {o.status}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                          <TablePagination
                            currentPage={ordersPager.currentPage}
                            totalPages={ordersPager.totalPages}
                            onPageChange={ordersPager.setCurrentPage}
                            tone="manager"
                          />
                        </>
                      )}
                    </div>

                    {/* Đánh giá đã gửi */}
                    {customer.reviews.length > 0 && (
                      <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-border">
                        <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                          <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                          <span>
                            Đánh giá đã gửi ({customer.reviews.length})
                          </span>
                        </h4>
                        <div className="space-y-2">
                          {customer.reviews.map((r) => (
                            <div
                              key={r.id}
                              className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border space-y-1"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-zinc-900 dark:text-foreground">
                                  {r.serviceOrProduct}
                                </span>
                                <span className="inline-flex items-center gap-1 text-amber-500 font-bold">
                                  <Star className="w-3 h-3 fill-amber-500" />
                                  {r.rating}/5
                                </span>
                              </div>
                              <p className="text-zinc-600 dark:text-foreground/80 italic">
                                &ldquo;{r.comment}&rdquo;
                              </p>
                              <div className="text-[10px] text-zinc-400">
                                {formatDateDdMmYyyy(r.date)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </TabsContent>

                  {/* TAB 4: GHI CHÚ CHĂM SÓC NỘI BỘ (QL -> LT & AD) */}
                  <TabsContent value="notes" className="mt-0 space-y-4">
                    {mode === "manager" ? (
                      <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/80 dark:border-border space-y-2.5">
                        <label className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                          <MessageSquarePlus className="w-4 h-4 text-[#FF7F6B]" />
                          <span>Thêm ghi chú chăm sóc nội bộ (QL → Lễ tân)</span>
                        </label>
                        <Textarea
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          rows={3}
                          placeholder="VD: Khách lớn tuổi ít xem tin nhắn, ưu tiên gọi xác nhận trước 30 phút; bé sợ tiếng máy sấy lớn..."
                          className="rounded-xl text-xs resize-none bg-white dark:bg-card"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-zinc-400">
                            Ghi chú được lưu lịch sử và đồng bộ hiển thị cho bộ
                            phận Lễ tân.
                          </span>
                          <button
                            type="button"
                            onClick={handleSaveNote}
                            disabled={noteDraft.trim().length < 3}
                            className="px-3.5 py-1.5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] disabled:opacity-45 text-white font-bold text-xs cursor-pointer transition-colors shrink-0"
                          >
                            Lưu ghi chú
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-2xl bg-zinc-100/80 dark:bg-muted/60 border border-zinc-200 dark:border-border text-[11px] text-zinc-500">
                        Ghi chú chăm sóc nội bộ do Quản lý phòng khám cập nhật
                        để phối hợp cùng quầy Lễ tân.
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                        <MessageSquareText className="w-4 h-4 text-sky-500" />
                        <span>
                          Dòng thời gian ghi chú nội bộ (
                          {customer.internalNotes.length})
                        </span>
                      </h4>

                      {customer.internalNotes.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Chưa có ghi chú chăm sóc nội bộ nào cho khách hàng này.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {customer.internalNotes.map((n) => (
                            <div
                              key={n.id}
                              className="p-3.5 rounded-2xl bg-sky-500/8 border border-sky-500/20 space-y-1.5"
                            >
                              <div className="flex items-center justify-between text-[10px] text-zinc-500">
                                <span className="font-bold text-sky-700 dark:text-sky-300">
                                  {n.createdBy} (Quản lý)
                                </span>
                                <span className="font-mono">
                                  {formatDateTimeDdMmYyyy(n.createdAt)}
                                </span>
                              </div>
                              <p className="text-xs text-zinc-800 dark:text-foreground leading-relaxed">
                                {n.content}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>
                </div>
              </ScrollArea>
            </Tabs>

            {/* Footer (Strict RBAC split: Admin Lock/Unlock Web vs Manager Policy Notice) */}
            <div className="px-6 py-4 border-t border-border shrink-0 flex items-center justify-between gap-3 flex-wrap">
              {mode === "admin" ? (
                customer.accountType === "web" ? (
                  <>
                    <span className="text-xs text-zinc-500">
                      Trạng thái TK Web:{" "}
                      <strong className="text-zinc-900 dark:text-foreground">
                        {customer.status === "active"
                          ? "Đang hoạt động"
                          : "Đang bị khóa"}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onRequestToggleLock(customer)}
                      className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                        customer.status === "active"
                          ? "bg-rose-600 hover:bg-rose-700 text-white"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      }`}
                    >
                      {customer.status === "active" ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Khóa tài khoản Web</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Mở khóa tài khoản Web</span>
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <span className="text-[11px] text-zinc-500">
                    Khách vãng lai chưa kích hoạt tài khoản Web — không áp dụng
                    thao tác khóa/mở đăng nhập.
                  </span>
                )
              ) : (
                <span className="text-[11px] text-zinc-500">
                  Thao tác khóa / mở khóa tài khoản khách hàng do Quản trị viên
                  thực hiện.
                </span>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
