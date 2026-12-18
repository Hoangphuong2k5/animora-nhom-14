"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Pill,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ROUTES } from "@/constants/config.constant";
import {
  DiseaseSeverity,
  ExpertPet,
  ExpertPetOwner,
  ExpertProfile,
  MedicalRecord,
  PrescriptionLine,
} from "@/types/expert.type";
import { useLivePrescriptionCatalog } from "@/hooks/expert/useLivePrescriptionCatalog";
import { formatExpertDisplayName } from "@/data/expertPortalData";
import { RxMedicationLinesTable } from "./RxMedicationLinesTable";

interface InteractiveRxPadProps {
  profile: ExpertProfile;
  pet?: ExpertPet;
  owner?: ExpertPetOwner | null;
  latestMedicalRecord?: MedicalRecord;
  onApplyLatestRecord?: () => void;
  diagnosis: string;
  onChangeDiagnosis: (d: string) => void;
  severity: DiseaseSeverity;
  onChangeSeverity: (s: DiseaseSeverity) => void;
  refillsAllowed: number;
  onChangeRefills: (r: number) => void;
  refillInstruction?: string;
  onChangeRefillInstruction?: (v: string) => void;
  lines: PrescriptionLine[];
  onAddLine: () => void;
  onRemoveLine: (idx: number) => void;
  onUpdateLine: (idx: number, patch: Partial<PrescriptionLine>) => void;
  note: string;
  onChangeNote: (n: string) => void;
  loading: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}

