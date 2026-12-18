"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  Hash,
  Pill,
  Plus,
  Scale,
  Stethoscope,
  Thermometer,
  UserRound,
} from "lucide-react";
import { MedicalRecord, Prescription } from "@/types/expert.type";
import { VetOnly } from "@/components/expert/VetOnly";
import { ROUTES } from "@/constants/config.constant";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";

interface ClinicalRecordCardProps {
  petId?: string;
  petName?: string;
  records: MedicalRecord[];
  prescriptions?: Prescription[];
}

export function ClinicalRecordCard({
  petId,
  petName,
  records,
  prescriptions = [],
}: ClinicalRecordCardProps) {
  const matchedRxIds = new Set<string>();

  const getLinkedPrescriptions = (rec: MedicalRecord) => {
    const matched = prescriptions.filter(
      (rx) =>
        (rx.medicalRecordId && rx.medicalRecordId === rec.id) ||
        (rec.appointmentId &&
          rx.appointmentId &&
          rx.appointmentId === rec.appointmentId)
    );
    matched.forEach((rx) => matchedRxIds.add(rx.id));
    return matched;
  };

  const renderPrescriptionBlock = (rx: Prescription) => {
    const isPaidAtCounter =
      String(rx.counterPaymentStatus || "").toUpperCase() === "PAID_AT_COUNTER";
    const total =
      rx.totalAmount ??
      rx.lines.reduce(
        (sum, l) =>
          sum +
          Number(
            l.lineTotal ??
              Number(l.unitPrice ?? 0) * Math.max(1, Number(l.quantity ?? 1))
          ),
        0
      );

    return (
      <div
        key={rx.id}
        className="mt-2.5 p-3 rounded-xl border border-[#6B1F2E]/20 dark:border-[#FF7F6B]/25 bg-[#FFF4E8]/65 dark:bg-[#2A0C14]/55 space-y-2"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Pill className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span className="font-mono font-extrabold text-[11px] text-[#6B1F2E] dark:text-[#FF7F6B]">
              Đơn thuốc {rx.code}
            </span>
            {rx.issuedAt && (
              <span className="text-[10px] text-zinc-400 dark:text-muted-foreground">
                • {formatDateDdMmYyyy(rx.issuedAt)}
              </span>
            )}
            {rx.doctorName && (
              <span className="text-[10px] text-zinc-500 dark:text-muted-foreground">
                • BS {rx.doctorName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                isPaidAtCounter
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
              }`}
            >
              {isPaidAtCounter ? (
                <>
                  <CheckCircle2 className="w-3 h-3" />
                  Đã thu tại quầy
                </>
              ) : (
                <>
                  <Clock className="w-3 h-3" />
                  Chờ thu tại quầy
                </>
              )}
            </span>
            {total > 0 && (
              <span className="font-mono font-extrabold text-[11px] text-[#6B1F2E] dark:text-[#FF7F6B]">
                {total.toLocaleString("vi-VN")}đ
              </span>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          {rx.lines.map((line, idx) => {
            const qty = Math.max(1, Number(line.quantity ?? 1));
            const lineTotal = Number(
              line.lineTotal ?? Number(line.unitPrice ?? 0) * qty
            );
            return (
              <div
                key={`${rx.id}-${idx}`}
                className="p-2.5 rounded-lg bg-white/95 dark:bg-card border border-zinc-200/70 dark:border-border flex items-start justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-zinc-900 dark:text-foreground">
                    {line.medicineName || `Thuốc #${line.medicineId}`}{" "}
                    <span className="text-[#6B1F2E] dark:text-[#FF7F6B] font-extrabold">
                      × {qty} {line.unit || "đơn vị"}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-500 dark:text-muted-foreground">
                    Liều: <strong className="text-zinc-700 dark:text-foreground/85">{line.dosage}</strong> •{" "}
                    {line.days} ngày • {line.instruction}
                  </div>
                </div>
                {lineTotal > 0 && (
                  <span className="font-mono font-bold text-zinc-700 dark:text-foreground/85 shrink-0">
                    {lineTotal.toLocaleString("vi-VN")}đ
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderedRecords = records.map((rec) => ({
    rec,
    linkedRx: getLinkedPrescriptions(rec),
  }));
  const unmatchedPrescriptions = prescriptions.filter(
    (rx) => !matchedRxIds.has(rx.id)
  );

  const newExamHref = petId
    ? `${ROUTES.EXPERT_HEALTH_RECORDS_NEW}?petId=${petId}`
    : ROUTES.EXPERT_HEALTH_RECORDS_NEW;

  return (
    <VetOnly>
      <section className="rounded-3xl border border-zinc-200/80 dark:border-border bg-white/90 dark:bg-card/85 backdrop-blur-md p-5 space-y-4 shadow-xs">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-2.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] flex items-center justify-center shrink-0">
              <Stethoscope className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-heading font-extrabold text-sm sm:text-base text-zinc-900 dark:text-foreground">
                Bệnh Án Lâm Sàng &amp; Thuốc Kê Đồng Bộ
              </h3>
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground">
                  {records.length} phiếu khám
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF4E8] dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
                  {prescriptions.length} đơn thuốc
                </span>
              </div>
            </div>
          </div>

          <Link
            href={ROUTES.EXPERT_PRESCRIPTIONS}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline"
          >
            <span>Xem tất cả đơn thuốc</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Body */}
        {records.length === 0 && unmatchedPrescriptions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#EBCFC6] dark:border-border bg-[#FAF6F0]/55 dark:bg-muted/25 py-8 px-5 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white dark:bg-card border border-[#EBCFC6]/80 dark:border-border shadow-xs flex items-center justify-center text-[#6B1F2E] dark:text-[#FF7F6B]">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-sm">
              <p className="text-xs font-extrabold text-zinc-800 dark:text-foreground">
                Chưa có bệnh án lâm sàng cho{" "}
                {petName ? `bé ${petName}` : "thú cưng này"}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-muted-foreground leading-relaxed">
                Lập phiếu khám SOAP để ghi nhận sinh hiệu, chẩn đoán, phác đồ điều trị và tự động liên kết đơn thuốc điện tử.
              </p>
            </div>
            <Link
              href={newExamHref}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#6B1F2E] text-white hover:bg-[#521723] transition-colors shadow-sm shadow-[#6B1F2E]/20"
            >
              <Plus className="w-3.5 h-3.5 text-[#FF7F6B]" />
              <span>Ghi bệnh án khám bệnh</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-3.5">
            {renderedRecords.map(({ rec, linkedRx }) => (
              <article
                key={rec.id}
                className="p-4 rounded-2xl border border-zinc-200/85 dark:border-border bg-zinc-50/60 dark:bg-muted/35 hover:border-[#EBCFC6] dark:hover:border-border/90 transition-colors space-y-3 text-xs"
              >
                {/* Top Row: Diagnosis + Badges + Actions */}
                <div className="flex items-start justify-between gap-2.5 flex-wrap">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-heading font-extrabold text-sm text-zinc-900 dark:text-foreground">
                        {rec.diagnosis}
                      </h4>
                      {rec.recordCode && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-card border border-zinc-200/80 dark:border-border text-zinc-600 dark:text-zinc-300 font-bold">
                          {rec.recordCode}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          rec.severity === "mild"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                        }`}
                      >
                        {rec.severity === "mild"
                          ? "Mức độ nhẹ"
                          : "Mức độ nặng • Cần tái khám"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-muted-foreground">
                      <Calendar className="w-3 h-3" />
                      <span>Ngày khám: {formatDateDdMmYyyy(rec.date)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {rec.appointmentId && (
                      <Link
                        href={`${ROUTES.EXPERT_HEALTH_RECORDS_NEW}?petId=${rec.petId || petId || ""}&appointmentId=${rec.appointmentId}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-[11px] font-bold text-zinc-700 dark:text-foreground hover:border-[#6B1F2E]/40 transition-colors"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Sửa SOAP</span>
                      </Link>
                    )}
                    <Link
                      href={`${ROUTES.EXPERT_PRESCRIPTIONS_NEW}?petId=${rec.petId || petId || ""}${rec.appointmentId ? `&appointmentId=${rec.appointmentId}` : ""}&medicalRecordId=${rec.id}&fromExam=1`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#6B1F2E] text-white text-[11px] font-bold hover:bg-[#521723] transition-colors shadow-xs"
                    >
                      <Pill className="w-3 h-3 text-[#FF7F6B]" />
                      <span>Kê đơn</span>
                    </Link>
                  </div>
                </div>

                {/* Vitals & Clinical Metadata Chips */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-zinc-200/75 dark:border-border text-[11px] text-zinc-600 dark:text-muted-foreground">
                    <Scale className="w-3 h-3 text-[#FF7F6B]" />
                    <span>
                      Cân nặng:{" "}
                      <strong className="text-zinc-900 dark:text-foreground">
                        {rec.weightKg} kg
                      </strong>
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-zinc-200/75 dark:border-border text-[11px] text-zinc-600 dark:text-muted-foreground">
                    <Thermometer className="w-3 h-3 text-rose-500" />
                    <span>
                      Thân nhiệt:{" "}
                      <strong className="text-zinc-900 dark:text-foreground">
                        {rec.temperatureC}°C
                      </strong>
                    </span>
                  </span>

                  {rec.doctorName && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-zinc-200/75 dark:border-border text-[11px] text-zinc-600 dark:text-muted-foreground">
                      <UserRound className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                      <span>
                        BS:{" "}
                        <strong className="text-zinc-900 dark:text-foreground">
                          {rec.doctorName}
                        </strong>
                      </span>
                    </span>
                  )}

                  {rec.appointmentCode && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-zinc-200/75 dark:border-border font-mono text-[10px] text-zinc-500 dark:text-muted-foreground">
                      <Hash className="w-3 h-3" />
                      <span>{rec.appointmentCode}</span>
                    </span>
                  )}

                  {rec.revisitDate && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF4E8] dark:bg-[#FF7F6B]/15 border border-[#EBCFC6] dark:border-[#FF7F6B]/30 text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                      <CalendarClock className="w-3 h-3" />
                      <span>Tái khám: {formatDateDdMmYyyy(rec.revisitDate)}</span>
                    </span>
                  )}
                </div>

                {/* Symptoms & Notes */}
                {(rec.symptoms || rec.note) && (
                  <div className="grid grid-cols-1 gap-2">
                    {rec.symptoms && (
                      <div className="text-zinc-700 dark:text-foreground/85 leading-relaxed">
                        <span className="font-bold text-zinc-500 dark:text-muted-foreground">
                          Triệu chứng:{" "}
                        </span>
                        {rec.symptoms}
                      </div>
                    )}

                    {rec.note && (
                      <div className="p-3 rounded-xl bg-white dark:bg-card text-[11px] text-zinc-700 dark:text-foreground/85 border border-zinc-200/70 dark:border-border leading-relaxed">
                        <strong className="text-zinc-900 dark:text-foreground">
                          Phác đồ / Lời dặn:{" "}
                        </strong>
                        {rec.note}
                      </div>
                    )}
                  </div>
                )}

                {linkedRx.length > 0 && (
                  <div className="space-y-2 pt-0.5">
                    {linkedRx.map((rx) => renderPrescriptionBlock(rx))}
                  </div>
                )}
              </article>
            ))}

            {unmatchedPrescriptions.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-zinc-200/70 dark:border-border">
                <div className="text-[11px] font-bold text-zinc-500 dark:text-muted-foreground uppercase tracking-wider">
                  Đơn thuốc khác trên hồ sơ của bé ({unmatchedPrescriptions.length})
                </div>
                {unmatchedPrescriptions.map((rx) => renderPrescriptionBlock(rx))}
              </div>
            )}
          </div>
        )}
      </section>
    </VetOnly>
  );
}
