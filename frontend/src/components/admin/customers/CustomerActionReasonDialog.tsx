"use client";

import React, { useState } from "react";
import { AlertTriangle, Lock, RotateCcw, Unlock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export type CustomerActionDialogVariant =
  | "lock_account"
  | "unlock_account"
  | "restore_pet";

interface CustomerActionReasonDialogProps {
  open: boolean;
  variant: CustomerActionDialogVariant;
  title: string;
  description: string;
  subjectSummary: string;
  confirmLabel: string;
  presetReasons: string[];
  onClose: () => void;
  onConfirm: (reason: string) => boolean;
}

/** Shared mandatory-reason confirmation modal for Manager hidden-pet restore & Admin Web account lock/unlock. */
export function CustomerActionReasonDialog({
  open,
  variant,
  title,
  description,
  subjectSummary,
  confirmLabel,
  presetReasons,
  onClose,
  onConfirm,
}: CustomerActionReasonDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setReason("");
      setError("");
      onClose();
    }
  };

  const handleSubmit = () => {
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError("Vui lòng nhập lý do rõ ràng (tối thiểu 5 ký tự) để lưu Audit Log.");
      return;
    }
    const ok = onConfirm(trimmed);
    if (ok) {
      setReason("");
      setError("");
    }
  };

  const isDestructive = variant === "lock_account";
  const Icon =
    variant === "lock_account"
      ? Lock
      : variant === "unlock_account"
      ? Unlock
      : RotateCcw;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-heading font-extrabold">
            <span
              className={`w-8 h-8 rounded-2xl flex items-center justify-center shrink-0 ${
                isDestructive
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              <Icon className="w-4 h-4" />
            </span>
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/60 border border-zinc-200/80 dark:border-border text-xs font-semibold text-zinc-800 dark:text-foreground">
            {subjectSummary}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-700 dark:text-foreground block">
              Lý do xử lý <span className="text-rose-500">*</span>{" "}
              <span className="text-[11px] font-normal text-zinc-400">
                (Bắt buộc lưu Audit Log bất biến)
              </span>
            </label>
            <Textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError("");
              }}
              rows={3}
              placeholder="Nhập lý do cụ thể..."
              className="rounded-xl text-xs resize-none"
            />
            {error && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </p>
            )}
          </div>

          {presetReasons.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-zinc-400 block">
                Gợi ý lý do nhanh:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {presetReasons.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setReason(preset);
                      setError("");
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 text-zinc-700 dark:text-foreground/80 transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-muted-foreground hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer transition-colors ${
              isDestructive
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
