"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from "lucide-react";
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
  unpaid: "Chưa thanh toán",
  paid: "Đã thanh toán",
  partial_fee: "Thu phí hủy / Hoàn 1 phần",
  refunded: "Đã hoàn đủ 100%",
};

const CHANNEL_LABELS: Record<"online" | "counter", string> = {
  online: "Online (KH)",
  counter: "Tại quầy (LT)",
};

/** Compact 2-row Bookings filter bar with collapsible advanced filters & removable active chips. */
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
  const [showAdvanced, setShowAdvanced] = useState(false);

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

  const advancedActiveCount =
    (filterChannel !== "all" ? 1 : 0) +
    (filterStaff !== "all" ? 1 : 0) +
    (filterPayment !== "all" ? 1 : 0) +
    (filterPreferredOnly ? 1 : 0) +
    (filterChangedOnly ? 1 : 0);

  return (
    <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-2.5">
      {/* Hàng 1: Tìm kiếm + 2 bộ lọc chính inline + Nút Bộ lọc nâng cao */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Tìm theo tên khách, SĐT, tên bé cưng, mã lịch..."
            className="w-full h-9 pl-9 pr-8 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-muted/60 text-zinc-900 dark:text-foreground placeholder:text-zinc-400 focus:bg-white dark:focus:bg-card focus:outline-none focus:border-[#6B1F2E] focus:ring-2 focus:ring-[#6B1F2E]/15 dark:focus:border-[#FF7F6B] dark:focus:ring-[#FF7F6B]/20 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch("")}
              aria-label="Xóa từ khóa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-foreground cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          {/* Ngày hẹn */}
          <Select
            value={filterTimeSlot}
            onValueChange={(val) => {
              if (val !== null) onChangeTimeSlot(val);
            }}
            items={BOOKING_WEEK_FILTER_LABELS}
          >
            <SelectTrigger className="w-full sm:w-[155px] h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/60 border-zinc-200 dark:border-border text-xs font-semibold text-zinc-700 dark:text-foreground px-3">
              <SelectValue>
                {BOOKING_WEEK_FILTER_LABELS[
                  filterTimeSlot as keyof typeof BOOKING_WEEK_FILTER_LABELS
                ] || BOOKING_WEEK_FILTER_LABELS.all}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-xl min-w-[180px]">
              {Object.entries(BOOKING_WEEK_FILTER_LABELS).map(([key, label]) => (
                <SelectItem key={key} value={key} className="text-xs font-medium">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Dịch vụ */}
          <Select
            value={filterService}
            onValueChange={(val) => {
              if (val !== null) onChangeService(val);
            }}
            items={serviceItemsMap}
          >
            <SelectTrigger className="w-full sm:w-[190px] h-9! rounded-xl bg-zinc-50/80 dark:bg-muted/60 border-zinc-200 dark:border-border text-xs font-semibold text-zinc-700 dark:text-foreground px-3">
              <SelectValue>{serviceItemsMap[filterService] || "Tất cả dịch vụ"}</SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-xl min-w-[220px]">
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

          {/* Nút mở/đóng Bộ lọc nâng cao */}
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showAdvanced || advancedActiveCount > 0
                ? "border-[#6B1F2E]/40 bg-[#6B1F2E]/10 text-[#6B1F2E] dark:border-[#FF7F6B]/45 dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]"
                : "border-zinc-200 dark:border-border bg-white dark:bg-card text-zinc-600 dark:text-muted-foreground hover:bg-zinc-50 dark:hover:bg-muted hover:text-foreground"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Bộ lọc</span>
            {advancedActiveCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#6B1F2E] dark:bg-[#FF7F6B] text-white dark:text-zinc-950 text-[10px] font-extrabold inline-flex items-center justify-center">
                {advancedActiveCount}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                showAdvanced ? "rotate-180" : ""
              }`}
            />
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              title="Xóa tất cả bộ lọc"
              className="h-9 px-3 rounded-xl text-xs font-bold text-zinc-500 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] hover:bg-zinc-100 dark:hover:bg-muted inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Xóa lọc</span>
            </button>
          )}
        </div>
      </div>

      {/* Hàng 2: 6 Tab trạng thái vận hành gọn */}
      <Tabs
        value={filterStatus}
        onValueChange={(val) => {
          if (val) onChangeStatus(val as string);
        }}
      >
        <TabsList className="h-auto! w-full sm:w-auto flex-wrap justify-start gap-1 bg-zinc-100/80 dark:bg-muted/70 p-1 rounded-xl">
          {[
            { id: "all", label: "Tất cả", count: countForTab("all"), urgent: false },
            {
              id: "emergency",
              label: "Cần điều phối",
              count: emergencyCount,
              urgent: emergencyCount > 0,
            },
            { id: "upcoming", label: "Sắp tới", count: countForTab("upcoming"), urgent: false },
            {
              id: "in_service",
              label: "Đang phục vụ",
              count: countForTab("in_service"),
              urgent: false,
            },
            {
              id: "Hoàn thành",
              label: "Hoàn thành",
              count: countForTab("Hoàn thành"),
              urgent: false,
            },
            {
              id: "cancelled_or_noshow",
              label: "Hủy / Không đến",
              count: countForTab("cancelled_or_noshow"),
              urgent: false,
            },
          ].map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                tab.urgent
                  ? "text-rose-600 dark:text-rose-400 data-active:bg-rose-600! data-active:text-white!"
                  : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground data-active:bg-[#6B1F2E]! data-active:text-white! dark:data-active:bg-primary! dark:data-active:text-primary-foreground!"
              } data-active:shadow-xs`}
            >
              {tab.urgent && <AlertTriangle className="w-3 h-3 shrink-0" />}
              <span>{tab.label}</span>
              <span className="text-[11px] opacity-80 tabular-nums">({tab.count})</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Dải chip tóm tắt bộ lọc nâng cao khi khay đang thu gọn */}
      {!showAdvanced && advancedActiveCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
          <span className="text-zinc-400 font-medium mr-0.5">Đang lọc:</span>

          {filterChannel !== "all" && (
            <button
              type="button"
              onClick={() => onChangeChannel("all")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] font-semibold cursor-pointer hover:opacity-80"
            >
              <span>Kênh: {CHANNEL_LABELS[filterChannel]}</span>
              <X className="w-3 h-3" />
            </button>
          )}

          {filterStaff !== "all" && (
            <button
              type="button"
              onClick={() => onChangeStaff("all")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] font-semibold cursor-pointer hover:opacity-80"
            >
              <span>CV: {filterStaff}</span>
              <X className="w-3 h-3" />
            </button>
          )}

          {filterPayment !== "all" && (
            <button
              type="button"
              onClick={() => onChangePayment("all")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] font-semibold cursor-pointer hover:opacity-80"
            >
              <span>{PAYMENT_ITEMS_MAP[filterPayment] || filterPayment}</span>
              <X className="w-3 h-3" />
            </button>
          )}

          {filterPreferredOnly && (
            <button
              type="button"
              onClick={onTogglePreferredOnly}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] font-semibold cursor-pointer hover:opacity-80"
            >
              <span>Chọn đích danh (+10%)</span>
              <X className="w-3 h-3" />
            </button>
          )}

          {filterChangedOnly && (
            <button
              type="button"
              onClick={onToggleChangedOnly}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer hover:opacity-80"
            >
              <span>Biến động cân / dịch vụ</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Khay Bộ lọc nâng cao (thu gọn mặc định) */}
      {showAdvanced && (
        <div className="p-3 rounded-xl bg-zinc-50/80 dark:bg-muted/35 border border-zinc-200/70 dark:border-border/70 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 items-center">
            {/* Chuyên viên */}
            <Select
              value={filterStaff}
              onValueChange={(val) => {
                if (val !== null) onChangeStaff(val);
              }}
              items={staffItemsMap}
            >
              <SelectTrigger className="w-full h-9! rounded-xl bg-white dark:bg-card border-zinc-200 dark:border-border text-xs font-semibold text-zinc-700 dark:text-foreground px-3">
                <SelectValue>{staffItemsMap[filterStaff] || "Tất cả chuyên viên"}</SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl min-w-[230px]">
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

            {/* Thanh toán */}
            <Select
              value={filterPayment}
              onValueChange={(val) => {
                if (val !== null) onChangePayment(val);
              }}
              items={PAYMENT_ITEMS_MAP}
            >
              <SelectTrigger className="w-full h-9! rounded-xl bg-white dark:bg-card border-zinc-200 dark:border-border text-xs font-semibold text-zinc-700 dark:text-foreground px-3">
                <SelectValue>
                  {PAYMENT_ITEMS_MAP[filterPayment] || "Tất cả thanh toán"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl min-w-[220px]">
                {Object.entries(PAYMENT_ITEMS_MAP).map(([key, label]) => (
                  <SelectItem key={key} value={key} className="text-xs font-medium">
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Kênh đặt */}
            <div className="grid grid-cols-3 p-0.5 h-9 rounded-xl bg-zinc-200/70 dark:bg-muted border border-zinc-200/80 dark:border-border">
              {(
                [
                  { id: "all", label: "Mọi kênh" },
                  { id: "online", label: "Online" },
                  { id: "counter", label: "Tại quầy" },
                ] as const
              ).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onChangeChannel(ch.id)}
                  className={`rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    filterChannel === ch.id
                      ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                      : "text-zinc-500 hover:text-foreground"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onTogglePreferredOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                filterPreferredOnly
                  ? "border-[#6B1F2E]/50 bg-[#6B1F2E]/10 text-[#6B1F2E] dark:border-[#FF7F6B]/50 dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]"
                  : "border-zinc-200 dark:border-border bg-white dark:bg-card text-zinc-600 dark:text-muted-foreground hover:text-foreground"
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              <span>Chọn đích danh (+10%)</span>
            </button>

            <button
              type="button"
              onClick={onToggleChangedOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                filterChangedOnly
                  ? "border-amber-600/50 bg-amber-500/15 text-amber-700 dark:border-amber-400/50 dark:text-amber-300"
                  : "border-zinc-200 dark:border-border bg-white dark:bg-card text-zinc-600 dark:text-muted-foreground hover:text-foreground"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Có biến động cân / dịch vụ</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
