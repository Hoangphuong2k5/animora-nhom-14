"use client";

import React from "react";
import { AlertTriangle, RotateCcw, Search, Sparkles, Star } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BOOKING_WEEK_FILTER_LABELS,
  type ExtendedBooking,
  getDisplayBookingStatus,
  isStatusInGroupTab,
} from "./bookingsTypesAndData";

interface BookingsFilterBarProps {
  bookingsMatchingBaseFilters: ExtendedBooking[];
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  filterStatus: string;
  onChangeStatus: (status: string) => void;
  filterChannel: "all" | "online" | "counter";
  onChangeChannel: (ch: "all" | "online" | "counter") => void;
  filterPreferredOnly: boolean;
  onTogglePreferredOnly: () => void;
  filterChangedOnly: boolean;
  onToggleChangedOnly: () => void;
  filterService: string;
  onChangeService: (service: string) => void;
  filterStaff: string;
  onChangeStaff: (staff: string) => void;
  filterTimeSlot: string;
  onChangeTimeSlot: (timeSlot: string) => void;
  filterPayment: string;
  onChangePayment: (payment: string) => void;
  serviceOptions: string[];
  staffOptions: string[];
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

const PAYMENT_ITEMS_MAP: Record<string, string> = {
  all: "Tất cả thanh toán",
  unpaid: "Chưa thanh toán (unpaid)",
  paid: "Đã thanh toán (paid)",
  partial_fee: "Thu phí hủy / Hoàn 1 phần",
  refunded: "Đã hoàn đủ 100% (refunded)",
};

/** 2-tier Bookings filter bar: 6 operational status tabs + channel/preferred/changes chips & dropdowns. */
export function BookingsFilterBar({
  bookingsMatchingBaseFilters,
  searchQuery,
  onChangeSearch,
  filterStatus,
  onChangeStatus,
  filterChannel,
  onChangeChannel,
  filterPreferredOnly,
  onTogglePreferredOnly,
  filterChangedOnly,
  onToggleChangedOnly,
  filterService,
  onChangeService,
  filterStaff,
  onChangeStaff,
  filterTimeSlot,
  onChangeTimeSlot,
  filterPayment,
  onChangePayment,
  serviceOptions,
  staffOptions,
  hasActiveFilters,
  onResetFilters,
}: BookingsFilterBarProps) {
  const serviceItemsMap: Record<string, string> = {
    all: "Tất cả dịch vụ",
    ...Object.fromEntries(serviceOptions.map((s) => [s, s])),
  };

  const staffItemsMap: Record<string, string> = {
    all: "Tất cả chuyên viên",
    ...Object.fromEntries(staffOptions.map((s) => [s, s])),
  };

  const countForTab = (tabId: string) =>
    bookingsMatchingBaseFilters.filter((b) =>
      isStatusInGroupTab(getDisplayBookingStatus(b), tabId)
    ).length;

  const emergencyCount = countForTab("emergency");

  return (
    <div className="p-4 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-3.5">
      {/* Tầng 1: Tìm kiếm + 6 Tab trạng thái vận hành v1.5 */}
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Tìm theo tên khách, SĐT, tên bé cưng, mã lịch..."
            className="w-full pl-9 pr-4 py-2 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
          />
        </div>

        <Tabs
          value={filterStatus}
          onValueChange={(val) => {
            if (val) onChangeStatus(val as string);
          }}
        >
          <TabsList className="h-auto! flex-wrap gap-1.5 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-2xl">
            {[
              { id: "all", label: `Tất cả (${countForTab("all")})`, urgent: false },
              {
                id: "emergency",
                label: `Cần điều phối (${emergencyCount})`,
                urgent: emergencyCount > 0,
              },
              { id: "upcoming", label: `Sắp tới (${countForTab("upcoming")})`, urgent: false },
              {
                id: "in_service",
                label: `Đang phục vụ (${countForTab("in_service")})`,
                urgent: false,
              },
              {
                id: "Hoàn thành",
                label: `Hoàn thành (${countForTab("Hoàn thành")})`,
                urgent: false,
              },
              {
                id: "cancelled_or_noshow",
                label: `Hủy / Không đến (${countForTab("cancelled_or_noshow")})`,
                urgent: false,
              },
            ].map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  tab.urgent
                    ? "text-rose-600 dark:text-rose-400 data-active:bg-rose-600! data-active:text-white!"
                    : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
                } data-active:shadow-sm`}
              >
                {tab.urgent && <AlertTriangle className="w-3 h-3 shrink-0" />}
                <span>{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Tầng 2A: Bộ lọc phụ nhanh (Kênh Online/Quầy, Đích danh +10%, Có biến động cân/dịch vụ) */}
      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-100 dark:border-border text-xs">
        <span className="text-[11px] font-bold text-zinc-400 mr-1">Lọc nhanh:</span>

        <div className="inline-flex items-center p-0.5 rounded-xl bg-zinc-100 dark:bg-muted border border-zinc-200/70 dark:border-border">
          {(
            [
              { id: "all", label: "Mọi kênh" },
              { id: "online", label: "Online (KH)" },
              { id: "counter", label: "Tại quầy (LT)" },
            ] as const
          ).map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => onChangeChannel(ch.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                filterChannel === ch.id
                  ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                  : "text-zinc-500 hover:text-foreground"
              }`}
            >
              {ch.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onTogglePreferredOnly}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
            filterPreferredOnly
              ? "border-[#6B1F2E] bg-[#6B1F2E]/10 text-[#6B1F2E] dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]"
              : "border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/60 text-zinc-600 dark:text-muted-foreground hover:text-foreground"
          }`}
        >
          <Star className="w-3.5 h-3.5" />
          <span>Chọn đích danh (+10%)</span>
        </button>

        <button
          type="button"
          onClick={onToggleChangedOnly}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
            filterChangedOnly
              ? "border-amber-600 bg-amber-500/15 text-amber-700 dark:border-amber-400 dark:text-amber-300"
              : "border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/60 text-zinc-600 dark:text-muted-foreground hover:text-foreground"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Có biến động cân / dịch vụ</span>
        </button>
      </div>

      {/* Tầng 2B: Dropdown chi tiết */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] gap-3 pt-2 text-xs items-end">
        <div>
          <label className="text-[11px] font-semibold text-zinc-400 block mb-1.5">
            Dịch vụ
          </label>
          <Select
            value={filterService}
            onValueChange={(val) => {
              if (val !== null) onChangeService(val);
            }}
            items={serviceItemsMap}
          >
            <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-semibold text-zinc-700 dark:text-foreground px-3.5">
              <SelectValue>{serviceItemsMap[filterService] || "Tất cả dịch vụ"}</SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-2xl min-w-[220px]">
              <SelectItem value="all" className="text-xs font-medium">
                Tất cả dịch vụ
              </SelectItem>
              {serviceOptions.map((service) => (
                <SelectItem key={service} value={service} className="text-xs font-medium">
                  {service}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="text-[11px] font-semibold text-zinc-400 block mb-1.5">
            Chuyên viên
          </label>
          <Select
            value={filterStaff}
            onValueChange={(val) => {
              if (val !== null) onChangeStaff(val);
            }}
            items={staffItemsMap}
          >
            <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-semibold text-zinc-700 dark:text-foreground px-3.5">
              <SelectValue>{staffItemsMap[filterStaff] || "Tất cả chuyên viên"}</SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-2xl min-w-[230px]">
              <SelectItem value="all" className="text-xs font-medium">
                Tất cả chuyên viên
              </SelectItem>
              {staffOptions.map((staff) => (
                <SelectItem key={staff} value={staff} className="text-xs font-medium">
                  {staff}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="text-[11px] font-semibold text-zinc-400 block mb-1.5">
            Ngày hẹn
          </label>
          <Select
            value={filterTimeSlot}
            onValueChange={(val) => {
              if (val !== null) onChangeTimeSlot(val);
            }}
            items={BOOKING_WEEK_FILTER_LABELS}
          >
            <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-semibold text-zinc-700 dark:text-foreground px-3.5">
              <SelectValue>
                {BOOKING_WEEK_FILTER_LABELS[
                  filterTimeSlot as keyof typeof BOOKING_WEEK_FILTER_LABELS
                ] || BOOKING_WEEK_FILTER_LABELS.all}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-2xl min-w-[200px]">
              {Object.entries(BOOKING_WEEK_FILTER_LABELS).map(([key, label]) => (
                <SelectItem key={key} value={key} className="text-xs font-medium">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="text-[11px] font-semibold text-zinc-400 block mb-1.5">
            Trạng thái thanh toán
          </label>
          <Select
            value={filterPayment}
            onValueChange={(val) => {
              if (val !== null) onChangePayment(val);
            }}
            items={PAYMENT_ITEMS_MAP}
          >
            <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-semibold text-zinc-700 dark:text-foreground px-3.5">
              <SelectValue>
                {PAYMENT_ITEMS_MAP[filterPayment] || "Tất cả thanh toán"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-2xl min-w-[230px]">
              {Object.entries(PAYMENT_ITEMS_MAP).map(([key, label]) => (
                <SelectItem key={key} value={key} className="text-xs font-medium">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col justify-end">
          <div className="h-10 flex items-center justify-end">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] bg-[#FBF6F7] dark:bg-muted hover:bg-[#F3E6E9] dark:hover:bg-muted/80 border border-[#EAD6DA] dark:border-border transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xóa bộ lọc</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
