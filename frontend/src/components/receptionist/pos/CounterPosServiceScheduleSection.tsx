"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  Clock,
  Coffee,
  Search,
  Sparkles,
  Stethoscope,
  UserCog,
  Zap,
} from "lucide-react";
import type { ServiceCategoryId, ServiceEntity } from "@/data/servicesData";
import type { DoctorDirectoryItem } from "@/data/doctorsDirectory";
import type { PosSequentialServiceLinePreview } from "@/data/receptionistOpsData";
import {
  estimateServicePrice,
  type TimeSlotAvailability,
} from "@/data/serviceBookingData";
import type { BookingWeightRangeId } from "@/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const AUTO_STAFF_VALUE = "__auto__";

interface CounterPosServiceScheduleSectionProps {
  services: ServiceEntity[];
  selectedServiceIds: string[];
  sequentialLines?: PosSequentialServiceLinePreview[];
  sequentialError?: string | null;
  weightRange: BookingWeightRangeId;
  petType?: string;
  petSpecies?: string;
  petWeightKg?: number;
  selectedPetName?: string;
  hasSelectedPet?: boolean;
  bookingMode: "walk_in_now" | "scheduled";
  date: string;
  todayIso: string;
  maxDateIso?: string;
  dateValidationError: string | null;
  isAfterClinicHoursWalkIn?: boolean;
  timeSlots: TimeSlotAvailability[];
  freeStaffLabelsBySlot?: Record<string, string>;
  selectedTimeSlot: string;
  eligibleStaff: DoctorDirectoryItem[];
  selectedStaffId: string; // "" = tự gán
  autoAssignedStaff: DoctorDirectoryItem | null;
  onToggleService: (serviceId: string) => void;
  onMoveService?: (serviceId: string, direction: "up" | "down") => void;
  onSelectStaffForService?: (serviceId: string, staffId: string) => void;
  onChangeBookingMode: (mode: "walk_in_now" | "scheduled") => void;
  onChangeDate: (isoDate: string) => void;
  onSelectTimeSlot: (slot: string) => void;
  onSelectStaffId: (staffId: string) => void;
}

const CATEGORY_TABS: { id: ServiceCategoryId; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "vet", label: "Khám & Thú y" },
  { id: "spa", label: "Spa & Chăm sóc" },
];

