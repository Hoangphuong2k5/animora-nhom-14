"use client";

import React, { useState } from "react";
import { AlertCircle, ClipboardList, ShieldCheck, Syringe } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { getTodayLocalIso } from "@/utils/dateFormat";

export interface ServiceNoteSavePayload {
  kind: "service_note" | "vaccine" | "deworm";
  title: string;
  detail: string;
  performedDate?: string;
  nextDueDate?: string;
}

interface ServiceNoteModalProps {
  petName?: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: ServiceNoteSavePayload) => Promise<boolean> | boolean | void;
}

const KIND_OPTIONS = [
  {
    id: "service_note" as const,
    label: "Theo dõi / Tái khám",
    Icon: ClipboardList,
  },
  {
    id: "vaccine" as const,
    label: "Tiêm phòng",
    Icon: Syringe,
  },
  {
    id: "deworm" as const,
    label: "Tẩy giun",
    Icon: ShieldCheck,
  },
];

export function ServiceNoteModal({
  petName,
  isOpen,
  onClose,
  onSave,
}: ServiceNoteModalProps) {
  const [kind, setKind] = useState<"service_note" | "vaccine" | "deworm">(
    "service_note"
  );
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [performedDate, setPerformedDate] = useState(getTodayLocalIso());
  const [nextDueDate, setNextDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isDateOrderInvalid = Boolean(
    performedDate && nextDueDate && nextDueDate < performedDate
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2 || isDateOrderInvalid) return;
    setSubmitting(true);
    try {
      const ok = await onSave({
        kind,
        title: title.trim(),
        detail: detail.trim(),
        performedDate: performedDate || undefined,
        nextDueDate: nextDueDate || undefined,
      });
      if (ok !== false) {
        setTitle("");
        setDetail("");
        setNextDueDate("");
        setKind("service_note");
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
    >
      <DialogContent
        showCloseButton={true}
        className="sm:max-w-md max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-background text-zinc-900 dark:text-foreground p-6 gap-4 shadow-2xl text-xs"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
            Ghi Nhật Ký Sổ Sức Khỏe — Bé {petName}
          </DialogTitle>
          <DialogDescription className="text-[11px] text-zinc-500 dark:text-muted-foreground">
            Lưu lịch sử tiêm phòng, tẩy giun hoặc ghi chú theo dõi thú y đồng bộ lên Sổ sức khỏe của khách hàng.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="font-bold text-zinc-700 dark:text-foreground/85 block">
              Loại ghi nhận *
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {KIND_OPTIONS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setKind(id)}
                  className={`flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                    kind === id
                      ? "bg-[#6B1F2E] text-white border-[#6B1F2E] shadow-xs"
                      : "bg-zinc-50 dark:bg-card border-zinc-200 dark:border-border text-zinc-700 dark:text-foreground/80 hover:border-[#6B1F2E]/40"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      kind === id ? "text-[#FF7F6B]" : "text-zinc-400"
                    }`}
                  />
                  <span className="leading-tight text-center">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/85 block">
              Tiêu đề ghi nhận *
            </label>
            <input
              required
              minLength={2}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "vaccine"
                  ? "VD: Tiêm vaccine 7 bệnh (Mũi nhắc năm)"
                  : kind === "deworm"
                    ? "VD: Tẩy giun Drontal định kỳ"
                    : "VD: Theo dõi phục hồi da & tai sau điều trị"
              }
              className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B] focus:ring-2 focus:ring-[#6B1F2E]/10 transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="font-bold text-zinc-700 dark:text-foreground/85 block">
                Ngày thực hiện
              </label>
              <input
                type="date"
                value={performedDate}
                onChange={(e) => setPerformedDate(e.target.value)}
                className="w-full p-2 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B] focus:ring-2 focus:ring-[#6B1F2E]/10 transition-all"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-zinc-700 dark:text-foreground/85 block">
                Ngày hẹn nhắc tiếp (tùy chọn)
              </label>
              <input
                type="date"
                value={nextDueDate}
                min={performedDate || undefined}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full p-2 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B] focus:ring-2 focus:ring-[#6B1F2E]/10 transition-all"
              />
            </div>
          </div>

          {isDateOrderInvalid && (
            <div className="flex items-center gap-1.5 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Ngày hẹn nhắc tiếp không thể sớm hơn ngày thực hiện.</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/85 block">
              Chi tiết theo dõi / Ghi chú y khoa
            </label>
            <Textarea
              rows={3}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Ghi nhận phản ứng sau tiêm, tình trạng sức khỏe hoặc hướng dẫn theo dõi tại nhà..."
              className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-border">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-zinc-500 hover:text-zinc-800 dark:hover:text-foreground font-semibold cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || title.trim().length < 2 || isDateOrderInvalid}
              className="px-5 py-2 rounded-xl font-bold bg-[#6B1F2E] text-white hover:bg-[#521723] disabled:opacity-50 transition-colors cursor-pointer shadow-sm shadow-[#6B1F2E]/20"
            >
              {submitting ? "Đang lưu..." : "Lưu vào Sổ sức khỏe"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
