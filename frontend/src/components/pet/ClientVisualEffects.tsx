"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "@/contexts/ThemeContext";
import { PawBubbleLayer } from "./PawBubbleLayer";
import { CursorPawTrail } from "./CursorPawTrail";
import { isInternalPortalRoute } from "@/utils/pawBubbles";

export function ClientVisualEffects() {
  const [isMounted, setIsMounted] = useState(false);
  const pathname = usePathname();
  const { darkMode } = useTheme();

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setIsMounted(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Các trang nội bộ admin, quản lý, nhân viên, bác sĩ, lễ tân, nhà cung cấp không chạy hiệu ứng
  const isInternalPortal = isInternalPortalRoute(pathname);

  if (!isMounted || isInternalPortal) {
    return null;
  }

  return (
    <>
      <PawBubbleLayer darkMode={darkMode} />
      <CursorPawTrail darkMode={darkMode} />
    </>
  );
}