export function CounterPosServiceScheduleSection({
  services,
  selectedServiceIds,
  sequentialLines = [],
  sequentialError = null,
  weightRange,
  petType = "Chó",
  petSpecies,
  petWeightKg,
  selectedPetName,
  hasSelectedPet = false,
  bookingMode,
  date,
  todayIso,
  maxDateIso,
  dateValidationError,
  isAfterClinicHoursWalkIn = false,
  timeSlots,
  freeStaffLabelsBySlot = {},
  selectedTimeSlot,
  eligibleStaff,
  selectedStaffId,
  autoAssignedStaff,
  onToggleService,
  onMoveService,
  onSelectStaffForService,
  onChangeBookingMode,
  onChangeDate,
  onSelectTimeSlot,
  onSelectStaffId,
}: CounterPosServiceScheduleSectionProps) {
  const [category, setCategory] = useState<ServiceCategoryId>("all");
  const [serviceSearch, setServiceSearch] = useState("");

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    return services.filter((s) => {
      if (category !== "all" && s.category !== category) return false;
      if (!q) return true;
      return (
        s.name.vi.toLowerCase().includes(q) ||
        s.categoryLabel.vi.toLowerCase().includes(q)
      );
    });
  }, [services, category, serviceSearch]);

  return (
    <div className="space-y-4">
      {/* KHỐI 3: CHỌN DỊCH VỤ (POS COMPACT GRID) */}
      <section className="p-4 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 text-xs font-extrabold inline-flex items-center justify-center">
              3
            </span>
            <h2 className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-foreground">
              Chọn Dịch Vụ ({selectedServiceIds.length} đã chọn)
            </h2>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={serviceSearch}
              onChange={(e) => setServiceSearch(e.target.value)}
              placeholder="Tìm nhanh dịch vụ..."
              className="w-full h-8 pl-8 pr-3 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
            />
          </div>
        </div>

        {/* Tabs lọc nhóm dịch vụ + Ngữ cảnh thú cưng đang tính giá */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setCategory(t.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  category === t.id
                    ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950"
                    : "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground hover:bg-zinc-200/80"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              hasSelectedPet
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
            }`}
          >
            {hasSelectedPet
              ? `Đang tính giá: ${selectedPetName || "Thú cưng"} (${petSpecies || petType}${
                  typeof petWeightKg === "number" ? ` • ${petWeightKg}kg` : ""
                })`
              : "Chưa chọn bé • Hiển thị giá khởi điểm 4 loài"}
          </span>
        </div>

        {/* Lưới dịch vụ POS gọn 2 cột */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filteredServices.map((srv) => {
            const orderIdx = selectedServiceIds.indexOf(srv.id);
            const isSelected = orderIdx >= 0;
            const price = hasSelectedPet
              ? estimateServicePrice(
                  srv,
                  weightRange,
                  petSpecies || petType,
                  petWeightKg
                )
              : estimateServicePrice(srv, undefined, undefined, undefined);
            const priceLabel = hasSelectedPet
              ? `${price.toLocaleString("vi-VN")}đ`
              : `Từ ${price.toLocaleString("vi-VN")}đ`;
            const Icon = srv.category === "vet" ? Stethoscope : Sparkles;

            return (
              <button
                key={srv.id}
                type="button"
                onClick={() => onToggleService(srv.id)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-2.5 ${
                  isSelected
                    ? "border-[#6B1F2E] bg-[#6B1F2E]/5 dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/10 ring-1 ring-[#6B1F2E]/30 dark:ring-[#FF7F6B]/30"
                    : "border-zinc-200/80 dark:border-border bg-zinc-50/50 dark:bg-muted/20 hover:border-[#6B1F2E]/40"
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    {isSelected && selectedServiceIds.length > 1 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 text-[10px] font-extrabold shrink-0">
                        #{orderIdx + 1}
                      </span>
                    )}
                    <Icon className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
                    <span className="font-bold text-xs text-zinc-900 dark:text-foreground truncate">
                      {srv.name.vi}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-muted text-zinc-700 dark:text-zinc-300 font-semibold">
                      {srv.durationMinutes} phút
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold ${
                        srv.dependsOnWeight
                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "bg-sky-500/10 text-sky-700 dark:text-sky-300"
                      }`}
                    >
                      {srv.dependsOnWeight ? "Theo hạng cân" : "Giá cố định"}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end gap-1">
                  <span className="text-xs font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                    {priceLabel}
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md border inline-flex items-center justify-center ${
                      isSelected
                        ? "bg-[#6B1F2E] border-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:border-[#FF7F6B] dark:text-zinc-950"
                        : "border-zinc-300 dark:border-border bg-white dark:bg-card"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* KHỐI 4: CHẾ ĐỘ, NGÀY GIỜ & NHÂN SỰ */}
      <section className="p-4 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 text-xs font-extrabold inline-flex items-center justify-center">
            4
          </span>
          <h2 className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-foreground">
            Chế Độ Tiếp Nhận, Khung Giờ &amp; Nhân Sự
          </h2>
        </div>

        {/* Toggle Làm ngay vs Hẹn giờ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onChangeBookingMode("walk_in_now")}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
              bookingMode === "walk_in_now"
                ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                : "bg-zinc-50 dark:bg-muted text-zinc-700 dark:text-foreground border-zinc-200 dark:border-border hover:border-emerald-400"
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" />
            <div>
              <div className="text-xs font-extrabold">Làm ngay tại quầy</div>
              <div
                className={`text-[10px] ${
                  bookingMode === "walk_in_now"
                    ? "text-white/85"
                    : "text-zinc-500"
                }`}
              >
                Không cần đặt trước 2h • Trạng thái đầu: Đã đến
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeBookingMode("scheduled")}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
              bookingMode === "scheduled"
                ? "bg-[#6B1F2E] text-white border-[#6B1F2E] shadow-sm"
                : "bg-zinc-50 dark:bg-muted text-zinc-700 dark:text-foreground border-zinc-200 dark:border-border hover:border-[#6B1F2E]/40"
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <div>
              <div className="text-xs font-extrabold">Hẹn giờ trước</div>
              <div
                className={`text-[10px] ${
                  bookingMode === "scheduled"
                    ? "text-white/85"
                    : "text-zinc-500"
                }`}
              >
                Không giữ chỗ 10p • Trạng thái đầu: Đã xác nhận
              </div>
            </div>
          </button>
        </div>

        {/* Chọn ngày + Nhân sự */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              Ngày thực hiện
            </label>
            <input
              type="date"
              value={date}
              min={todayIso}
              max={maxDateIso}
              disabled={bookingMode === "walk_in_now"}
              onChange={(e) => onChangeDate(e.target.value)}
              className="w-full h-9 px-3 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted disabled:opacity-65"
            />
            {dateValidationError && (
              <p className="text-[11px] text-rose-600 font-semibold">
                {dateValidationError}
              </p>
            )}
          </div>

          {sequentialLines.length <= 1 && (() => {
            const isStaffDisabled =
              selectedServiceIds.length === 0 || eligibleStaff.length === 0;
            const staffSelectItems = isStaffDisabled
              ? [
                  {
                    value: AUTO_STAFF_VALUE,
                    label:
                      selectedServiceIds.length === 0
                        ? "Chọn dịch vụ ở Bước 3 trước để xem nhân sự rảnh"
                        : "Hết nhân sự rảnh cho khung giờ này (không ghi đè)",
                  },
                ]
              : [
                  {
                    value: AUTO_STAFF_VALUE,
                    label: `Tự gán rảnh ít ca nhất (Miễn phí)${autoAssignedStaff ? ` — ${autoAssignedStaff.name}` : ""}`,
                  },
                  ...eligibleStaff.map((st) => ({
                    value: st.id,
                    label: `Chọn đích danh (+10%): ${st.name} — ${st.roleTitleVi}`,
                  })),
                ];

            return (
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <UserCog className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                  Nhân sự thực hiện
                </label>
                <Select
                  value={
                    isStaffDisabled
                      ? AUTO_STAFF_VALUE
                      : selectedStaffId || AUTO_STAFF_VALUE
                  }
                  items={staffSelectItems}
                  disabled={isStaffDisabled}
                  onValueChange={(val) =>
                    onSelectStaffId(!val || val === AUTO_STAFF_VALUE ? "" : val)
                  }
                >
                  <SelectTrigger className="w-full h-9! px-3 rounded-xl text-xs font-semibold border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground cursor-pointer">
                    <SelectValue className="truncate" />
                  </SelectTrigger>
                  <SelectContent className="z-70 min-w-[var(--anchor-width)] max-w-md rounded-xl">
                    {staffSelectItems.map((opt) => (
                      <SelectItem
                        key={opt.value}
                        value={opt.value}
                        className="text-xs font-medium"
                      >
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedServiceIds.length > 0 &&
                  selectedTimeSlot &&
                  eligibleStaff.length === 0 && (
                    <p className="text-[11px] text-rose-600 font-semibold">
                      Không còn nhân sự rảnh phù hợp tại khung{" "}
                      {selectedTimeSlot}. Vui lòng chọn khung giờ khác.
                    </p>
                  )}
              </div>
            );
          })()}
        </div>

        {/* Lộ trình nối tiếp & phân công nhân sự riêng cho đơn 2+ dịch vụ */}
        {sequentialLines.length >= 2 && (
          <div className="p-3.5 rounded-2xl bg-zinc-50/90 dark:bg-muted/40 border border-zinc-200/80 dark:border-border space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-1.5">
                <UserCog className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                <span>
                  Lộ trình nối tiếp ({sequentialLines.length} dịch vụ) &amp;
                  Phân công từng dòng
                </span>
              </div>
              <span className="text-[11px] text-zinc-500">
                Bấm ↑ / ↓ để đổi dịch vụ làm trước
              </span>
            </div>

            <div className="space-y-2">
              {sequentialLines.map((line, idx) => (
                <div
                  key={line.serviceId}
                  className={`p-3 rounded-xl border bg-white dark:bg-card space-y-2 ${
                    line.error
                      ? "border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20"
                      : "border-zinc-200/80 dark:border-border"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 text-[10px] font-extrabold inline-flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-xs text-zinc-900 dark:text-foreground truncate">
                        {line.serviceName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-muted text-[10px] font-bold text-zinc-600 dark:text-zinc-300 shrink-0">
                        {line.category === "vet" ? "Bác sĩ" : "NVCS"} •{" "}
                        {line.durationMinutes}p
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {line.startTime && line.endTime && (
                        <span className="font-mono text-[11px] font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                          {line.startTime} – {line.endTime}
                        </span>
                      )}
                      {onMoveService && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveService(line.serviceId, "up")}
                            title="Làm dịch vụ này trước"
                            className="p-1 rounded-md border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sequentialLines.length - 1}
                            onClick={() =>
                              onMoveService(line.serviceId, "down")
                            }
                            title="Làm dịch vụ này sau"
                            className="p-1 rounded-md border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    {(() => {
                      const isLineDisabled = line.availableStaffPool.length === 0;
                      const lineStaffItems = isLineDisabled
                        ? [
                            {
                              value: AUTO_STAFF_VALUE,
                              label: `Hết ${line.category === "vet" ? "Bác sĩ" : "NVCS"} rảnh khung này`,
                            },
                          ]
                        : [
                            {
                              value: AUTO_STAFF_VALUE,
                              label: `Tự gán miễn phí${line.autoAssignedStaff ? ` — ${line.autoAssignedStaff.name}` : ""}`,
                            },
                            ...line.availableStaffPool.map((st) => ({
                              value: st.id,
                              label: `Đích danh (+10%): ${st.name}`,
                            })),
                          ];

                      return (
                        <Select
                          value={
                            isLineDisabled
                              ? AUTO_STAFF_VALUE
                              : line.preferredStaffId || AUTO_STAFF_VALUE
                          }
                          items={lineStaffItems}
                          disabled={isLineDisabled}
                          onValueChange={(val) =>
                            onSelectStaffForService?.(
                              line.serviceId,
                              !val || val === AUTO_STAFF_VALUE ? "" : val
                            )
                          }
                        >
                          <SelectTrigger className="flex-1 h-8! px-2.5 rounded-lg text-xs font-semibold border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground min-w-0 cursor-pointer">
                            <SelectValue className="truncate" />
                          </SelectTrigger>
                          <SelectContent className="z-70 min-w-[var(--anchor-width)] max-w-md rounded-xl">
                            {lineStaffItems.map((opt) => (
                              <SelectItem
                                key={opt.value}
                                value={opt.value}
                                className="text-xs font-medium"
                              >
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      );
                    })()}

                    <span className="text-xs font-extrabold font-mono text-zinc-800 dark:text-foreground shrink-0 text-right">
                      {line.finalPrice.toLocaleString("vi-VN")}đ
                      {line.preferredStaffSurcharge > 0 && (
                        <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">
                          (+10%)
                        </span>
                      )}
                    </span>
                  </div>

                  {line.error && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-start gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{line.error}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {sequentialLines.length <= 1 && sequentialError && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{sequentialError}</span>
          </div>
        )}

        {/* Lưới khung giờ (Khóa 12:00 Nghỉ trưa) */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
            <span className="font-bold text-zinc-700 dark:text-zinc-300">
              Chọn khung giờ (08:00 – 17:00 • Nghỉ trưa cố định 12:00–13:00)
            </span>
            {isAfterClinicHoursWalkIn && (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                Ngoài giờ 17:00 — Đang mở khung giờ hôm nay để ghi nhận ca tại quầy
              </span>
            )}
          </div>

          {timeSlots.length === 0 ? (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {dateValidationError
                ? "Ngày này phòng khám tạm đóng cửa / khử khuẩn định kỳ. Vui lòng chọn ngày khác."
                : "Tất cả khung giờ trong ngày này đã hết nhân sự rảnh phù hợp. Vui lòng chọn ngày khác."}
            </div>
          ) : (
            <>
              {!timeSlots.some((s) => !s.disabled) && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 font-semibold">
                  Không còn khung giờ nào có nhân sự rảnh trong ngày này. Vui lòng
                  chọn ngày khác hoặc đổi dịch vụ.
                </div>
              )}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {timeSlots
                  .filter((s) => {
                    const hr = parseInt(s.time.split(":")[0], 10);
                    return hr >= 8 && hr <= 17;
                  })
                  .map((slot) => {
                    const isLunch = slot.time === "12:00";
                    const isSelected =
                      selectedTimeSlot === slot.time && !slot.disabled;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={slot.disabled}
                        title={slot.reasonVi}
                        onClick={() => onSelectTimeSlot(slot.time)}
                        className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 ${
                          isLunch
                            ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 cursor-not-allowed opacity-85"
                            : slot.disabled
                            ? "bg-zinc-100 dark:bg-muted/40 border-zinc-200/70 dark:border-border text-zinc-400 cursor-not-allowed line-through"
                            : isSelected
                            ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B] shadow-sm cursor-pointer"
                            : "bg-white dark:bg-card border-zinc-200 dark:border-border text-zinc-800 dark:text-foreground hover:border-[#6B1F2E]/50 cursor-pointer"
                        }`}
                      >
                        <span>{slot.time}</span>
                        {isLunch ? (
                          <span className="text-[9px] font-extrabold inline-flex items-center gap-0.5">
                            <Coffee className="w-2.5 h-2.5" /> Nghỉ trưa
                          </span>
                        ) : slot.disabled ? (
                          <span className="text-[9px] font-semibold no-underline">
                            {slot.reasonVi || (slot.isFull ? "Hết chỗ" : "Đã qua")}
                          </span>
                        ) : (
                          <span
                            className={`text-[9px] ${
                              isSelected
                                ? "opacity-85"
                                : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {freeStaffLabelsBySlot[slot.time] ||
                              `Còn ${Math.max(0, slot.capacity - slot.bookedCount)} chỗ`}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

