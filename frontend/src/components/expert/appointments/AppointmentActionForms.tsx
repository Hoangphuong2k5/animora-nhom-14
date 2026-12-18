"use client";

import React from "react";
import { Check, ChevronDown, ShieldAlert } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface RejectFormProps {
  reason: string;
  onReasonChange: (v: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  isVet?: boolean;
}

export function RejectForm({
  reason,
  onReasonChange,
  onConfirm,
  onCancel,
  isVet = false,
}: RejectFormProps) {
  const quickReasons = isVet
    ? [
        "Đang xử lý ca cấp cứu / phẫu thuật kéo dài, nhờ Quản lý điều phối BS khác",
        "Thiết bị khám chuyên sâu đang bảo trì đột xuất",
        "Trùng lịch hội chẩn nội viện khẩn cấp",
      ]
    : [
        "Ca Spa trước phát sinh gỡ rối lông nặng kéo dài, nhờ Quản lý điều phối CV khác",
        "Sức khỏe cá nhân đột xuất không đảm bảo phục vụ",
        "Bồn tắm / máy sấy chuyên dụng đang bảo trì",
      ];

  return (
    <div className="space-y-2.5 text-xs p-3 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/25">
      <div className="flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-extrabold">Quy định vận hành Animora:</span>{" "}
          {isVet ? "Bác sĩ" : "Chuyên viên"} không đơn phương hủy lịch của khách. Yêu cầu sẽ được gửi tới{" "}
          <strong>Manager</strong> để chuyển ca cho nhân sự khác hoặc duyệt hủy.
        </div>
      </div>

      {/* Quick preset reason chips */}
      <div className="flex flex-wrap gap-1">
        {quickReasons.map((preset, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onReasonChange(preset)}
            className="px-2 py-1 rounded-lg text-[10px] font-medium bg-white dark:bg-card border border-amber-200/80 dark:border-amber-800/60 text-zinc-700 dark:text-foreground/80 hover:border-amber-500 transition-colors cursor-pointer text-left"
          >
            + {preset.slice(0, 48)}...
          </button>
        ))}
      </div>

      <Textarea
        value={reason}
        onChange={(e) => onReasonChange(e.target.value)}
        placeholder="Nhập lý do cụ thể Gửi Manager duyệt điều phối / hủy ca..."
        className="w-full p-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-card text-zinc-900 dark:text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40"
        rows={2}
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!reason.trim()}
          onClick={onConfirm}
          className="flex-1 py-2 rounded-xl text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          Gửi yêu cầu lên Quản lý duyệt
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="py-2 px-3 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-muted cursor-pointer"
        >
          Đóng
        </button>
      </div>
    </div>
  );
}

