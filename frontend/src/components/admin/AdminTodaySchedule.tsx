"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Phone,
  Play,
  RefreshCw,
  Sparkles,
  User,
} from "lucide-react";
import { toast } from "sonner";
import {
  fetchManagerBookingsApi,
  type ManagerBookingRow,
} from "@/services/animora/managerApi";
import { getTodayLocalIso } from "@/utils/dateFormat";

interface TodayAppointment {
  id: string;
  time: string;
  period: "morning" | "afternoon";
  petName: string;
  petType: "Chó" | "Mèo";
  ownerName: string;
  phone: string;
  service: string;
  staff: string;
  status: "waiting" | "in_progress" | "completed";
}

function mapRowToTodaySlot(row: ManagerBookingRow): TodayAppointment {
  const start = String(row.start_time || "09:00").slice(0, 5);
  const hour = Number(start.split(":")[0] || 9);
  const st = String(row.appointment_status || "").toUpperCase();
  return {
    id: String(row.appointment_id),
    time: start,
    period: hour < 12 ? "morning" : "afternoon",
    petName: row.pet_name || "Thú cưng",
    petType: String(row.species_code || "").toUpperCase() === "CAT" ? "Mèo" : "Chó",
    ownerName: row.customer_name || "Khách hàng",
    phone: row.customer_phone || "",
    service: row.service_name || "Dịch vụ Animora",
    staff: row.staff_name || "Chuyên viên Animora",
    status:
      st === "COMPLETED"
        ? "completed"
        : st === "IN_PROGRESS" || st === "CHECKED_IN"
          ? "in_progress"
          : "waiting",
  };
}

export function AdminTodaySchedule() {
  const [appointments, setAppointments] = useState<TodayAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadToday = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const today = getTodayLocalIso();
      const rows = await fetchManagerBookingsApi({
        fromDate: today,
        toDate: today,
      });
      setAppointments(rows.map(mapRowToTodaySlot));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải lịch trình hôm nay từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadToday();
    });
    return () => {
      cancelled = true;
    };
  }, [loadToday]);

  const handleUpdateStatus = (id: string, nextStatus: "in_progress" | "completed") => {
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a))
    );
    toast.info(
      nextStatus === "in_progress"
        ? "Trạng thái ca làm việc được đồng bộ trực tiếp từ cổng Bác sĩ / Lễ tân."
        : "Trạng thái hoàn thành được cập nhật từ cổng Chuyên viên."
    );
  };

  const completedCount = appointments.filter((a) => a.status === "completed").length;

  return (
    <div className="p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
              Lịch Trình Ca Chăm Sóc Hôm Nay
            </h2>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Phân bổ bác sĩ và tình trạng tiếp nhận bé cưng tại phòng khám (SQL Server)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadToday()}
            className="p-1.5 rounded-lg border border-zinc-200 dark:border-border hover:bg-zinc-50 dark:hover:bg-muted cursor-pointer"
            title="Làm mới"
          >
            <RefreshCw className="w-3.5 h-3.5 text-zinc-500" />
          </button>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            Đã xong: {completedCount}/{appointments.length} ca
          </span>
        </div>
      </div>

      {loading && (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
          <span>Đang tải lịch trình hôm nay...</span>
        </div>
      )}

      {!loading && error && (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/70 text-xs text-rose-700 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <AlertCircle className="w-4 h-4" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => void loadToday()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && appointments.length === 0 && (
        <div className="py-6 text-center text-xs text-zinc-500">
          Chưa có lịch hẹn nào được ghi nhận cho hôm nay.
        </div>
      )}

      <div className="space-y-3">
        {appointments.map((item) => (
          <div
            key={item.id}
            className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              item.status === "in_progress"
                ? "bg-[#FF7F6B]/5 border-[#FF7F6B]/30 dark:bg-[#FF7F6B]/10"
                : item.status === "completed"
                ? "bg-zinc-50 dark:bg-muted/40 border-zinc-200/60 dark:border-border opacity-80"
                : "bg-white dark:bg-card border-zinc-200/80 dark:border-border"
            }`}
          >
            {/* Left: Time & Pet Info */}
            <div className="flex items-start gap-3.5">
              <div className="flex flex-col items-center justify-center w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-muted font-mono font-bold text-xs text-zinc-800 dark:text-foreground/90 shrink-0">
                <span>{item.time}</span>
                <span className="text-[9px] font-sans text-zinc-400 uppercase font-semibold">
                  {item.period === "morning" ? "Sáng" : "Chiều"}
                </span>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-zinc-900 dark:text-foreground">
                    {item.petName}
                  </span>
                  <span className="text-xs">{item.petType === "Chó" ? "🐶" : "🐱"}</span>
                  {item.status === "in_progress" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FF7F6B] text-white animate-pulse">
                      <Sparkles className="w-2.5 h-2.5" /> Đang phục vụ
                    </span>
                  )}
                </div>

                <div className="text-xs text-zinc-600 dark:text-foreground/80 font-medium mt-0.5">
                  {item.service}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400 mt-1">
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3" /> {item.ownerName}
                  </span>
                  <span className="flex items-center gap-1">
                    <Phone className="w-3 h-3" /> {item.phone}
                  </span>
                  <span className="text-zinc-400">• Phụ trách: {item.staff}</span>
                </div>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2 self-end sm:self-center">
              {item.status === "waiting" && (
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(item.id, "in_progress")}
                  className="px-3 py-1.5 rounded-xl bg-[#6B1F2E] text-white hover:bg-[#8C2B3E] text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Tiếp nhận</span>
                </button>
              )}

              {item.status === "in_progress" && (
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(item.id, "completed")}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Hoàn tất ca</span>
                </button>
              )}

              {item.status === "completed" && (
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Đã xong
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

