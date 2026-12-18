"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ClipboardList, ShieldCheck } from "lucide-react";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import type { UnifiedBookingAuditEntry } from "@/sync/servicePricingSync";
import { fetchManagerAuditLogsApi } from "@/services/animora/managerApi";
import {
  formatAuditActionLabel,
  formatAuditActorName,
  formatAuditDiffPair,
  formatAuditEntityLabel,
  isBookingAuditRow,
  safeParseAuditJson,
} from "@/utils/auditLogFormatter";

type AuditFilterCategory =
  | "all"
  | "service_price"
  | "emergency_coordination"
  | "counter_ops";

/** Immutable unified Audit Log panel for Bookings, Emergency Coordination, Service Pricing & Counter Ops backed 100% by SQL Server. */
export function BookingsAuditLogPanel() {
  const [sqlLogs, setSqlLogs] = useState<UnifiedBookingAuditEntry[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<AuditFilterCategory>("all");

  useEffect(() => {
    let cancelled = false;
    void fetchManagerAuditLogsApi({
      auditGroup: "BOOKING_POS,HR_ADMIN",
      limit: 120,
    })
      .then((rows) => {
        if (cancelled) return;
        const mapped: UnifiedBookingAuditEntry[] = rows
          .filter((row) => isBookingAuditRow(row))
          .map((row) => {
            const ent = String(row.entity_name || "").toLowerCase();
            const act = String(row.action_type || "").toUpperCase();
            const oldObj = safeParseAuditJson(row.old_values);
            const newObj = safeParseAuditJson(row.new_values);
            const category: UnifiedBookingAuditEntry["category"] =
              ent.includes("service") || act.includes("PRICE")
                ? "service_price"
                : act.includes("EMERGENCY") || act.includes("REASSIGNMENT") || act.includes("LEAVE")
                  ? "emergency_coordination"
                  : "counter_ops";
            const { before, after } = formatAuditDiffPair(
              row.old_values,
              row.new_values,
              {
                entityName: row.entity_name,
                entityId: row.entity_id,
                actionType: row.action_type,
              }
            );
            return {
              id: `sql-bk-audit-${row.audit_log_id}`,
              category,
              actionLabel: formatAuditActionLabel(row.action_type, oldObj, newObj),
              actorName: formatAuditActorName(row.actor_name, row.actor_role),
              targetCode: formatAuditEntityLabel(
                row.entity_name,
                row.entity_id,
                oldObj,
                newObj
              ),
              beforeState: before,
              afterState: after,
              reason: row.reason || undefined,
              createdAt: row.created_at,
            };
          });
        setSqlLogs(mapped);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const mergedLogs = useMemo(() => {
    const all = [...sqlLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (categoryFilter === "all") return all;
    return all.filter((item) => item.category === categoryFilter);
  }, [categoryFilter, sqlLogs]);

  const badgeStyle = (cat: UnifiedBookingAuditEntry["category"]) => {
    switch (cat) {
      case "service_price":
        return {
          label: "Bảng giá dịch vụ",
          cls: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
        };
      case "emergency_coordination":
        return {
          label: "Điều phối đột xuất",
          cls: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
        };
      default:
        return {
          label: "Thao tác quầy LT",
          cls: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
        };
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm flex flex-col gap-3.5 h-[calc(100vh-205px)] min-h-[420px] overflow-hidden">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-border shrink-0">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
            <span className="truncate">
              Nhật Ký Audit Log Lịch Hẹn &amp; Bảng Giá (Chỉ thêm · Bất biến)
            </span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5 truncate">
            Ghi nhận tự động đổi bảng giá, điều phối PA1/PA2, check-in, dời 30p, cân thực tế và hoàn tác không đến.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 text-xs shrink-0">
          {(
            [
              { id: "all", label: "Tất cả" },
              { id: "service_price", label: "Bảng giá dịch vụ" },
              { id: "emergency_coordination", label: "Điều phối đột xuất" },
              { id: "counter_ops", label: "Thao tác quầy LT" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-colors cursor-pointer ${
                categoryFilter === tab.id
                  ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950"
                  : "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {mergedLogs.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-xs text-zinc-400 italic gap-2">
          <ShieldCheck className="w-6 h-6 opacity-50" />
          <span>Chưa có bản ghi Audit Log nào trong nhóm này.</span>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-2.5 pr-1">
          {mergedLogs.map((log) => {
            const meta = badgeStyle(log.category);
            return (
              <div
                key={log.id}
                className="p-3.5 rounded-2xl border border-zinc-200/70 dark:border-border bg-zinc-50/60 dark:bg-muted/30 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.cls}`}
                    >
                      {meta.label}
                    </span>
                    <span className="font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                      {log.targetCode}
                    </span>
                    <span className="font-bold text-zinc-900 dark:text-foreground">
                      {log.actionLabel}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {formatDateTimeDdMmYyyy(log.createdAt)} · {log.actorName}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] pt-1">
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-card/60 border border-zinc-200/60 dark:border-border/60 min-w-0">
                    <span className="text-[10px] font-bold text-zinc-400 block">
                      TRƯỚC KHI THAY ĐỔI
                    </span>
                    <span className="text-zinc-600 dark:text-muted-foreground break-words">
                      {log.beforeState}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-card/60 border border-zinc-200/60 dark:border-border/60 min-w-0">
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                      SAU KHI THAY ĐỔI
                    </span>
                    <span className="font-semibold text-zinc-800 dark:text-foreground break-words">
                      {log.afterState}
                    </span>
                  </div>
                </div>

                {log.reason && (
                  <div className="text-[11px] text-zinc-500 dark:text-muted-foreground">
                    <span className="font-semibold">Lý do:</span> {log.reason}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
