"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { UnifiedPetRecord } from "@/policies/petDirectoryPolicy";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";

const PRESET_RESTORE_REASONS = [
  "Khách bấm nhầm ẩn hồ sơ thú cưng trên ứng dụng, yêu cầu mở lại",
  "Thú cưng quay lại phòng khám tiếp tục liệu trình chăm sóc định kỳ",
  "Khôi phục theo xác minh trực tiếp của chủ nuôi tại quầy Lễ tân",
];

interface RestorePetDialogProps {
  pet: UnifiedPetRecord | null;
  onClose: () => void;
  onConfirm: (pet: UnifiedPetRecord, reason: string) => void;
}

export function RestorePetDialog({
  pet,
  onClose,
  onConfirm,
}: RestorePetDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (pet) {
      queueMicrotask(() => {
        setReason("");
        setError(null);
      });
    }
  }, [pet]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pet) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError("Bắt buộc nhập lý do khôi phục thú cưng (tối thiểu 5 ký tự) để lưu Audit Log.");
      inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      inputRef.current?.focus();
      return;
    }
    onConfirm(pet, trimmed);
  };

  return (
    <Dialog
      open={Boolean(pet)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg rounded-3xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
        {pet && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-base font-heading font-extrabold flex items-center gap-2 text-zinc-900 dark:text-foreground">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <span>Khôi phục hồ sơ thú cưng đã ẩn</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Thú cưng sẽ xuất hiện trở lại trong tài khoản khách hàng, quầy Lễ tân và luồng đặt lịch, bảo toàn 100% bệnh án &amp; lịch sử tiêm chủng.
              </DialogDescription>
            </DialogHeader>

            <div className="p-3.5 rounded-2xl bg-amber-500/8 border border-amber-500/25 text-xs space-y-1">
              <div className="font-bold text-zinc-900 dark:text-foreground">
                Bé {pet.name} ({pet.species} · {pet.breed})
              </div>
              <div className="text-[11px] text-zinc-600 dark:text-muted-foreground">
                Chủ nuôi: <strong>{pet.ownerName}</strong>
                {pet.ownerPhone ? ` · ${pet.ownerPhone}` : ""}
              </div>
              {pet.hiddenReason && (
                <div className="text-[11px] text-amber-800 dark:text-amber-300 pt-1">
                  <strong>Lý do KH đã ẩn:</strong> {pet.hiddenReason}
                </div>
              )}
              {pet.hiddenAt && (
                <div className="text-[10px] text-zinc-500">
                  Thời điểm ẩn: {formatDateTimeDdMmYyyy(pet.hiddenAt)}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-zinc-600 dark:text-muted-foreground block">
                Chọn nhanh lý do phổ biến:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_RESTORE_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setReason(preset);
                      setError(null);
                    }}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-medium border transition-colors cursor-pointer text-left ${
                      reason === preset
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-zinc-50 dark:bg-muted text-zinc-700 dark:text-foreground/80 border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted/80"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-800 dark:text-foreground block">
                Lý do khôi phục (ghi Audit Log){" "}
                <span className="text-rose-500">*</span>
              </label>
              <Textarea
                ref={inputRef}
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Nhập tối thiểu 5 ký tự lý do khôi phục hồ sơ..."
                className={`rounded-2xl text-xs bg-zinc-50 dark:bg-muted/50 ${
                  error
                    ? "border-rose-500 ring-2 ring-rose-500/30 focus-visible:border-rose-500 focus-visible:ring-rose-500/30"
                    : ""
                }`}
              />
              {error && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xác nhận khôi phục</span>
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
