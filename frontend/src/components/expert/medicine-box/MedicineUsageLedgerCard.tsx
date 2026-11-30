"use client";

import React, { useMemo, useState } from "react";
import { Clock, History, Search } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import type {
  MedicineBoxLogAction,
  MedicineBoxLogEntry,
} from "@/types/expert.type";

const LOG_ACTION_META: Record<
  MedicineBoxLogAction,
  { label: string; cls: string }
> = {
  po_allocation: {
    label: "Nhập kho từ đơn NCC (+)",
    cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  request_add: {
    label: "QL duyệt đề xuất bổ sung",
    cls: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  usage: {
    label: "Xuất dùng tại phòng khám (−)",
    cls: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
  },
  sale: {
    label: "Bán đơn thuốc / Shop (−)",
    cls: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  },
  sale_return: {
    label: "Hoàn bán Shop (+)",
    cls: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300",
  },
  adjustment: {
    label: "Điều chỉnh kiểm kê (±)",
    cls: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  remove_return: {
    label: "Điều chỉnh hoàn kho (+)",
    cls: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
  remove_dispose: {
    label: "Xuất hủy / Hết hạn (−)",
    cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  discontinue: {
    label: "Ngừng kinh doanh Shop",
    cls: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
};

type LedgerScope = "mine" | "all";
type TimeRangeFilter = "all" | "7d" | "30d";

interface MedicineUsageLedgerCardProps {
  expertId: string;
  doctorName: string;
  logs: MedicineBoxLogEntry[];
}

export function MedicineUsageLedgerCard({
  expertId,
  doctorName,
  logs,
}: MedicineUsageLedgerCardProps) {
  const [scope, setScope] = useState<LedgerScope>("mine");
  const [logActionFilter, setLogActionFilter] = useState<
    "all" | MedicineBoxLogAction
  >("all");
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [referenceNowMs] = useState<number>(() => Date.now());

  const PAGE_SIZE = 10;

  const myUsageCount = useMemo(
    () =>
      logs.filter((l) => l.action === "usage" && l.expertId === expertId)
        .length,
    [logs, expertId]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const maxAgeMs =
      timeRange === "7d"
        ? 7 * 86400 * 1000
        : timeRange === "30d"
        ? 30 * 86400 * 1000
        : Infinity;

    return logs.filter((l) => {
      if (scope === "mine") {
        if (l.expertId !== expertId || l.action !== "usage") return false;
      } else if (logActionFilter !== "all" && l.action !== logActionFilter) {
        return false;
      }

      if (maxAgeMs !== Infinity) {
        const ts = Date.parse(l.createdAt);
        if (Number.isFinite(ts) && referenceNowMs - ts > maxAgeMs) return false;
      }

      if (q) {
        const hay = `${l.medicineName} ${l.referenceCode || ""} ${
          l.expertName || ""
        } ${l.actorLabel || ""} ${l.note || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [logs, scope, expertId, logActionFilter, timeRange, searchQuery, referenceNowMs]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleLogs = filteredLogs.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div className="rounded-3xl border border-zinc-200/80 dark:border-border bg-white/80 dark:bg-card/80 backdrop-blur-md p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="font-heading font-extrabold text-sm text-zinc-900 dark:text-foreground flex items-center gap-2">
            <History className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            Sổ Xuất Dùng &amp; Lịch Sử Kho Thuốc Chung ({doctorName})
          </h3>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Đọc trực tiếp từ 1 sổ cái kho duy nhất (khớp 100% với Tab Lịch sử kho
            của Quản lý &amp; Admin).
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-zinc-100/80 dark:bg-muted/50 p-1 border border-zinc-200/70 dark:border-border/60 text-xs w-fit">
          <button
            type="button"
            onClick={() => {
              setScope("mine");
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
              scope === "mine"
                ? "bg-[#6B1F2E] text-white shadow-xs"
                : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
            }`}
          >
            Thuốc tôi đã dùng ({myUsageCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setScope("all");
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
              scope === "all"
                ? "bg-[#6B1F2E] text-white shadow-xs"
                : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
            }`}
          >
            Toàn bộ kho thuốc chung ({logs.length})
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo mã ca khám, mã đơn, tên thuốc hoặc ghi chú..."
            className="w-full h-8.5 pl-8.5 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/40 text-xs text-zinc-900 dark:text-foreground focus:outline-none focus:border-[#6B1F2E]"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Select
            value={timeRange}
            onValueChange={(val) => {
              if (val !== null) {
                setTimeRange(val as TimeRangeFilter);
                setPage(1);
              }
            }}
            items={{
              all: "Mọi thời gian",
              "7d": "7 ngày gần nhất",
              "30d": "30 ngày gần nhất",
            }}
          >
            <SelectTrigger className="h-8.5! min-w-[140px] rounded-xl border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-semibold cursor-pointer">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi thời gian</SelectItem>
              <SelectItem value="7d">7 ngày gần nhất</SelectItem>
              <SelectItem value="30d">30 ngày gần nhất</SelectItem>
            </SelectContent>
          </Select>

          {scope === "all" && (
            <Select
              value={logActionFilter}
              onValueChange={(val) => {
                if (val !== null) {
                  setLogActionFilter(val as "all" | MedicineBoxLogAction);
                  setPage(1);
                }
              }}
              items={{
                all: "Tất cả loại GD",
                usage: "Xuất dùng BS (−)",
                sale: "Bán đơn thuốc / Shop (−)",
                po_allocation: "Nhập từ đơn NCC (+)",
                sale_return: "Hoàn bán (+)",
                remove_dispose: "Xuất hủy / Hết hạn (−)",
                adjustment: "Điều chỉnh kiểm kê (±)",
                request_add: "QL duyệt đề xuất",
                discontinue: "Ngừng kinh doanh",
              }}
            >
              <SelectTrigger className="h-8.5! min-w-[185px] rounded-xl border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-semibold cursor-pointer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả loại GD</SelectItem>
                <SelectItem value="usage">Xuất dùng BS (−)</SelectItem>
                <SelectItem value="sale">Bán đơn thuốc / Shop (−)</SelectItem>
                <SelectItem value="po_allocation">Nhập từ đơn NCC (+)</SelectItem>
                <SelectItem value="sale_return">Hoàn bán (+)</SelectItem>
                <SelectItem value="remove_dispose">Xuất hủy / Hết hạn (−)</SelectItem>
                <SelectItem value="adjustment">Điều chỉnh kiểm kê (±)</SelectItem>
                <SelectItem value="request_add">QL duyệt đề xuất</SelectItem>
                <SelectItem value="discontinue">Ngừng kinh doanh</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="p-6 text-center text-xs text-zinc-400">
          Chưa có bản ghi lịch sử kho thuốc nào phù hợp bộ lọc.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-zinc-100 dark:divide-border">
            {visibleLogs.map((log) => {
              const meta = LOG_ACTION_META[log.action] ?? LOG_ACTION_META.usage;
              return (
                <div
                  key={log.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                      <span className="font-bold text-zinc-900 dark:text-foreground">
                        {log.medicineName}
                      </span>
                      <span className="text-[10px] font-semibold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        {log.expertId === "warehouse"
                          ? log.expertName || "Kho chung"
                          : log.expertName}
                      </span>
                      {log.referenceCode && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-zinc-300 font-bold">
                          Mã: {log.referenceCode}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400">
                        <Clock className="w-3 h-3 shrink-0" />
                        {formatDateTimeDdMmYyyy(log.createdAt)}
                      </span>
                      {log.note && <span>• {log.note}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-right">
                    <span
                      className={`font-extrabold ${
                        log.quantityDelta > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : log.quantityDelta < 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-zinc-500"
                      }`}
                    >
                      {log.quantityDelta > 0
                        ? `+${log.quantityDelta}`
                        : log.quantityDelta}{" "}
                      {log.unit}
                    </span>
                    <span className="text-[11px] text-zinc-400 font-mono">
                      (Tồn kho: {log.beforeShelfStock} → {log.afterShelfStock})
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="pt-2 flex items-center justify-between text-[11px] text-zinc-500">
              <span>
                Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredLogs.length)} /{" "}
                {filteredLogs.length} giao dịch
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-border font-bold disabled:opacity-40 cursor-pointer hover:bg-zinc-100 dark:hover:bg-muted"
                >
                  Trước
                </button>
                <span className="font-bold px-2">
                  Trang {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-border font-bold disabled:opacity-40 cursor-pointer hover:bg-zinc-100 dark:hover:bg-muted"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

