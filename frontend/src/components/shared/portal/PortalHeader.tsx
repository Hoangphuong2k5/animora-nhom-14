"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import ThemeToggle from "@/components/shared/ThemeToggle";
import { CONFIG } from "@/constants/config.constant";
import { cn } from "@/lib/utils";

type BackendHealthState = "checking" | "connected" | "disconnected" | "unreachable";

const HEALTH_CACHE_TTL_MS = 30_000;
const HEALTH_POLL_INTERVAL_MS = 60_000;

let cachedHealth: { state: BackendHealthState; checkedAt: number } | null = null;
let inFlightHealthCheck: Promise<BackendHealthState> | null = null;

async function probeBackendHealth(force = false): Promise<BackendHealthState> {
  const now = Date.now();
  if (!force && cachedHealth && now - cachedHealth.checkedAt < HEALTH_CACHE_TTL_MS) {
    return cachedHealth.state;
  }
  if (!force && inFlightHealthCheck) {
    return inFlightHealthCheck;
  }

  const baseUrl = CONFIG.PUBLIC_API_URL.replace(/\/+$/, "");
  const task = (async (): Promise<BackendHealthState> => {
    try {
      const res = await fetch(`${baseUrl}/health`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) {
        return "unreachable";
      }
      const payload = (await res.json()) as {
        database?: string;
        data?: { database?: string };
      };
      const dbStatus = String(
        payload?.database ?? payload?.data?.database ?? ""
      ).toLowerCase();
      if (dbStatus === "disconnected") {
        return "disconnected";
      }
      return "connected";
    } catch {
      return "unreachable";
    }
  })();

  inFlightHealthCheck = task;
  try {
    const state = await task;
    cachedHealth = { state, checkedAt: Date.now() };
    return state;
  } finally {
    if (inFlightHealthCheck === task) {
      inFlightHealthCheck = null;
    }
  }
}

export interface PortalHeaderProps {
  searchSlot?: React.ReactNode;
  actionsSlot?: React.ReactNode;
  notificationSlot?: React.ReactNode;
  showThemeToggle?: boolean;
  languageSlot?: React.ReactNode;
  userSlot?: React.ReactNode;
  logoutButton?: React.ReactNode;
  className?: string;
}

export function PortalHeader({
  searchSlot,
  actionsSlot,
  notificationSlot,
  showThemeToggle = true,
  languageSlot,
  userSlot,
  logoutButton,
  className,
}: PortalHeaderProps) {
  const [healthState, setHealthState] = useState<BackendHealthState>(
    () => cachedHealth?.state ?? "checking"
  );
  const [checking, setChecking] = useState(false);

  const runHealthCheck = useCallback(async (force = false) => {
    setChecking(true);
    try {
      const next = await probeBackendHealth(force);
      setHealthState(next);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const check = async (force = false) => {
      const next = await probeBackendHealth(force);
      if (!cancelled) setHealthState(next);
    };

    void check(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void check(true);
      }
    }, HEALTH_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const showDbWarning =
    healthState === "disconnected" || healthState === "unreachable";

  return (
    <div className="sticky top-0 z-30">
      <header
        className={cn(
          "h-16 border-b border-zinc-200/80 dark:border-border bg-white/80 dark:bg-background/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4",
          className
        )}
      >
        {/* Left Search Slot */}
        {searchSlot ? (
          <div className="flex items-center max-w-xs sm:max-w-md w-full">
            {searchSlot}
          </div>
        ) : (
          <div />
        )}

        {/* Right Controls Area */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto">
          {actionsSlot}
          {notificationSlot}
          {languageSlot}
          {showThemeToggle && <ThemeToggle />}
          {userSlot && (
            <>
              <div className="h-4 w-px bg-zinc-200 dark:bg-border" />
              {userSlot}
            </>
          )}
          {logoutButton}
        </div>
      </header>

      {showDbWarning && (
        <div
          role="alert"
          className="border-b border-rose-600/30 bg-rose-600 text-white px-4 sm:px-6 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-sm"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {healthState === "disconnected"
                ? "Cảnh báo: Máy chủ đang mất kết nối SQL Server (database: disconnected) — Các thao tác tạo/cập nhật dữ liệu sẽ không được lưu vào CSDL."
                : "Cảnh báo: Không thể kết nối máy chủ API (/api/v1/health) — Vui lòng kiểm tra tiến trình Backend Express."}
            </span>
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={() => void runHealthCheck(true)}
            className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer transition-colors disabled:opacity-60"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", checking && "animate-spin")} />
            <span>{checking ? "Đang kiểm tra..." : "Kiểm tra lại"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
