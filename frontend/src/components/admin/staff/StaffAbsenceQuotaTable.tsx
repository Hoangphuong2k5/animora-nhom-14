"use client";

import React from "react";
import { LeaveQuotaPanel } from "@/components/manager/staff/LeaveQuotaPanel";

interface StaffAbsenceQuotaTableProps {
  todayIso?: string;
  rows?: unknown[];
}

/**
 * Dùng chung bảng Quỹ nghỉ phép 4 nhóm chuẩn v1.5 ở chế độ chỉ xem cho Admin (/admin/staff).
 * Giữ props tùy chọn để tương thích ngược.
 */
export function StaffAbsenceQuotaTable(_props: StaffAbsenceQuotaTableProps) {
  void _props;
  return <LeaveQuotaPanel readOnly />;
}
