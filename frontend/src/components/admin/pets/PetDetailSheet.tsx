/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  FileText,
  History,
  Lock,
  Pill,
  RotateCcw,
  Scale,
  ShieldCheck,
  Stethoscope,
  Syringe,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { computeWeightTrend } from "@/data/petProfilesData";
import { exportPetHealthRecordPrintPdf } from "@/utils/petPdfPrint";
import {
  getFallbackPetPhotoV15,
  type PetCareItemRecord,
  type PetDirectoryMode,
  type UnifiedPetRecord,
} from "@/policies/petDirectoryPolicy";
import {
  formatDateDdMmYyyy,
  formatDateTimeDdMmYyyy,
} from "@/utils/dateFormat";

interface PetDetailSheetProps {
  selectedPet: UnifiedPetRecord | null;
  mode: PetDirectoryMode;
  onRequestRestorePet?: (pet: UnifiedPetRecord) => void;
  onClose: () => void;
}

function renderCareDueBadge(item: PetCareItemRecord) {
  if (item.computedStatus === "overdue") {
    const overdueDays = Math.abs(item.daysDiff ?? 0);
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
        Quá hạn {overdueDays} ngày
      </span>
    );
  }
  if (item.computedStatus === "upcoming" && item.daysDiff !== null) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
        {item.daysDiff === 0 ? "Đến hạn hôm nay" : `Còn ${item.daysDiff} ngày`}
      </span>
    );
  }
  return (
    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
      {item.type === "vaccine"
        ? "Đã tiêm"
        : item.type === "deworm"
        ? "Đã tẩy giun"
        : "Đã hoàn thành"}
    </span>
  );
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")}đ`;
}

