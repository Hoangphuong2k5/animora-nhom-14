"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileHeart,
  Plus,
  ShieldCheck,
  Syringe,
  UserRound,
} from "lucide-react";
import type { HealthEntry, HealthEntryKind } from "@/types/expert.type";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";

interface HealthCareTimelineProps {
  entries: HealthEntry[];
  petName?: string;
  onAddNote?: () => void;
}

const KIND_META: Record<
  HealthEntryKind,
  {
    label: string;
    badgeClass: string;
    nodeClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  vaccine: {
    label: "Tiêm phòng",
    badgeClass:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
    nodeClass:
      "bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    Icon: Syringe,
  },
  deworm: {
    label: "Tẩy giun",
    badgeClass:
      "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300",
    nodeClass:
      "bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
    Icon: ShieldCheck,
  },
  service_note: {
    label: "Theo dõi / Tái khám",
    badgeClass:
      "bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300",
    nodeClass:
      "bg-purple-50 text-purple-600 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800",
    Icon: ClipboardList,
  },
  illness: {
    label: "Bệnh sử",
    badgeClass:
      "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
    nodeClass:
      "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    Icon: Activity,
  },
};

const FILTER_ORDER: HealthEntryKind[] = [
  "vaccine",
  "deworm",
  "service_note",
  "illness",
];

