"use client";

import { useState, useMemo } from "react";
import { ExpertAppointment } from "@/types/expert.type";
import { getTodayLocalIso } from "@/utils/dateFormat";

const VALID_TABS = new Set(["all", "pending", "upcoming", "in_progress", "completed", "cancelled"]);
const VALID_DATE_RANGES = new Set(["all", "today", "week"]);

export function useAppointmentFilters(
  appointments: ExpertAppointment[],
  queryCode?: string | null,
  queryTab?: string | null,
  queryDate?: string | null
) {
  const resolvedTab = queryTab && VALID_TABS.has(queryTab) ? queryTab : "all";
  const resolvedDate = queryDate && VALID_DATE_RANGES.has(queryDate) ? queryDate : "all";

  const [activeTab, setActiveTab] = useState<string>(resolvedTab);
  const [filterService, setFilterService] = useState<string>("all");
  const [filterPayment, setFilterPayment] = useState<string>("all");
  const [filterDateRange, setFilterDateRange] = useState<string>(resolvedDate);

  const paramSyncKey = `${resolvedTab}:${resolvedDate}`;
  const [prevParamSyncKey, setPrevParamSyncKey] = useState<string>(paramSyncKey);
  if (prevParamSyncKey !== paramSyncKey) {
    setPrevParamSyncKey(paramSyncKey);
    setActiveTab(resolvedTab);
    setFilterDateRange(resolvedDate);
  }

  const [selectedAppt, setSelectedAppt] = useState<ExpertAppointment | null>(() => {
    if (queryCode) {
      return appointments.find((a) => a.code === queryCode) || null;
    }
    return null;
  });

  const [todayIso] = useState<string>(() =>
    typeof window !== "undefined" ? getTodayLocalIso() : "2026-11-17"
  );

  const baseFilteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      // Service filter
      if (filterService !== "all" && a.serviceId !== filterService) return false;

      // Payment timing filter
      if (filterPayment !== "all" && a.paymentTiming !== filterPayment) return false;

      // Date range filter
      if (filterDateRange === "today") {
        if (!a.startAt.startsWith(todayIso)) return false;
      } else if (filterDateRange === "week") {
        if (a.startAt < todayIso) return false;
      }

      return true;
    });
  }, [appointments, filterService, filterPayment, filterDateRange, todayIso]);

  const filteredAppointments = useMemo(() => {
    if (activeTab === "all") return baseFilteredAppointments;
    return baseFilteredAppointments.filter((a) => a.status === activeTab);
  }, [baseFilteredAppointments, activeTab]);

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: baseFilteredAppointments.length,
      pending: 0,
      upcoming: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0,
    };
    baseFilteredAppointments.forEach((a) => {
      if (counts[a.status] !== undefined) counts[a.status]++;
    });
    return counts;
  }, [baseFilteredAppointments]);

  return {
    activeTab,
    setActiveTab,
    filterService,
    setFilterService,
    filterPayment,
    setFilterPayment,
    filterDateRange,
    setFilterDateRange,
    selectedAppt,
    setSelectedAppt,
    filteredAppointments,
    tabCounts,
    todayIso,
  };
}