export function InteractiveRxPad({
  profile,
  pet,
  latestMedicalRecord,
  onApplyLatestRecord,
  diagnosis,
  onChangeDiagnosis,
  severity,
  onChangeSeverity,
  refillsAllowed,
  onChangeRefills,
  refillInstruction = "",
  onChangeRefillInstruction,
  lines,
  onAddLine,
  onRemoveLine,
  onUpdateLine,
  note,
  onChangeNote,
  loading,
  onSubmit,
  onCancel,
}: InteractiveRxPadProps) {
  const catalog = useLivePrescriptionCatalog(profile.id);

  const estimatedTotal = lines.reduce((sum, l) => {
    const med = catalog.find((m) => m.id === l.medicineId);
    const units = Math.max(1, Math.round(Number(l.quantity ?? 1) || 1));
    const unitPrice = med?.price ?? Number(l.unitPrice ?? 0);
    return sum + unitPrice * units;
  }, 0);

  const doctorDisplayName = formatExpertDisplayName(
    profile.fullName,
    profile.expertType
  );
  const licenseNumber = profile.licenseNumber || "CCHN-TY-2019-0842";

  return (
    <div className="rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
      {/* 1. CLEAN PRESCRIPTION DOCUMENT HEADER */}
      <div className="bg-[#6B1F2E] text-white px-5 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center text-[#FF7F6B] shrink-0">
            <Pill className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-heading font-extrabold text-base text-white truncate">
              Tờ Đơn Thuốc Chỉ Định Điều Trị
            </div>
            <p className="text-[11px] text-white/80 truncate">
              Bác sĩ kê đơn: <strong>{doctorDisplayName}</strong> • {lines.length} thuốc
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/70">
            Tạm tính
          </div>
          <div className="font-extrabold text-sm sm:text-base text-white tabular-nums">
            {estimatedTotal.toLocaleString("vi-VN")}đ
          </div>
        </div>
      </div>

      {/* 2. PRESCRIPTION BODY */}
      <div className="p-4 sm:p-5 space-y-4">
        {!latestMedicalRecord ? (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Bé chưa có Bệnh án SOAP cho ca khám này</div>
                <p className="text-[11px] opacity-90">
                  Cần hoàn tất Chặng 1 (Lập bệnh án SOAP) để đơn thuốc gắn với mã bệnh án hợp lệ.
                </p>
              </div>
            </div>
            <Link
              href={
                pet
                  ? `${ROUTES.EXPERT_HEALTH_RECORDS_NEW}?petId=${pet.id}`
                  : ROUTES.EXPERT_HEALTH_RECORDS_NEW
              }
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shrink-0"
            >
              ← Quay lại lập Bệnh án SOAP
            </Link>
          </div>
        ) : (
          <div className="px-3.5 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              Liên kết Bệnh án{" "}
              <strong className="font-mono">
                {latestMedicalRecord.recordCode || `#${latestMedicalRecord.id}`}
              </strong>{" "}
              ({latestMedicalRecord.date})
            </span>
          </div>
        )}

        {/* ZONE A: DIAGNOSIS & REFILL SAFETY */}
        <div className="p-4 rounded-2xl bg-zinc-50/70 dark:bg-muted/20 border border-zinc-200/80 dark:border-border space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-xs font-bold text-zinc-800 dark:text-foreground">
              Chẩn đoán ghi trên đơn thuốc <span className="text-rose-500">*</span>
            </label>

            {latestMedicalRecord && onApplyLatestRecord && (
              <button
                type="button"
                onClick={onApplyLatestRecord}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-zinc-200 dark:border-border bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] hover:bg-[#6B1F2E] hover:text-white hover:border-[#6B1F2E] transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[240px]">
                  Lấy từ Bệnh án: {latestMedicalRecord.diagnosis}
                </span>
              </button>
            )}
          </div>

          <input
            type="text"
            value={diagnosis}
            onChange={(e) => onChangeDiagnosis(e.target.value)}
            placeholder="Nhập chẩn đoán bệnh..."
            className="w-full h-9.5 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-semibold text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B]"
          />

          <div className="pt-2.5 border-t border-zinc-200/70 dark:border-border/70 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Quyền mua lại trực tuyến:
              </span>

              <div className="inline-flex items-center gap-1 rounded-xl p-1 bg-zinc-100 dark:bg-muted border border-zinc-200/70 dark:border-border">
                <button
                  type="button"
                  onClick={() => {
                    onChangeSeverity("mild");
                    if (refillsAllowed === 0) onChangeRefills(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                    severity === "mild"
                      ? "bg-white dark:bg-card text-zinc-900 dark:text-foreground shadow-2xs"
                      : "text-zinc-500 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
                  }`}
                >
                  <RefreshCw className="w-3 h-3 text-amber-600 shrink-0" />
                  <span>Bệnh nhẹ (Cho mua lại)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeSeverity("severe");
                    onChangeRefills(0);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                    severity === "severe"
                      ? "bg-rose-600 text-white shadow-2xs"
                      : "text-zinc-500 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
                  }`}
                >
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Bệnh nặng (Khóa 0 lượt)</span>
                </button>
              </div>
            </div>

            {severity === "mild" ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-muted-foreground">
                    Số lượt tái cấp:
                  </span>
                  <div className="inline-flex items-center gap-1.5 flex-wrap">
                    {[0, 1, 2, 3].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => onChangeRefills(r)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                          refillsAllowed === r
                            ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950"
                            : "bg-white dark:bg-card border border-zinc-200 dark:border-border text-zinc-700 dark:text-foreground hover:border-zinc-400"
                        }`}
                      >
                        {r} lượt
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      value={refillsAllowed}
                      onChange={(e) =>
                        onChangeRefills(
                          Math.max(0, parseInt(e.target.value, 10) || 0)
                        )
                      }
                      aria-label="Số lượt tái cấp tùy chỉnh"
                      className="w-14 h-7 px-2 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card text-center text-[11px] font-bold text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E]"
                    />
                  </div>
                </div>
                {onChangeRefillInstruction && (
                  <input
                    type="text"
                    value={refillInstruction}
                    onChange={(e) =>
                      onChangeRefillInstruction(e.target.value)
                    }
                    placeholder="Ghi chú tái mua của bác sĩ (tùy chọn)..."
                    className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-[11px] text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E]"
                  />
                )}
              </div>
            ) : (
              <div className="w-full px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-900/50 text-[11px] font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Ca bệnh nặng: Mặc định 0 lượt mua lại trực tuyến, khuyến cáo tái khám trực tiếp.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* ZONE B: MEDICATION LINES */}
        <RxMedicationLinesTable
          pet={pet}
          catalog={catalog}
          lines={lines}
          onAddLine={onAddLine}
          onRemoveLine={onRemoveLine}
          onUpdateLine={onUpdateLine}
        />

        {/* ZONE C: DOCTOR ADVICE, SUMMARY & ACTIONS */}
        <div className="pt-3 border-t border-zinc-100 dark:border-border/70 space-y-3.5">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-800 dark:text-foreground block">
              Lời dặn của Bác sĩ trên tờ đơn thuốc
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="VD: Đeo loa chống liếm trong suốt thời gian điều trị. Liên hệ bác sĩ nếu có dấu hiệu bất thường..."
              className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B]"
            />
          </div>

          <div className="px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-muted/30 border border-zinc-200/80 dark:border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] text-zinc-600 dark:text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
              <span>
                Ký số hành nghề <strong className="font-mono text-zinc-800 dark:text-foreground">{licenseNumber}</strong> — mở khóa đơn trên tài khoản chủ nuôi.
              </span>
            </div>

            <div className="text-right shrink-0 flex sm:block items-baseline justify-between gap-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Tổng tạm tính
              </div>
              <div className="text-base font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums">
                {estimatedTotal.toLocaleString("vi-VN")}đ
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold border border-zinc-200 dark:border-border text-zinc-600 dark:text-muted-foreground hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer"
            >
              Hủy
            </button>

            <button
              type="button"
              onClick={onSubmit}
              disabled={loading}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-extrabold bg-[#6B1F2E] text-white hover:bg-[#521723] disabled:opacity-50 transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4 text-[#FF7F6B]" />
              <span>
                {loading
                  ? "Đang ký số & phát hành..."
                  : "Ký Số & Phát Hành Đơn Thuốc"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
