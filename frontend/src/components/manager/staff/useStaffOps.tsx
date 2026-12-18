"use client";

import { useCallback, useEffect, useState } from "react";
import {
  type LeaveQuotaConfig,
  type ManagerEmployee,
  type StaffRequest,
} from "@/data/managerOpsData";
import {
  fetchManagerLeavesApi,
  fetchManagerStaffApi,
} from "@/services/animora/managerApi";

const DEFAULT_QUOTA: LeaveQuotaConfig = {
  daysPerMonth: 4,
  year: 2026,
  updatedAt: "2026-01-01",
};

/** Truy cập toàn bộ dữ liệu nhân sự vận hành của Manager đồng bộ trực tiếp từ SQL Server. */
export function useStaffOps() {
  const [employees, setEmployees] = useState<ManagerEmployee[]>([]);
  const [requests, setRequests] = useState<StaffRequest[]>([]);
  const [quota, setQuota] = useState<LeaveQuotaConfig>(DEFAULT_QUOTA);

  const reload = useCallback(async () => {
    try {
      const [staffRows, leaveRows] = await Promise.all([
        fetchManagerStaffApi(),
        fetchManagerLeavesApi(),
      ]);
      setEmployees(
        staffRows.map((s) => ({
          id: String(s.user_id),
          name: s.full_name,
          role: s.staff_role === "BS" ? "vet" : "care_staff",
          contract: "full_time",
          title:
            s.staff_role === "BS"
              ? "Bác sĩ Thú y"
              : s.staff_role === "LT"
                ? "Lễ tân Tại quầy"
                : "Nhân viên Chăm sóc",
          phone: s.phone_number || "",
          email: s.email,
          shiftRate: Number(s.current_salary ?? 0),
          shiftsWorked: Number(s.current_month_completed_shifts ?? 0),
          completedAppointments: Number(s.current_month_completed_shifts ?? 0),
          rating: 5.0,
          certificates: [],
        }))
      );
      setRequests(
        leaveRows.map((l) => {
          const st = String(l.leave_status || "").toUpperCase();
          return {
            id: String(l.leave_request_id),
            employeeId: String(l.staff_user_id),
            type: "leave",
            leaveKind:
              String(l.leave_category || "").toUpperCase() === "EMERGENCY"
                ? "unpaid"
                : "annual",
            date: String(l.leave_date || "").slice(0, 10),
            shifts: 1,
            reason: l.reason_detail || l.leave_reason_group,
            status:
              st === "APPROVED"
                ? "approved"
                : st === "REJECTED" || st === "CANCELLED"
                  ? "rejected"
                  : "pending",
            createdAt: (l.created_at || "").slice(0, 10),
          };
        })
      );
    } catch {
      // handled cleanly by parent workspace
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void reload();
    });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const employeeById = (id: string) => employees.find((e) => e.id === id);

  return {
    employees,
    setEmployees,
    requests,
    setRequests,
    quota,
    setQuota,
    employeeById,
    reload,
  };
}

export const panelCard =
  "p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm";
export const thClass =
  "py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]";
export const inputClass =
  "w-full px-3 py-2 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]";
export const primaryBtn =
  "px-3 py-1.5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs cursor-pointer shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
export const approveBtn =
  "px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer";
export const rejectBtn =
  "px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/40 hover:bg-rose-100 font-bold text-[11px] cursor-pointer";

export function StatusPill({ status }: { status: "pending" | "approved" | "rejected" }) {
  const map = {
    pending: { label: "Chờ duyệt", cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
    approved: { label: "Đã duyệt", cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    rejected: { label: "Từ chối", cls: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
  }[status];
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${map.cls}`}>
      {map.label}
    </span>
  );
}