export function PetDetailSheet({
  selectedPet,
  mode,
  onRequestRestorePet,
  onClose,
}: PetDetailSheetProps) {
  const [activeTab, setActiveTab] = useState("overview");
  const canRestore = mode === "manager";
  const routePrefix = mode === "manager" ? "/manager" : "/admin";

  const weightTrendForPdf = useMemo(() => {
    if (!selectedPet) return null;
    return computeWeightTrend(selectedPet.pdfPayload.weightLogs, "vi");
  }, [selectedPet]);

  const handleExportPdf = () => {
    if (!selectedPet || !weightTrendForPdf) return;
    const ok = exportPetHealthRecordPrintPdf({
      pet: selectedPet.pdfPayload.profile,
      lang: "vi",
      weightTrend: weightTrendForPdf,
      petRecords: selectedPet.pdfPayload.careRecords,
      medicalRecords: selectedPet.pdfPayload.medicalRecords,
      prescriptions: selectedPet.pdfPayload.prescriptions,
    });
    if (!ok) {
      toast.error(
        "Trình duyệt đang chặn cửa sổ in PDF. Vui lòng bật cho phép popup rồi bấm Xuất lại!"
      );
      return;
    }
    toast.success(
      `Đã mở bản in Sổ sức khỏe chuẩn A4 cho bé ${selectedPet.name}!`
    );
  };

  return (
    <Sheet
      open={Boolean(selectedPet)}
      onOpenChange={(open) => {
        if (!open) {
          setActiveTab("overview");
          onClose();
        }
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-2xl p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
      >
        {selectedPet && (
          <>
            {/* Header */}
            <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
              <div className="flex items-center gap-3.5">
                <img
                  src={selectedPet.photo || getFallbackPetPhotoV15(selectedPet.species)}
                  alt={selectedPet.name}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = getFallbackPetPhotoV15(
                      selectedPet.species
                    );
                  }}
                  className="w-14 h-14 rounded-2xl object-cover border-2 border-[#FF7F6B] shrink-0"
                />
                <div className="min-w-0">
                  <SheetTitle className="text-base font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2 flex-wrap">
                    <span>{selectedPet.name}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#6B1F2E]/10 text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {selectedPet.species}
                    </span>
                    {selectedPet.isHidden && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        Đang ẩn bởi KH
                      </span>
                    )}
                    {selectedPet.medicalLocked ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                        <Lock className="w-3 h-3" />
                        BS đã khóa y tế
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300">
                        Khách tự khai
                      </span>
                    )}
                  </SheetTitle>
                  <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                    {selectedPet.breed} · {selectedPet.weight} kg ·{" "}
                    {selectedPet.age} · {selectedPet.gender} ·{" "}
                    {selectedPet.neutered ? "Đã triệt sản" : "Chưa triệt sản"}
                  </SheetDescription>
                </div>
              </div>
            </SheetHeader>

            {/* 5-Tab Workspace */}
            <Tabs
              value={activeTab}
              onValueChange={(val) => {
                if (val) setActiveTab(val);
              }}
              className="flex-1 min-h-0 flex flex-col gap-0"
            >
              <div className="px-6 py-2.5 border-b border-border bg-zinc-50/70 dark:bg-muted/30 shrink-0 overflow-x-auto">
                <TabsList className="h-auto! w-full grid grid-cols-5 gap-1 bg-zinc-100/90 dark:bg-muted p-1 rounded-2xl">
                  <TabsTrigger
                    value="overview"
                    className="px-2 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Tổng quan
                  </TabsTrigger>
                  <TabsTrigger
                    value="vaccines"
                    className="px-2 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Tiêm chủng
                  </TabsTrigger>
                  <TabsTrigger
                    value="clinical"
                    className="px-2 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Bệnh án ({selectedPet.medicalHistory.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="bookings"
                    className="px-2 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Lịch hẹn ({selectedPet.bookings.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="audit"
                    className="px-2 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                  >
                    Audit Y tế
                  </TabsTrigger>
                </TabsList>
              </div>

              <ScrollArea className="flex-1 min-h-0 overflow-hidden">
                <div className="p-6 text-xs">
                  {/* TAB 1: TỔNG QUAN & 4 TRƯỜNG Y TẾ + 3 NGUỒN CÂN + CUSTOMER NOTES */}
                  <TabsContent value="overview" className="mt-0 space-y-5">
                    {/* Owner Card with Deep-link */}
                    <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <span className="text-[10px] text-zinc-400 block font-semibold uppercase">
                          Chủ nuôi (
                          {selectedPet.sourceChannel === "walk_in"
                            ? "Khách vãng lai Quầy LT"
                            : "Tài khoản Web"}
                          )
                        </span>
                        <div className="font-bold text-sm text-zinc-900 dark:text-foreground">
                          {selectedPet.ownerName}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {selectedPet.ownerPhone || "Chưa có SĐT"}
                          {selectedPet.ownerEmail
                            ? ` · ${selectedPet.ownerEmail}`
                            : ""}
                        </div>
                      </div>

                      {selectedPet.ownerPhone && (
                        <Link
                          href={`${routePrefix}/customers?q=${encodeURIComponent(
                            selectedPet.ownerPhone
                          )}`}
                          className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-100 dark:hover:bg-muted text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] inline-flex items-center gap-1"
                        >
                          <span>Xem hồ sơ chủ nuôi</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>

                    {/* Hidden Pet Status + Manager Restore */}
                    {selectedPet.isHidden && (
                      <div className="p-4 rounded-2xl bg-amber-500/8 border border-amber-500/30 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-bold text-amber-800 dark:text-amber-300">
                            Hồ sơ đang bị khách hàng ẩn (xóa mềm)
                          </span>
                          {canRestore && onRequestRestorePet ? (
                            <button
                              type="button"
                              onClick={() => onRequestRestorePet(selectedPet)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Khôi phục thú cưng</span>
                            </button>
                          ) : (
                            <span className="text-[10px] italic text-zinc-500">
                              Chỉ Quản lý được khôi phục (Admin chỉ xem)
                            </span>
                          )}
                        </div>
                        {selectedPet.hiddenReason && (
                          <p className="text-[11px] text-amber-800 dark:text-amber-200">
                            <strong>Lý do KH ẩn:</strong>{" "}
                            {selectedPet.hiddenReason}
                          </p>
                        )}
                        {selectedPet.hiddenAt && (
                          <p className="text-[10px] text-zinc-500">
                            Thời điểm ẩn:{" "}
                            {formatDateTimeDdMmYyyy(selectedPet.hiddenAt)}
                          </p>
                        )}
                      </div>
                    )}

                    {/* 4 Trường Y tế (Module 1 — Chủ sở hữu là Bác sĩ) */}
                    <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          <span>4 Trường Y Tế Chuyên Môn</span>
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            selectedPet.medicalLocked
                              ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                              : "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {selectedPet.medicalLocked
                            ? `BS đã xác thực & khóa${
                                selectedPet.medicalLockedBy
                                  ? ` (${selectedPet.medicalLockedBy})`
                                  : ""
                              }`
                            : "Dữ liệu do khách khai ban đầu"}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="p-3 rounded-xl bg-rose-50/80 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 text-rose-900 dark:text-rose-200">
                          <div className="flex items-center gap-1 font-bold text-[11px] mb-0.5">
                            <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                            <span>1. Tiền sử dị ứng</span>
                          </div>
                          <p className="text-[11px]">{selectedPet.allergies}</p>
                        </div>

                        <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/40 text-sky-900 dark:text-sky-200">
                          <div className="font-bold text-[11px] mb-0.5">
                            2. Hành vi đặc biệt
                          </div>
                          <p className="text-[11px]">
                            {selectedPet.behaviorNotes}
                          </p>
                        </div>

                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border">
                          <div className="text-[10px] text-zinc-400 font-semibold">
                            3. Cân nặng chính thức
                          </div>
                          <div className="font-extrabold text-sm text-zinc-900 dark:text-foreground mt-0.5">
                            {selectedPet.weight} kg
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border">
                          <div className="text-[10px] text-zinc-400 font-semibold">
                            4. Tình trạng triệt sản
                          </div>
                          <div className="font-extrabold text-sm text-zinc-900 dark:text-foreground mt-0.5">
                            {selectedPet.neutered
                              ? "Đã triệt sản"
                              : "Chưa triệt sản"}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Đối chiếu 3 nguồn cân nặng (BR-PET-03) */}
                    <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                          <Scale className="w-4 h-4 text-[#FF7F6B]" />
                          <span>Đối Chiếu 3 Nguồn Cân Nặng</span>
                        </h4>
                        <span className="text-[10px] text-zinc-400">
                          Cân quầy LT không ghi đè khóa y tế BS
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/60 dark:border-border">
                          <div className="text-[10px] text-zinc-400">
                            Khách khai ban đầu
                          </div>
                          <div className="font-extrabold text-sm text-zinc-800 dark:text-foreground mt-0.5">
                            {selectedPet.weightComparison.declaredWeightKg !==
                            null
                              ? `${selectedPet.weightComparison.declaredWeightKg} kg`
                              : "—"}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-sky-500/8 border border-sky-500/25">
                          <div className="text-[10px] text-sky-700 dark:text-sky-300 font-semibold">
                            BS khóa y tế 🔒
                          </div>
                          <div className="font-extrabold text-sm text-sky-800 dark:text-sky-200 mt-0.5">
                            {selectedPet.weightComparison.vetLockedWeightKg !==
                            null
                              ? `${selectedPet.weightComparison.vetLockedWeightKg} kg`
                              : "Chưa khóa"}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-amber-500/8 border border-amber-500/25">
                          <div className="text-[10px] text-amber-700 dark:text-amber-300 font-semibold">
                            Cân thực tế quầy LT
                          </div>
                          <div className="font-extrabold text-sm text-amber-800 dark:text-amber-200 mt-0.5">
                            {selectedPet.weightComparison
                              .counterActualWeightKg !== null
                              ? `${selectedPet.weightComparison.counterActualWeightKg} kg`
                              : "Chưa cân quầy"}
                          </div>
                          {selectedPet.weightComparison.counterBookingCode && (
                            <div className="text-[9px] font-mono text-zinc-500 mt-0.5">
                              {selectedPet.weightComparison.counterBookingCode}
                            </div>
                          )}
                        </div>
                      </div>

                      {selectedPet.weightComparison.history.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <div className="text-[10px] font-bold uppercase text-zinc-400">
                            6 lần cân gần nhất
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            {selectedPet.weightComparison.history.map((w) => (
                              <div
                                key={w.id}
                                className="px-2.5 py-1.5 rounded-xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/60 dark:border-border flex items-center justify-between text-[11px]"
                              >
                                <span className="font-mono text-zinc-500">
                                  {formatDateDdMmYyyy(w.date)}
                                </span>
                                <strong className="text-zinc-900 dark:text-foreground">
                                  {w.kg} kg
                                </strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Customer Notes (append-only) phân rõ Chờ BS vs Đã hợp nhất */}
                    <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/70 dark:border-border space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-zinc-900 dark:text-foreground">
                          Ghi Chú Bổ Sung Từ Khách Hàng (
                          {selectedPet.customerNotes.length})
                        </h4>
                        {selectedPet.unconfirmedCustomerNotesCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            {selectedPet.unconfirmedCustomerNotesCount} chờ BS xác nhận
                          </span>
                        )}
                      </div>

                      {selectedPet.customerNotes.length === 0 ? (
                        <p className="text-[11px] text-zinc-400 italic">
                          Chưa có ghi chú bổ sung nào từ khách hàng.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedPet.customerNotes.map((note) => (
                            <div
                              key={note.id}
                              className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-zinc-800 dark:text-foreground">
                                  &ldquo;{note.content || note.text}&rdquo;
                                </span>
                                <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                                  {formatDateTimeDdMmYyyy(note.createdAt)}
                                </span>
                              </div>
                              {note.confirmedByExpert ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>
                                    Đã hợp nhất vào{" "}
                                    {note.confirmedTarget === "behaviors"
                                      ? "Hành vi chính thức"
                                      : "Dị ứng chính thức"}
                                    {note.confirmedByName
                                      ? ` (${note.confirmedByName})`
                                      : ""}
                                  </span>
                                </span>
                              ) : (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                  Chờ Bác sĩ xác nhận 1-click
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  {/* TAB 2: TIÊM CHỦNG, TẨY GIUN & LỊCH NHẮC ĐỘNG */}
                  <TabsContent value="vaccines" className="mt-0 space-y-5">
                    <div>
                      <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2.5 flex items-center gap-1.5">
                        <Syringe className="w-4 h-4 text-[#FF7F6B]" />
                        <span>
                          Lịch Sử Tiêm Phòng Vaccine ({selectedPet.vaccines.length})
                        </span>
                      </h4>
                      {selectedPet.vaccines.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Chưa có bản ghi tiêm phòng nào.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedPet.vaccines.map((v) => (
                            <div
                              key={v.id}
                              className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border flex items-start justify-between gap-3"
                            >
                              <div className="space-y-0.5">
                                <div className="font-bold text-zinc-900 dark:text-foreground">
                                  {v.name}
                                </div>
                                <div className="text-[11px] text-zinc-500">
                                  {v.doctor} · Tiêm: {formatDateDdMmYyyy(v.date)}
                                </div>
                                {v.notes && (
                                  <p className="text-[11px] text-zinc-400">
                                    {v.notes}
                                  </p>
                                )}
                              </div>
                              <div className="text-right shrink-0 space-y-1">
                                {renderCareDueBadge(v)}
                                {v.nextDueDate && (
                                  <div className="text-[10px] text-zinc-400">
                                    Mũi nhắc: {formatDateDdMmYyyy(v.nextDueDate)}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2.5 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        <span>
                          Sổ Tẩy Giun &amp; Ký Sinh Trùng (
                          {selectedPet.deworms.length})
                        </span>
                      </h4>
                      {selectedPet.deworms.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Chưa có bản ghi tẩy giun nào.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedPet.deworms.map((dw) => (
                            <div
                              key={dw.id}
                              className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border flex items-start justify-between gap-3"
                            >
                              <div>
                                <div className="font-bold text-zinc-900 dark:text-foreground">
                                  {dw.name}
                                </div>
                                <div className="text-[11px] text-zinc-500">
                                  Ngày dùng: {formatDateDdMmYyyy(dw.date)}
                                </div>
                              </div>
                              <div className="text-right shrink-0 space-y-1">
                                {renderCareDueBadge(dw)}
                                {dw.nextDueDate && (
                                  <div className="text-[10px] text-zinc-400">
                                    Kỳ tiếp: {formatDateDdMmYyyy(dw.nextDueDate)}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2.5 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#FF7F6B]" />
                        <span>
                          Lịch Nhắc Chăm Sóc Sắp Tới / Quá Hạn (
                          {selectedPet.upcomingReminders.length})
                        </span>
                      </h4>
                      {selectedPet.upcomingReminders.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Tất cả lịch chăm sóc đều đang đúng hạn.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedPet.upcomingReminders.map((rem) => (
                            <div
                              key={rem.id}
                              className="p-3 rounded-2xl bg-[#6B1F2E]/5 dark:bg-[#6B1F2E]/15 border border-[#6B1F2E]/15 flex items-center justify-between gap-2"
                            >
                              <div>
                                <div className="font-bold text-zinc-900 dark:text-foreground">
                                  {rem.name}
                                </div>
                                {rem.nextDueDate && (
                                  <div className="text-[10px] text-zinc-500">
                                    Hạn: {formatDateDdMmYyyy(rem.nextDueDate)}
                                  </div>
                                )}
                              </div>
                              {renderCareDueBadge(rem)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  {/* TAB 3: BỆNH ÁN SOAP & ĐƠN THUỐC ĐIỆN TỬ */}
                  <TabsContent value="clinical" className="mt-0 space-y-5">
                    <div>
                      <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2.5 flex items-center gap-1.5">
                        <Stethoscope className="w-4 h-4 text-sky-600" />
                        <span>
                          Bệnh Án Lâm Sàng SOAP ({selectedPet.medicalHistory.length})
                        </span>
                      </h4>
                      {selectedPet.medicalHistory.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Chưa ghi nhận bệnh án khám bệnh lâm sàng.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {selectedPet.medicalHistory.map((m) => (
                            <div
                              key={m.id}
                              className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-zinc-900 dark:text-foreground">
                                    {m.diagnosis}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      m.severity === "severe"
                                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                                        : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                                    }`}
                                  >
                                    {m.severity === "severe"
                                      ? "Bệnh nặng"
                                      : "Nhẹ / Theo dõi"}
                                  </span>
                                </div>
                                <span className="font-mono text-[10px] text-zinc-400">
                                  {formatDateDdMmYyyy(m.date)}
                                </span>
                              </div>
                              <div className="text-[11px] text-zinc-600 dark:text-foreground/80">
                                <strong>Triệu chứng:</strong> {m.symptoms}
                              </div>
                              <div className="text-[11px] text-zinc-500 flex flex-wrap gap-3">
                                <span>Cân khám: <strong>{m.weightKg} kg</strong></span>
                                <span>Nhiệt độ: <strong>{m.temperatureC}°C</strong></span>
                                <span>Phụ trách: <strong>{m.doctorName}</strong></span>
                              </div>
                              {m.note && (
                                <div className="text-[11px] text-zinc-600 dark:text-muted-foreground">
                                  <strong>Lời dặn BS:</strong> {m.note}
                                </div>
                              )}
                              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap text-[10px]">
                                {m.revisitDate ? (
                                  <span className="text-[#6B1F2E] dark:text-[#FF7F6B] font-semibold">
                                    Hẹn tái khám: {formatDateDdMmYyyy(m.revisitDate)}
                                  </span>
                                ) : (
                                  <span />
                                )}
                                {m.appointmentCode && (
                                  <Link
                                    href={`${routePrefix}/bookings?code=${encodeURIComponent(
                                      m.appointmentCode
                                    )}`}
                                    className="font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
                                  >
                                    <span>Ca {m.appointmentCode}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </Link>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="font-bold text-zinc-900 dark:text-foreground mb-2.5 flex items-center gap-1.5">
                        <Pill className="w-4 h-4 text-amber-600" />
                        <span>
                          Đơn Thuốc Điện Tử Đã Kê (
                          {selectedPet.prescriptions.length})
                        </span>
                      </h4>
                      {selectedPet.prescriptions.length === 0 ? (
                        <p className="text-zinc-400 italic">
                          Chưa có đơn thuốc điện tử nào được phát hành.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {selectedPet.prescriptions.map((rx) => (
                            <div
                              key={rx.id}
                              className="p-3.5 rounded-2xl bg-amber-500/8 border border-amber-500/25 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2 flex-wrap">
                                <div>
                                  <div className="font-mono font-extrabold text-zinc-900 dark:text-foreground">
                                    {rx.code} · {rx.diagnosis}
                                  </div>
                                  <div className="text-[11px] text-zinc-500">
                                    {rx.doctorName} · Ngày kê:{" "}
                                    {formatDateDdMmYyyy(rx.issuedAt.slice(0, 10))}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      String(rx.counterPaymentStatus || "").toUpperCase() ===
                                      "PAID_AT_COUNTER"
                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                        : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                    }`}
                                  >
                                    {String(rx.counterPaymentStatus || "").toUpperCase() ===
                                    "PAID_AT_COUNTER"
                                      ? "Đã thu tại quầy"
                                      : "Chờ thu tại quầy"}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      rx.severity === "severe"
                                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                                        : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                                    }`}
                                  >
                                    {rx.severity === "severe"
                                      ? "Bệnh nặng (Khóa 0 lượt mua lại)"
                                      : `Mua lại: ${rx.refillsUsed}/${rx.refillsAllowed} lượt`}
                                  </span>
                                </div>
                              </div>

                              <div className="space-y-1">
                                {rx.lines.map((line, idx) => (
                                  <div
                                    key={`${rx.id}-${idx}`}
                                    className="p-2 rounded-xl bg-white/80 dark:bg-card border border-amber-500/15 text-[11px] flex items-start justify-between gap-2"
                                  >
                                    <div>
                                      <div className="font-bold text-zinc-900 dark:text-foreground">
                                        {line.medicineName}{" "}
                                        <span className="text-[#6B1F2E] dark:text-[#FF7F6B] font-extrabold">
                                          × {Math.max(1, Number(line.quantity ?? 1))}{" "}
                                          {line.unit || "đơn vị"}
                                        </span>
                                      </div>
                                      <div className="text-zinc-500">
                                        Liều: {line.dosage} · {line.days} ngày ·{" "}
                                        {line.instruction}
                                      </div>
                                    </div>
                                    {typeof line.lineTotal === "number" && line.lineTotal > 0 && (
                                      <span className="font-mono font-bold text-zinc-800 dark:text-foreground shrink-0">
                                        {line.lineTotal.toLocaleString("vi-VN")}đ
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  {/* TAB 4: LỊCH HẸN & DỊCH VỤ CỦA RIÊNG BÉ (OPTION C) */}
                  <TabsContent value="bookings" className="mt-0 space-y-3">
                    <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#FF7F6B]" />
                      <span>
                        Lịch Sử Khám &amp; Dịch Vụ Của Bé {selectedPet.name} (
                        {selectedPet.bookings.length})
                      </span>
                    </h4>
                    {selectedPet.bookings.length === 0 ? (
                      <p className="text-zinc-400 italic py-6 text-center">
                        Chưa ghi nhận lịch hẹn dịch vụ nào gắn với bé này.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {selectedPet.bookings.map((bk) => (
                          <div
                            key={bk.id}
                            className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Link
                                  href={`${routePrefix}/bookings?code=${encodeURIComponent(
                                    bk.code
                                  )}`}
                                  className="font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1"
                                >
                                  <span>{bk.code}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200/70 dark:bg-muted text-zinc-700 dark:text-zinc-300">
                                  {bk.channel === "counter"
                                    ? "Quầy LT"
                                    : "Online"}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/12 text-sky-700 dark:text-sky-300">
                                  {bk.status}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-zinc-500">
                                {formatDateDdMmYyyy(bk.date)} · {bk.timeSlot}
                              </span>
                            </div>

                            <div className="font-semibold text-zinc-900 dark:text-foreground">
                              {bk.service}
                            </div>
                            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-zinc-500">
                              <span>Phụ trách: {bk.staffName}</span>
                              <span>
                                Giá:{" "}
                                <strong className="text-zinc-900 dark:text-foreground">
                                  {formatVnd(
                                    bk.adjustedPrice ?? bk.estimatedPrice
                                  )}
                                </strong>{" "}
                                ({bk.paymentState === "paid" ? "Đã thanh toán" : bk.paymentState})
                              </span>
                            </div>

                            {typeof bk.actualWeightKg === "number" &&
                              bk.actualWeightKg > 0 && (
                                <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300">
                                  Cân thực tế tại quầy LT:{" "}
                                  <strong>{bk.actualWeightKg} kg</strong>
                                  {bk.adjustedPrice &&
                                  bk.adjustedPrice !== bk.estimatedPrice
                                    ? ` · Điều chỉnh giá: ${formatVnd(
                                        bk.estimatedPrice
                                      )} → ${formatVnd(bk.adjustedPrice)}`
                                    : ""}
                                </div>
                              )}
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>

                  {/* TAB 5: AUDIT LOG Y TẾ & ẨN / KHÔI PHỤC CỦA RIÊNG BÉ */}
                  <TabsContent value="audit" className="mt-0 space-y-4">
                    <h4 className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                      <History className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                      <span>
                        Nhật Ký Thay Đổi Y Tế &amp; Hồ Sơ Bé {selectedPet.name}
                      </span>
                    </h4>

                    {(selectedPet.restoredAt || selectedPet.hiddenAt) && (
                      <div className="p-3.5 rounded-2xl bg-emerald-500/8 border border-emerald-500/25 space-y-1 text-[11px]">
                        <div className="font-bold text-emerald-800 dark:text-emerald-300">
                          Vết Ẩn / Khôi phục gần nhất
                        </div>
                        {selectedPet.hiddenAt && (
                          <div>
                            • Khách hàng ẩn lúc{" "}
                            <strong>
                              {formatDateTimeDdMmYyyy(selectedPet.hiddenAt)}
                            </strong>
                            {selectedPet.hiddenReason
                              ? ` — Lý do: "${selectedPet.hiddenReason}"`
                              : ""}
                          </div>
                        )}
                        {selectedPet.restoredAt && (
                          <div>
                            • Quản lý ({selectedPet.restoredBy || "QL"}) khôi phục lúc{" "}
                            <strong>
                              {formatDateTimeDdMmYyyy(selectedPet.restoredAt)}
                            </strong>
                            {selectedPet.restoredReason
                              ? ` — Lý do: "${selectedPet.restoredReason}"`
                              : ""}
                          </div>
                        )}
                      </div>
                    )}

                    {selectedPet.medicalAuditLogs.length === 0 ? (
                      <div className="py-8 text-center text-zinc-400 italic">
                        Chưa có lượt chỉnh sửa 4 trường y tế nào từ Bác sĩ cho bé này.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {selectedPet.medicalAuditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <strong className="text-zinc-900 dark:text-foreground">
                                {log.updatedByExpertName}
                              </strong>
                              <span className="font-mono text-[10px] text-zinc-400">
                                {formatDateTimeDdMmYyyy(log.updatedAt)}
                              </span>
                            </div>
                            <div className="text-[10px] text-zinc-500">
                              Nguồn:{" "}
                              {log.source === "clinical_exam"
                                ? "Phiếu khám SOAP"
                                : log.source === "customer_note_confirm"
                                ? "Xác nhận 1-click ghi chú KH"
                                : "Cập nhật hồ sơ y tế"}
                            </div>
                            {log.changes.map((ch, idx) => (
                              <div
                                key={`${log.id}-${idx}`}
                                className="text-[11px] text-zinc-700 dark:text-zinc-300"
                              >
                                • <span className="font-semibold">{ch.label}:</span>{" "}
                                <span className="line-through text-zinc-400">
                                  {ch.oldValue}
                                </span>{" "}
                                →{" "}
                                <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">
                                  {ch.newValue}
                                </strong>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                </div>
              </ScrollArea>
            </Tabs>

            {/* Footer — Real A4 PDF Export */}
            <div className="px-6 py-4 border-t border-border shrink-0 flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-zinc-400" />
                <span>Chế độ chỉ xem dữ liệu y khoa (BS làm chủ 4 trường y tế)</span>
              </span>
              <button
                type="button"
                onClick={handleExportPdf}
                className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Xuất Sổ Sức Khỏe (PDF)</span>
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
