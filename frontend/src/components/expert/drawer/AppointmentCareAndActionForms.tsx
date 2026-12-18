"use client";

import React from "react";
import Link from "next/link";
import {
  BriefcaseMedical,
  CheckCircle2,
  FileHeart,
  Pill,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { ROUTES } from "@/constants/config.constant";
import {
  CareServiceStage,
  ExpertAppointment,
  MedicalRecord,
  Prescription,
} from "@/types/expert.type";
import {
  CompleteSlotForm,
  RejectForm,
} from "../appointments/AppointmentActionForms";

interface AppointmentCareAndActionFormsProps {
  currentAppt: ExpertAppointment;
  isVet: boolean;
  isExamStarted: boolean;
  isCompleted: boolean;
  linkedMedicalRecord?: MedicalRecord;
  linkedPrescription?: Prescription;
  careStepNote?: string;
  onCareStepNoteChange?: (val: string) => void;
  onAdvanceCareStage?: (
    apptId: string,
    stage: CareServiceStage,
    note: string
  ) => void;
  onOpenMedicalModal?: (appt: ExpertAppointment) => void;
  onOpenPrescriptionWizard?: (appt: ExpertAppointment) => void;
}

export function AppointmentCareAndActionForms({
  currentAppt,
  isVet,
  isExamStarted,
  isCompleted,
  linkedMedicalRecord,
  linkedPrescription,
  onOpenMedicalModal,
  onOpenPrescriptionWizard,
}: AppointmentCareAndActionFormsProps) {
  return (
    <>
      {/* 6. [Bác sĩ] 2-Step Clinical Workflow: Bước 1 (Ghi bệnh án SOAP) -> Bước 2 (Kê đơn thuốc) */}
      {isVet && (
        <div className="p-3.5 rounded-2xl border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-card/50 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-800 dark:text-foreground">
              <Stethoscope className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Quy trình Lâm sàng Bác sĩ Thú Y</span>
            </div>
            {!isExamStarted && !isCompleted ? (
              <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                Mở khóa khi bắt đầu ca
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-zinc-400">
                Theo trình tự Bước 1 → Bước 2
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Step 1: Ghi bệnh án SOAP (Soft Blush / Warm Cream #FBE3E3) */}
            <button
              type="button"
              disabled={!isExamStarted && !isCompleted}
              onClick={() =>
                onOpenMedicalModal && onOpenMedicalModal(currentAppt)
              }
              className="flex flex-col items-start justify-between p-2.5 rounded-xl text-left border border-[#EBCFC6] dark:border-[#FF7F6B]/35 bg-[#FBE3E3]/80 hover:bg-[#FBE3E3] dark:bg-[#5A2031] dark:hover:bg-[#6E2E40] text-[#6B1F2E] dark:text-[#FFF4E8] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
            >
              <div className="flex items-center justify-between w-full">
                <span className="px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-[#FF7F6B]/20 text-[#6B1F2E] dark:text-[#FF7F6B] text-[9px] font-extrabold uppercase tracking-wider">
                  Bước 1 • Khám SOAP
                </span>
                <FileHeart className="w-3.5 h-3.5 text-[#FF7F6B]" />
              </div>
              <div className="font-bold text-xs mt-1.5">
                {linkedMedicalRecord
                  ? "Xem bệnh án đã lưu"
                  : "Ghi bệnh án lâm sàng"}
              </div>
              <div className="text-[10px] text-[#7A4A55] dark:text-[#E5BFC4] mt-0.5 flex items-center gap-1">
                {linkedMedicalRecord ? (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Đã lưu • Nhấn để xem hồ sơ</span>
                  </>
                ) : (
                  <span>Đo sinh tồn & Chẩn đoán</span>
                )}
              </div>
            </button>

            {/* Step 2: Kê đơn thuốc (Wine #6B1F2E) */}
            <button
              type="button"
              disabled={!isExamStarted && !isCompleted}
              onClick={() =>
                onOpenPrescriptionWizard &&
                onOpenPrescriptionWizard(currentAppt)
              }
              className="flex flex-col items-start justify-between p-2.5 rounded-xl text-left bg-[#6B1F2E] hover:bg-[#521723] text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
            >
              <div className="flex items-center justify-between w-full">
                <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[9px] font-extrabold uppercase tracking-wider">
                  Bước 2 • Đơn thuốc
                </span>
                <Pill className="w-3.5 h-3.5 text-[#FF7F6B]" />
              </div>
              <div className="font-bold text-xs mt-1.5">
                Kê đơn thuốc điện tử
              </div>
              <div className="text-[10px] text-rose-100/90 mt-0.5 flex items-center gap-1">
                {linkedPrescription ? (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-emerald-300 shrink-0" />
                    <span>Đã phát hành ({linkedPrescription.code})</span>
                  </>
                ) : (
                  <span>Chọn dược phẩm & Liều dùng</span>
                )}
              </div>
            </button>
          </div>

          {isExamStarted && (
            <Link
              href={ROUTES.EXPERT_MEDICINE_BOX}
              className="w-full py-2 px-3 rounded-xl border border-[#6B1F2E]/25 dark:border-[#FF7F6B]/30 bg-white dark:bg-card/80 hover:bg-[#FFF4E8] dark:hover:bg-[#3A1620] text-[#6B1F2E] dark:text-[#FF7F6B] text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <BriefcaseMedical className="w-3.5 h-3.5" />
              <span>Ghi nhận xuất dùng thuốc tại phòng từ Kho thuốc chung</span>
            </Link>
          )}
        </div>
      )}

      {/* 6B. [NV Chăm sóc] Trạng thái thực hiện dịch vụ gọn (Chờ -> Đang làm -> Hoàn thành) */}
      {!isVet && (isExamStarted || isCompleted) && (
        <div className="p-3.5 rounded-2xl border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-card/50 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-800 dark:text-foreground">
              <Sparkles className="w-4 h-4 text-[#FF7F6B]" />
              <span>Trạng thái dịch vụ chăm sóc</span>
            </div>
            {isCompleted ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                <span>Hoàn tất (Xong)</span>
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]">
                Đang thực hiện
              </span>
            )}
          </div>

          <p className="text-[11px] text-zinc-600 dark:text-muted-foreground leading-relaxed">
            {isCompleted
              ? "Dịch vụ đã hoàn tất và ghi nhận tình trạng bàn giao cho quầy lễ tân."
              : "Bé đang được chăm sóc. Khi làm xong, bấm nút Hoàn thành dịch vụ ở phía dưới để chọn nhanh ghi chú & tình trạng bàn giao."}
          </p>

          {currentAppt.managerConfirmedAt && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-[11px] text-emerald-800 dark:text-emerald-300">
              <strong>
                {currentAppt.managerConfirmedBy || "Manager"}
              </strong>{" "}
              đã xác nhận lúc{" "}
              {currentAppt.managerConfirmedAt.replace("T", " ")}
              {currentAppt.managerConfirmNote
                ? ` — "${currentAppt.managerConfirmNote}"`
                : ""}
            </div>
          )}
        </div>
      )}
    </>
  );
}

export interface AppointmentInlineActionFormsProps {
  currentAppt: ExpertAppointment;
  isVet: boolean;
  rejectMode: boolean;
  setRejectMode: (val: boolean) => void;
  rejectReason: string;
  setRejectReason: (val: string) => void;
  onRejectAppointment: (apptId: string, reason: string) => void;
  completeMode: boolean;
  setCompleteMode: (val: boolean) => void;
  completionNote: string;
  setCompletionNote: (val: string) => void;
  petCondition: string;
  setPetCondition: (val: string) => void;
  followUpDate: string;
  onCompleteAppointment: (
    apptId: string,
    note: string,
    condition: string,
    followUpDate: string
  ) => void;
  onClose: () => void;
}

export function AppointmentInlineActionForms({
  currentAppt,
  isVet,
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
  onClose,
}: AppointmentInlineActionFormsProps) {
  return (
    <>
      {/* Request Admin Reassignment / Cancellation Form */}
      {rejectMode && (
        <RejectForm
          reason={rejectReason}
          onReasonChange={setRejectReason}
          isVet={isVet}
          onConfirm={() => {
            if (!rejectReason.trim()) return;
            onRejectAppointment(currentAppt.id, rejectReason.trim());
            setRejectReason("");
            setRejectMode(false);
          }}
          onCancel={() => setRejectMode(false)}
        />
      )}

      {/* Complete Slot Form Sub-Component */}
      {completeMode && (
        <CompleteSlotForm
          completionNote={completionNote}
          onNoteChange={setCompletionNote}
          petCondition={petCondition}
          onConditionChange={setPetCondition}
          isVet={isVet}
          onConfirm={() => {
            onCompleteAppointment(
              currentAppt.id,
              completionNote.trim() ||
              (isVet
                ? "Đã hoàn tất khám lâm sàng và tư vấn cho chủ nuôi."
                : "Đã hoàn tất quy trình chăm sóc & sẵn sàng bàn giao cho khách."),
              petCondition || "Tỉnh táo, ổn định",
              followUpDate
            );
            setCompleteMode(false);
            onClose();
          }}
          onCancel={() => setCompleteMode(false)}
        />
      )}
    </>
  );
}
