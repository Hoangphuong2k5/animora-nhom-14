"use client";

import React from "react";
import { Clock, Eye, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLiveClinicSettings } from "@/hooks/portal/useLiveClinicSettings";
import {
  POLICY_GROUP_META,
  POLICY_PARAMETER_SPECS,
} from "@/utils/systemSettingsPolicy";

interface PolicyReferenceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * BR-SET-01 / BR-SET-09:
 * Modal chỉ đọc hiển thị tóm tắt 19 quy chuẩn chính sách đang áp dụng (dành cho Quản lý & tra cứu vận hành).
 */
export function PolicyReferenceModal({
  open,
  onOpenChange,
}: PolicyReferenceModalProps) {
  const { policies, openingHoursVi } = useLiveClinicSettings();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Quy Chuẩn Chính Sách Vận Hành Hiện Hành</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[10px] font-bold">
              <Eye className="w-3 h-3" />
              Chỉ xem
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Đồng bộ trực tiếp từ Cài đặt hệ thống (Admin). Thay đổi chính sách thuộc thẩm quyền Quản trị viên tại <code>/admin/settings</code>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-2 text-xs">
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted/40 border border-border flex items-center gap-2 font-semibold text-foreground">
            <Clock className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
            <span>Giờ hoạt động: {openingHoursVi}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {POLICY_GROUP_META.map((group) => {
              const specs = POLICY_PARAMETER_SPECS.filter(
                (s) => s.group === group.id
              );
              return (
                <div
                  key={group.id}
                  className="p-3.5 rounded-2xl border border-border bg-card space-y-2"
                >
                  <div className="font-bold text-foreground pb-1.5 border-b border-border/60">
                    {group.title}
                  </div>
                  <div className="space-y-1.5">
                    {specs.map((spec) => (
                      <div
                        key={spec.sqlKey}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-muted-foreground">{spec.label}</span>
                        <span className="font-extrabold text-foreground tabular-nums whitespace-nowrap">
                          {policies[spec.field]}{" "}
                          {spec.inputType === "number" ? spec.unit : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