function getReminderBadge(
  entry: HealthEntry,
  todayIso: string
): { label: string; className: string; isOverdue: boolean } | null {
  if (entry.reminderStatus === "COMPLETED") {
    return {
      label: "Đã thực hiện",
      className:
        "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
      isOverdue: false,
    };
  }
  if (!entry.nextDueDate) return null;

  const todayDate = new Date(`${todayIso}T00:00:00`);
  const dueDate = new Date(`${entry.nextDueDate}T00:00:00`);
  if (Number.isNaN(dueDate.getTime())) return null;

  const diffDays = Math.round(
    (dueDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays < 0) {
    return {
      label: "Quá hạn nhắc",
      className:
        "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
      isOverdue: true,
    };
  }
  if (diffDays <= 14) {
    return {
      label: diffDays === 0 ? "Đến hạn hôm nay" : `Còn ${diffDays} ngày`,
      className:
        "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
      isOverdue: false,
    };
  }
  return {
    label: "Đang theo dõi",
    className:
      "bg-zinc-100 text-zinc-600 dark:bg-muted dark:text-muted-foreground",
    isOverdue: false,
  };
}

export function HealthCareTimeline({
  entries,
  petName,
  onAddNote,
}: HealthCareTimelineProps) {
  const [activeKind, setActiveKind] = useState<"all" | HealthEntryKind>("all");
  const todayIso = getTodayLocalIso();

  const countsByKind = useMemo(() => {
    const counts: Record<HealthEntryKind, number> = {
      vaccine: 0,
      deworm: 0,
      service_note: 0,
      illness: 0,
    };
    for (const e of entries) {
      if (e.kind in counts) counts[e.kind] += 1;
    }
    return counts;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    if (activeKind === "all") return entries;
    return entries.filter((e) => e.kind === activeKind);
  }, [entries, activeKind]);

  return (
    <section className="rounded-3xl border border-zinc-200/80 dark:border-border bg-white/90 dark:bg-card/85 backdrop-blur-md p-5 space-y-4 shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#FF7F6B]/15 text-[#FF7F6B] flex items-center justify-center shrink-0">
            <FileHeart className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2">
            <h3 className="font-heading font-extrabold text-sm sm:text-base text-zinc-900 dark:text-foreground">
              Nhật Ký Chăm Sóc &amp; Tiêm Chủng
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground">
              {entries.length}
            </span>
          </div>
        </div>

        {onAddNote && (
          <button
            type="button"
            onClick={onAddNote}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-bold text-zinc-700 dark:text-foreground hover:border-[#6B1F2E]/40 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm ghi nhận</span>
          </button>
        )}
      </div>

      {/* Bộ lọc phân loại */}
      {entries.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveKind("all")}
            className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
              activeKind === "all"
                ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-[#1B1117]"
                : "bg-zinc-100/90 dark:bg-muted/70 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
            }`}
          >
            Tất cả ({entries.length})
          </button>
          {FILTER_ORDER.filter(
            (kind) => kind !== "illness" || countsByKind.illness > 0
          ).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setActiveKind(kind)}
              className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                activeKind === kind
                  ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-[#1B1117]"
                  : "bg-zinc-100/90 dark:bg-muted/70 text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
              }`}
            >
              {KIND_META[kind].label} ({countsByKind[kind]})
            </button>
          ))}
        </div>
      )}

      {/* Nội dung */}
      {entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#EBCFC6] dark:border-border bg-[#FAF6F0]/55 dark:bg-muted/25 py-8 px-5 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white dark:bg-card border border-[#EBCFC6]/80 dark:border-border shadow-xs flex items-center justify-center text-[#FF7F6B]">
            <FileHeart className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-sm">
            <p className="text-xs font-extrabold text-zinc-800 dark:text-foreground">
              Chưa có nhật ký tiêm chủng hoặc ghi chú theo dõi
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-muted-foreground leading-relaxed">
              Ghi nhận mũi tiêm phòng, lịch tẩy giun hoặc lưu ý theo dõi cho{" "}
              {petName ? `bé ${petName}` : "thú cưng"} để đồng bộ lịch nhắc tới chủ nuôi.
            </p>
          </div>
          {onAddNote && (
            <button
              type="button"
              onClick={onAddNote}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border border-[#6B1F2E]/30 dark:border-[#FF7F6B]/40 bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] hover:bg-[#6B1F2E]/5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm ghi chú đầu tiên</span>
            </button>
          )}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="p-6 rounded-2xl border border-dashed border-zinc-200 dark:border-border bg-zinc-50/40 dark:bg-muted/20 text-center space-y-2 text-xs">
          <p className="text-zinc-500 dark:text-muted-foreground">
            Chưa có bản ghi nào thuộc mục &ldquo;{KIND_META[activeKind as HealthEntryKind]?.label}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setActiveKind("all")}
            className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline cursor-pointer"
          >
            Xem tất cả ({entries.length})
          </button>
        </div>
      ) : (
        <div className="relative space-y-3">
          {filteredEntries.map((entry, index) => {
            const meta = KIND_META[entry.kind] ?? KIND_META.service_note;
            const KindIcon = meta.Icon;
            const statusBadge = getReminderBadge(entry, todayIso);
            const isLast = index === filteredEntries.length - 1;
            const performedLabel = formatDateDdMmYyyy(
              entry.performedDate || entry.date
            );

            return (
              <div key={entry.id} className="relative flex gap-3">
                {/* Cột trục Timeline */}
                <div className="flex flex-col items-center shrink-0 pt-1">
                  <div
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${meta.nodeClass}`}
                  >
                    <KindIcon className="w-4 h-4" />
                  </div>
                  {!isLast && (
                    <div className="w-px flex-1 bg-zinc-200/90 dark:bg-border my-1.5" />
                  )}
                </div>

                {/* Thẻ nội dung */}
                <article className="flex-1 min-w-0 p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/35 hover:border-[#EBCFC6] dark:hover:border-border/90 transition-colors space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <h4 className="font-extrabold text-zinc-900 dark:text-foreground text-xs sm:text-[13px]">
                        {entry.title}
                      </h4>
                      {statusBadge && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] ${statusBadge.className}`}
                        >
                          {entry.reminderStatus === "COMPLETED" ? (
                            <CheckCircle2 className="w-2.5 h-2.5" />
                          ) : (
                            <Clock className="w-2.5 h-2.5" />
                          )}
                          <span>{statusBadge.label}</span>
                        </span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-muted-foreground shrink-0">
                      <Calendar className="w-3 h-3" />
                      <span>
                        {entry.performedDate
                          ? `Thực hiện: ${performedLabel}`
                          : performedLabel}
                      </span>
                    </span>
                  </div>

                  {entry.detail && (
                    <p className="text-zinc-600 dark:text-foreground/80 leading-relaxed text-xs">
                      {entry.detail}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-zinc-200/60 dark:border-border/70 text-[11px] text-zinc-400 dark:text-muted-foreground">
                    {entry.nextDueDate ? (
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          statusBadge?.isOverdue
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-[#6B1F2E] dark:text-[#FF7F6B]"
                        }`}
                      >
                        <Bell className="w-3 h-3" />
                        <span>
                          Lịch nhắc tiếp theo:{" "}
                          {formatDateDdMmYyyy(entry.nextDueDate)}
                        </span>
                      </span>
                    ) : (
                      <span />
                    )}

                    {entry.authorName && (
                      <span className="inline-flex items-center gap-1">
                        <UserRound className="w-3 h-3" />
                        <span>Ghi nhận bởi: {entry.authorName}</span>
                      </span>
                    )}
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
