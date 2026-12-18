import React from "react";
import { AlertTriangle, Calendar, CalendarCheck, Clock, ShieldAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import {
  getIsoDateLocal,
  type StaffScheduleProfile,
  TIME_POINT_OPTIONS,
  TIME_SLOTS,
} from "./scheduleData";

interface AssignShiftDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEditing?: boolean;
  staffProfiles?: StaffScheduleProfile[];
  conflictWarning: string | null;
  onClearConflict: () => void;
  targetStaff: string;
  onChangeTargetStaff: (staffId: string) => void;
  targetDate: string;
  onChangeTargetDate: (dateIso: string) => void;
  targetStartTime: string;
  onChangeTargetStartTime: (time: string) => void;
  targetEndTime: string;
  onChangeTargetEndTime: (time: string) => void;
  targetKind: "supplemental" | "blocked";
  onChangeTargetKind: (kind: "supplemental" | "blocked") => void;
  targetReason: string;
  onChangeTargetReason: (reason: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** Modal Tạo / Chỉnh sửa Ca bổ sung (cao điểm) hoặc Khóa slot tạm theo chuẩn v1.5. */
export function AssignShiftDialog({
  open,
  onOpenChange,
  isEditing = false,
  staffProfiles,
  conflictWarning,
  onClearConflict,
  targetStaff,
  onChangeTargetStaff,
  targetDate,
  onChangeTargetDate,
  targetStartTime,
  onChangeTargetStartTime,
  targetEndTime,
  onChangeTargetEndTime,
  targetKind,
  onChangeTargetKind,
  targetReason,
  onChangeTargetReason,
  onSubmit,
}: AssignShiftDialogProps) {
  const resolvedStaffProfiles = staffProfiles ?? [];
  const selectedStaff = resolvedStaffProfiles.find((s) => s.id === targetStaff);
  const isReceptionist = selectedStaff?.role === "receptionist";
  const minDateIso = getIsoDateLocal(new Date());

  const applyPresetSlot = (slot: string) => {
    const [s, e] = slot.split(" - ").map((v) => v.trim());
    if (s && e) {
      onChangeTargetStartTime(s);
      onChangeTargetEndTime(e);
      onClearConflict();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={true}
        className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="text-lg font-bold flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            {isEditing
              ? "Chỉnh Sửa Ca Bổ Sung / Khóa Slot"
              : "Tạo Ca Bổ Sung & Khóa Slot Tạm"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Áp dụng trong khung giờ chuẩn T2–T7 (08:00–17:00), khóa cố định nghỉ trưa
            12:00–13:00 &amp; Chủ Nhật. Không hỗ trợ tăng ca hay tạo lịch hẹn giả.
          </DialogDescription>
        </DialogHeader>

        {conflictWarning && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Không thể lưu ca!</span>
              {conflictWarning}
            </div>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4 text-xs">
          {/* Loại điều chỉnh */}
          <div>
            <label className="font-semibold text-zinc-500 block mb-1.5">
              Loại điều chỉnh lịch:
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isReceptionist}
                onClick={() => {
                  onChangeTargetKind("supplemental");
                  onClearConflict();
                }}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  isReceptionist
                    ? "opacity-45 cursor-not-allowed border-zinc-200 dark:border-border text-zinc-400"
                    : targetKind === "supplemental"
                    ? "border-[#6B1F2E] bg-[#6B1F2E]/10 text-[#6B1F2E] dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/10 dark:text-[#FF7F6B] cursor-pointer"
                    : "border-zinc-200 dark:border-border text-zinc-600 dark:text-muted-foreground hover:border-zinc-300 cursor-pointer"
                }`}
              >
                <div className="font-bold">Ca bổ sung (Cao điểm)</div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Tăng cường BS / NVCS nhận khách giờ đông
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTargetKind("blocked");
                  onClearConflict();
                }}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  targetKind === "blocked"
                    ? "border-amber-600 bg-amber-500/10 text-amber-700 dark:border-amber-400 dark:text-amber-300"
                    : "border-zinc-200 dark:border-border text-zinc-600 dark:text-muted-foreground hover:border-zinc-300"
                }`}
              >
                <div className="font-bold">Khóa slot tạm</div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Họp nội bộ, đào tạo, bảo trì thiết bị
                </div>
              </button>
            </div>
          </div>

          {/* Nhân sự */}
          <div>
            <label className="font-semibold text-zinc-500 block mb-1">
              Nhân sự áp dụng:
            </label>
            <Select
              value={targetStaff}
              onValueChange={(val) => {
                if (val !== null) {
                  onChangeTargetStaff(val);
                  const chosen = resolvedStaffProfiles.find((s) => s.id === val);
                  if (chosen?.role === "receptionist") {
                    onChangeTargetKind("blocked");
                  }
                  onClearConflict();
                }
              }}
              items={Object.fromEntries(
                resolvedStaffProfiles.map((st) => [st.id, `${st.name} · ${st.roleLabel}`])
              )}
            >
              <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-medium px-3">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {resolvedStaffProfiles.map((st) => (
                  <SelectItem key={st.id} value={st.id}>
                    {st.name} · {st.roleLabel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isReceptionist && (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                Lễ tân không tham gia slot khám/spa — chỉ hỗ trợ Khóa slot tạm.
              </p>
            )}
          </div>

          {/* Ngày thực dd-MM-yyyy */}
          <div>
            <label className="font-semibold text-zinc-500 block mb-1">
              Ngày áp dụng (T2–T7):
            </label>
            <div className="relative flex items-center">
              <div className="w-full h-10 rounded-xl bg-[#FBF6F7] dark:bg-muted border border-[#EAD6DA] dark:border-border px-3 flex items-center justify-between text-xs font-semibold text-foreground pointer-events-none">
                <span>{targetDate ? formatDateDdMmYyyy(targetDate) : "dd-MM-yyyy"}</span>
                <Calendar className="w-4 h-4 text-muted-foreground" />
              </div>
              <input
                type="date"
                min={minDateIso}
                value={targetDate}
                onChange={(e) => {
                  onChangeTargetDate(e.target.value);
                  onClearConflict();
                }}
                aria-label="Chọn ngày áp dụng"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>

          {/* Chọn nhanh block + Giờ bắt đầu / kết thúc thực */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-zinc-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Khung giờ chi tiết (08:00–12:00 hoặc 13:00–17:00):
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TIME_SLOTS.map((slot) => {
                const [s, e] = slot.split(" - ").map((v) => v.trim());
                const active = targetStartTime === s && targetEndTime === e;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => applyPresetSlot(slot)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-[#6B1F2E] bg-[#6B1F2E]/10 text-[#6B1F2E] dark:border-[#FF7F6B] dark:text-[#FF7F6B]"
                        : "border-zinc-200 dark:border-border text-zinc-500 hover:text-foreground"
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-[11px] text-muted-foreground block mb-1">
                  Từ giờ
                </span>
                <Select
                  value={targetStartTime}
                  onValueChange={(val) => {
                    if (val !== null) {
                      onChangeTargetStartTime(val);
                      onClearConflict();
                    }
                  }}
                  items={Object.fromEntries(TIME_POINT_OPTIONS.map((t) => [t, t]))}
                >
                  <SelectTrigger className="w-full h-9! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-mono font-bold px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIME_POINT_OPTIONS.filter((t) => t !== "12:00" && t !== "17:00").map(
                      (t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <span className="text-[11px] text-muted-foreground block mb-1">
                  Đến giờ
                </span>
                <Select
                  value={targetEndTime}
                  onValueChange={(val) => {
                    if (val !== null) {
                      onChangeTargetEndTime(val);
                      onClearConflict();
                    }
                  }}
                  items={Object.fromEntries(TIME_POINT_OPTIONS.map((t) => [t, t]))}
                >
                  <SelectTrigger className="w-full h-9! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-mono font-bold px-3">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIME_POINT_OPTIONS.filter((t) => t !== "08:00" && t !== "13:00").map(
                      (t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Lý do / Ghi chú */}
          <div>
            <label className="font-semibold text-zinc-500 block mb-1">
              Lý do / Ghi chú vận hành:
            </label>
            <textarea
              rows={2}
              value={targetReason}
              onChange={(e) => onChangeTargetReason(e.target.value)}
              placeholder={
                targetKind === "supplemental"
                  ? "VD: Tăng cường ca chiều cao điểm tiêm phòng cuối tuần..."
                  : "VD: Họp giao ban chuyên môn / bảo trì máy siêu âm..."
              }
              className="w-full rounded-xl bg-[#FBF6F7] dark:bg-muted border border-[#EAD6DA] dark:border-border px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/30 dark:focus:ring-[#FF7F6B]/30"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-3.5 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted font-bold cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold cursor-pointer shadow-sm"
            >
              {isEditing ? "Cập nhật ca" : "Lưu điều chỉnh"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