interface CompleteSlotFormProps {
  completionNote: string;
  onNoteChange: (v: string) => void;
  petCondition: string;
  onConditionChange: (v: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  isVet?: boolean;
}

export function CompleteSlotForm({
  completionNote,
  onNoteChange,
  petCondition,
  onConditionChange,
  onConfirm,
  onCancel,
  isVet = false,
}: CompleteSlotFormProps) {
  const quickHandoverNotes = isVet
    ? [
        "Đã hoàn tất khám lâm sàng & tư vấn cho chủ nuôi",
        "Đã tiêm phòng / thủ thuật đúng phác đồ an toàn",
        "Đã kê đơn thuốc — hướng dẫn nhận thuốc tại quầy",
        "Hẹn tái khám theo lịch & theo dõi thêm tại nhà",
      ]
    : [
        "Đã tắm vệ sinh sạch sẽ, sấy khô & chải lông gọn",
        "Đã cắt tỉa tạo kiểu, vệ sinh tai & cắt móng an toàn",
        "Hoàn tất chăm sóc — sẵn sàng bàn giao tại quầy lễ tân",
        "Bé hợp tác tốt, không ghi nhận kích ứng da lông",
      ];

  const quickConditionTags = isVet
    ? [
        "Tỉnh táo",
        "Sinh hiệu ổn định",
        "Vui vẻ & hợp tác",
        "Hơi mệt sau thủ thuật",
        "Cần theo dõi thêm",
      ]
    : [
        "Tỉnh táo",
        "Vui vẻ & hợp tác",
        "Sạch sẽ & khô ráo",
        "Ổn định",
        "Hơi nhát / cần nhẹ tay",
      ];

  const matchedHandoverPreset = quickHandoverNotes.find(
    (preset) => preset === completionNote.trim()
  );

  const [handoverMode, setHandoverMode] = React.useState<"preset" | "other">(
    () =>
      completionNote.trim() && !matchedHandoverPreset ? "other" : "preset"
  );

  const handoverSelectItems: Record<string, string> = {
    __placeholder: "Chọn ghi chú bàn giao...",
    ...Object.fromEntries(quickHandoverNotes.map((preset) => [preset, preset])),
    __other: "Khác (tự nhập ghi chú)",
  };

  const selectedConditionTags = petCondition
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const activeConditionPresets = quickConditionTags.filter((tag) =>
    selectedConditionTags.some((item) => item.toLowerCase() === tag.toLowerCase())
  );

  const initialCustomCondition = selectedConditionTags
    .filter(
      (item) =>
        !quickConditionTags.some((tag) => tag.toLowerCase() === item.toLowerCase())
    )
    .join(", ");

  const [isOtherConditionOpen, setIsOtherConditionOpen] = React.useState<boolean>(
    () => Boolean(initialCustomCondition)
  );
  const [customConditionText, setCustomConditionText] = React.useState<string>(
    initialCustomCondition
  );

  const syncPetCondition = (presets: string[], customText: string, otherOpen: boolean) => {
    const parts = otherOpen && customText.trim()
      ? [...presets, customText.trim()]
      : presets;
    onConditionChange(parts.join(", "));
  };

  const toggleConditionTag = (tag: string) => {
    const exists = activeConditionPresets.some(
      (item) => item.toLowerCase() === tag.toLowerCase()
    );
    const nextPresets = exists
      ? activeConditionPresets.filter(
          (item) => item.toLowerCase() !== tag.toLowerCase()
        )
      : [...activeConditionPresets, tag];
    syncPetCondition(nextPresets, customConditionText, isOtherConditionOpen);
  };

  const conditionSummaryParts = [
    ...activeConditionPresets,
    ...(isOtherConditionOpen
      ? [customConditionText.trim() || "Khác"]
      : []),
  ];

  return (
    <div className="space-y-2.5 text-xs p-2.5 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20">
      <div className="text-[11px] font-bold text-zinc-700 dark:text-zinc-200">
        {isVet
          ? "Xác nhận bàn giao & đóng ca khám (bệnh án chi tiết lưu ở Bước 1):"
          : "Ghi nhận kết quả dịch vụ & tình trạng thú cưng trước khi bàn giao:"}
      </div>

      {/* Dropdown chọn nhanh ghi chú bàn giao */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800/80 dark:text-emerald-300/90">
          Chọn nhanh bàn giao
        </div>
        <Select
          value={
            handoverMode === "other"
              ? "__other"
              : matchedHandoverPreset ?? "__placeholder"
          }
          items={handoverSelectItems}
          onValueChange={(val) => {
            if (!val || val === "__placeholder") {
              setHandoverMode("preset");
              onNoteChange("");
              return;
            }
            if (val === "__other") {
              setHandoverMode("other");
              if (matchedHandoverPreset) {
                onNoteChange("");
              }
              return;
            }
            setHandoverMode("preset");
            onNoteChange(val);
          }}
        >
          <SelectTrigger className="w-full h-8 rounded-xl border-emerald-200/90 dark:border-emerald-800/60 bg-white dark:bg-card text-xs text-zinc-800 dark:text-foreground focus-visible:border-emerald-500 focus-visible:ring-1 focus-visible:ring-emerald-500/40 cursor-pointer">
            <SelectValue />
          </SelectTrigger>
          <SelectContent side="top" className="z-70 max-w-[340px]">
            <SelectItem value="__placeholder">
              Chọn ghi chú bàn giao...
            </SelectItem>
            {quickHandoverNotes.map((preset) => (
              <SelectItem key={preset} value={preset}>
                {preset}
              </SelectItem>
            ))}
            <SelectItem value="__other" className="font-semibold text-emerald-700 dark:text-emerald-300">
              Khác (tự nhập ghi chú)
            </SelectItem>
          </SelectContent>
        </Select>

        {handoverMode === "other" && (
          <Textarea
            value={completionNote}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder={
              isVet
                ? "Nhập ghi chú bàn giao cho quầy lễ tân / chủ nuôi..."
                : "Nhập ghi chú kết quả thực hiện dịch vụ..."
            }
            className="w-full p-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-500/40 focus:border-emerald-500"
            rows={2}
          />
        )}
      </div>

      {/* Dropdown đa chọn tình trạng thú cưng */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800/80 dark:text-emerald-300/90">
          Tình trạng thú cưng khi bàn giao
        </div>
        <Popover>
          <PopoverTrigger
            type="button"
            className="w-full h-8 px-2.5 rounded-xl border border-emerald-200/90 dark:border-emerald-800/60 bg-white dark:bg-card text-xs flex items-center justify-between gap-2 text-left text-zinc-800 dark:text-foreground hover:border-emerald-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-500/40 cursor-pointer transition-colors"
          >
            <span
              className={`truncate ${
                conditionSummaryParts.length > 0
                  ? "font-medium text-zinc-900 dark:text-foreground"
                  : "text-zinc-500 dark:text-muted-foreground"
              }`}
            >
              {conditionSummaryParts.length > 0
                ? conditionSummaryParts.join(", ")
                : "Chọn tình trạng thú cưng (có thể chọn nhiều)..."}
            </span>
            <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
          </PopoverTrigger>
          <PopoverContent
            align="start"
            side="top"
            className="z-70 w-72 p-1.5 rounded-xl shadow-lg text-xs"
          >
            <div className="space-y-0.5">
              {quickConditionTags.map((tag) => {
                const isActive = activeConditionPresets.some(
                  (item) => item.toLowerCase() === tag.toLowerCase()
                );
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => toggleConditionTag(tag)}
                    className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isActive
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                        : "hover:bg-zinc-100 dark:hover:bg-muted text-zinc-700 dark:text-foreground"
                    }`}
                  >
                    <span>{tag}</span>
                    {isActive && (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}

              <div className="my-1 border-t border-zinc-100 dark:border-border" />

              <button
                type="button"
                aria-pressed={isOtherConditionOpen}
                onClick={() => {
                  const nextOpen = !isOtherConditionOpen;
                  setIsOtherConditionOpen(nextOpen);
                  if (!nextOpen) {
                    setCustomConditionText("");
                  }
                  syncPetCondition(
                    activeConditionPresets,
                    nextOpen ? customConditionText : "",
                    nextOpen
                  );
                }}
                className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                  isOtherConditionOpen
                    ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                    : "hover:bg-zinc-100 dark:hover:bg-muted text-emerald-700 dark:text-emerald-300 font-semibold"
                }`}
              >
                <span>Khác (tự nhập tình trạng)</span>
                {isOtherConditionOpen && (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
              </button>
            </div>
          </PopoverContent>
        </Popover>

        {isOtherConditionOpen && (
          <Textarea
            value={customConditionText}
            onChange={(e) => {
              const nextVal = e.target.value;
              setCustomConditionText(nextVal);
              syncPetCondition(activeConditionPresets, nextVal, true);
            }}
            placeholder="Nhập thêm tình trạng thú cưng khi bàn giao..."
            className="w-full p-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs focus:outline-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-500/40 focus:border-emerald-500"
            rows={2}
          />
        )}
      </div>
      <div className="flex gap-2 pt-0.5">
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
        >
          {isVet ? "Xác nhận đóng ca khám" : "Lưu & Hoàn tất dịch vụ"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="py-2 px-3 rounded-xl text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
        >
          Hủy
        </button>
      </div>
    </div>
  );
}
