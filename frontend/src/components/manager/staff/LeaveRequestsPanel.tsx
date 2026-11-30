"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Eye,
  History,
  Info,
  Lock,
  Plus,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import { getLeaveTypeLabel } from "@/utils/expertPolicy";
import {
  ADMIN_BOOKINGS_SYNC_EVENT,
  EXPERT_SYNC_EVENT,
  STAFF_AUDIT_SYNC_EVENT,
  approveOrRejectExpertLeaveWithResult,
  previewRegularLeaveApproval,
  readAllExpertProfiles,
  readAllExpertShiftRequests,
  readLiveBookingsSnapshot,
  readStaffAuditLogs,
  type AggregatedShiftRequest,
  type RegularLeaveApprovalPreview,
} from "@/utils/clinicalSync";
import {
  RECEPTIONIST_SYNC_EVENT,
  readReceptionistLeaveRequests,
  reviewReceptionistLeaveRequest,
  type ReceptionistLeaveRequest,
} from "@/data/receptionistOpsData";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  StatusPill,
  approveBtn,
  panelCard,
  rejectBtn,
  thClass,
} from "./useStaffOps";
import { RejectReasonDialog } from "./RejectReasonDialog";
import { EmergencyLeaveDialog } from "./EmergencyLeaveDialog";
import {
  ImpactedAppointmentsBanner,
  type EmergencyCreatedBannerData,
} from "./ImpactedAppointmentsBanner";
import { StaffAuditLogPanel } from "./StaffAuditLogPanel";
import type {
  ExpertProfile,
  LeaveReasonType,
  ShiftRequestKind,
} from "@/types/expert.type";

type UnifiedRole = "vet" | "care" | "receptionist";
type LeaveCategoryFilter = "all" | "regular" | "emergency";

interface UnifiedLeaveRow {
  source: "expert" | "receptionist";
  staffId: string;
  staffName: string;
  role: UnifiedRole;
  reqId: string;
  kind: ShiftRequestKind | "leave";
  leaveType?: LeaveReasonType;
  date: string;
  shift?: "morning" | "afternoon";
  reason: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  exceedsMonthlyLeaveLimit?: boolean;
  policyWarnings?: string[];
  adminNote?: string;
  coverStaffName?: string;
  createdByManager?: boolean;
}

interface PendingEmergencyBookingItem {
  id: string;
  code: string;
  date: string;
  startTime: string;
  staffName: string;
  petName: string;
  serviceName: string;
  isPreferredStaff: boolean;
}

interface LeaveRequestsPanelProps {
  readOnly?: boolean;
}

const COVER_PRESETS = [
  "Quản lý phòng khám (trực quầy hỗ trợ)",
  "Phan Thị Đình Thùy (hỗ trợ quầy luân phiên)",
  "Nguyễn Văn Tuấn Anh (hỗ trợ quầy luân phiên)",
];

/**
 * Module 5.1 & 5.2 (Animora v1.5) – Duyệt đơn nghỉ phép thường & tạo nghỉ đột xuất:
 * - Modal Xem trước tác động (Impact Preview) từng mã DL-... trước khi xác nhận duyệt (BR-STF-02).
 * - Cảnh báo độ phủ 0 BS trực & Trống quầy Lễ tân (kèm phân công người trực quầy thay).
 * - Hàng đợi Ca chờ điều phối từ Nghỉ đột xuất bền vững sau F5 (BR-STF-05).
 * - Hỗ trợ chế độ readOnly cho Admin (/admin/staff).
 */
export function LeaveRequestsPanel({ readOnly = false }: LeaveRequestsPanelProps) {
  const { user: currentManager } = useAuth();
  const managerDisplayName =
    currentManager?.fullName?.trim() || "Quản lý phòng khám";

  const [expertItems, setExpertItems] = useState<AggregatedShiftRequest[]>(() =>
    typeof window !== "undefined" ? readAllExpertShiftRequests() : []
  );
  const [recItems, setRecItems] = useState<ReceptionistLeaveRequest[]>(() =>
    typeof window !== "undefined" ? readReceptionistLeaveRequests() : []
  );
  const [expertProfiles, setExpertProfiles] = useState<ExpertProfile[]>(() =>
    typeof window !== "undefined" ? readAllExpertProfiles() : []
  );
  const [pendingCoordQueue, setPendingCoordQueue] = useState<
    PendingEmergencyBookingItem[]
  >([]);

  const [leaveCategoryFilter, setLeaveCategoryFilter] =
    useState<LeaveCategoryFilter>("all");
  const [roleFilter, setRoleFilter] = useState<"all" | UnifiedRole>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");
  const [rejectTarget, setRejectTarget] = useState<{
    source: "expert" | "receptionist";
    staffId: string;
    reqId: string;
  } | null>(null);
  const [emergencyModalOpen, setEmergencyModalOpen] = useState(false);
  const [leaveAuditOpen, setLeaveAuditOpen] = useState(false);
  const [leaveAuditCount, setLeaveAuditCount] = useState(0);
  const [lastEmergencyBanner, setLastEmergencyBanner] =
    useState<EmergencyCreatedBannerData | null>(null);

  // Impact Preview Modal state (BR-STF-02 / BR-STF-03)
  const [approveModalItem, setApproveModalItem] = useState<UnifiedLeaveRow | null>(
    null
  );
  const [approvePreview, setApprovePreview] =
    useState<RegularLeaveApprovalPreview | null>(null);
  const [approveNote, setApproveNote] = useState<string>("");
  const [approveCoverStaff, setApproveCoverStaff] = useState<string>("");

  const refreshRequests = useCallback(() => {
    setExpertItems(readAllExpertShiftRequests());
    setRecItems(readReceptionistLeaveRequests());
    setExpertProfiles(readAllExpertProfiles());
    const bookings = readLiveBookingsSnapshot();
    const coordItems: PendingEmergencyBookingItem[] = bookings
      .filter(
        (b) =>
          String(b.status || "") === "Cần điều phối" ||
          Boolean(b.needsEmergencyReassign)
      )
      .filter((b) => {
        const st = String(b.status || "");
        return st !== "Đã hủy" && st !== "Hoàn thành" && st !== "Không đến";
      })
      .map((b) => ({
        id: String(b.id || ""),
        code: String(b.code || b.id || ""),
        date: String(b.date || ""),
        startTime: String(b.startTime || b.timeSlot || "09:00").slice(0, 5),
        staffName: String(b.doctorName || b.staffName || "Nhân sự"),
        petName: String(b.petName || "Thú cưng"),
        serviceName: String(b.service || "Dịch vụ"),
        isPreferredStaff: Boolean(b.isPreferredStaff),
      }));
    setPendingCoordQueue(coordItems);
    setLeaveAuditCount(
      readStaffAuditLogs().filter((l) => l.category !== "salary").length
    );
  }, []);

  useEffect(() => {
    queueMicrotask(refreshRequests);
    window.addEventListener(EXPERT_SYNC_EVENT, refreshRequests);
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, refreshRequests);
    window.addEventListener(ADMIN_BOOKINGS_SYNC_EVENT, refreshRequests);
    window.addEventListener(STAFF_AUDIT_SYNC_EVENT, refreshRequests);
    window.addEventListener("storage", refreshRequests);
    return () => {
      window.removeEventListener(EXPERT_SYNC_EVENT, refreshRequests);
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, refreshRequests);
      window.removeEventListener(ADMIN_BOOKINGS_SYNC_EVENT, refreshRequests);
      window.removeEventListener(STAFF_AUDIT_SYNC_EVENT, refreshRequests);
      window.removeEventListener("storage", refreshRequests);
    };
  }, [refreshRequests]);

  const unifiedItems = useMemo<UnifiedLeaveRow[]>(() => {
    const fromExperts: UnifiedLeaveRow[] = expertItems.map((item) => ({
      source: "expert",
      staffId: item.expertId,
      staffName: item.profile.fullName,
      role: item.profile.expertType === "vet" ? "vet" : "care",
      reqId: item.request.id,
      kind: item.request.kind,
      leaveType: item.request.leaveType,
      date: item.request.date,
      shift: item.request.shift,
      reason: item.request.reason,
      status: item.request.status,
      createdAt: item.request.createdAt,
      exceedsMonthlyLeaveLimit: item.request.exceedsMonthlyLeaveLimit,
      policyWarnings: item.request.policyWarnings,
      adminNote: item.request.adminNote,
    }));

    const fromReceptionists: UnifiedLeaveRow[] = recItems.map((r) => ({
      source: "receptionist",
      staffId: r.staffId,
      staffName: r.staffName,
      role: "receptionist",
      reqId: r.id,
      kind: "leave",
      leaveType: r.leaveType,
      date: r.date,
      reason: r.reason,
      status: r.status,
      createdAt: r.createdAt,
      exceedsMonthlyLeaveLimit: r.exceedsMonthlyLeaveLimit,
      policyWarnings: r.policyWarnings,
      adminNote: r.managerNote,
      coverStaffName: r.coverStaffName,
      createdByManager: r.createdByManager,
    }));

    return [...fromExperts, ...fromReceptionists];
  }, [expertItems, recItems]);

  const filtered = useMemo(() => {
    return unifiedItems
      .filter((item) => {
        if (leaveCategoryFilter === "emergency") {
          return item.leaveType === "emergency";
        }
        if (leaveCategoryFilter === "regular") {
          return item.leaveType !== "emergency";
        }
        return true;
      })
      .filter((item) => roleFilter === "all" || item.role === roleFilter)
      .filter((item) => statusFilter === "all" || item.status === statusFilter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [unifiedItems, leaveCategoryFilter, roleFilter, statusFilter]);

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedRequests,
  } = usePagination(filtered, 5);

  const regularPendingCount = unifiedItems.filter(
    (i) => i.leaveType !== "emergency" && i.status === "pending"
  ).length;
  const emergencyCount = unifiedItems.filter(
    (i) => i.leaveType === "emergency"
  ).length;

  const openApprovePreviewModal = (item: UnifiedLeaveRow) => {
    if (readOnly) return;
    setApproveNote("");
    setApproveCoverStaff("");
    if (item.source === "expert") {
      const preview = previewRegularLeaveApproval(item.staffId, item.reqId);
      setApprovePreview(preview);
    } else {
      setApprovePreview(null);
    }
    setApproveModalItem(item);
  };

  const handleConfirmApprove = () => {
    if (!approveModalItem || readOnly) return;

    if (approveModalItem.source === "receptionist") {
      const res = reviewReceptionistLeaveRequest(
        approveModalItem.reqId,
        "approved",
        managerDisplayName,
        approveNote,
        approveCoverStaff
      );
      if (!res) {
        toast.error("Không tìm thấy đơn xin nghỉ phép của Lễ tân.");
        return;
      }
      refreshRequests();
      setApproveModalItem(null);
      toast.success(
        approveCoverStaff.trim()
          ? `Đã duyệt đơn Lễ tân (Trực quầy thay: ${approveCoverStaff.trim()}, không khóa slot khách)!`
          : "Đã duyệt đơn nghỉ phép Lễ tân (không khóa slot khách hàng)!"
      );
      return;
    }

    const res = approveOrRejectExpertLeaveWithResult(
      approveModalItem.staffId,
      approveModalItem.reqId,
      "approved",
      approveNote,
      managerDisplayName
    );
    if (!res.ok) {
      toast.error(res.error || "Không thể duyệt đơn nghỉ phép.");
      return;
    }
    refreshRequests();
    setApproveModalItem(null);
    toast.success(
      res.reassignedCount > 0
        ? `Đã duyệt đơn & tự động chuyển ${res.reassignedCount} lịch tự gán sang đồng nghiệp rảnh!`
        : "Đã phê duyệt đơn nghỉ phép và khóa slot trên lịch chuyên viên!"
    );
  };

  const handleRejectConfirmed = (reason: string) => {
    if (!rejectTarget || readOnly) return;
    if (rejectTarget.source === "receptionist") {
      const res = reviewReceptionistLeaveRequest(
        rejectTarget.reqId,
        "rejected",
        managerDisplayName,
        reason
      );
      if (!res) {
        toast.error("Không tìm thấy đơn xin nghỉ phép của Lễ tân.");
      } else {
        refreshRequests();
        toast.success("Đã từ chối đơn nghỉ phép Lễ tân và gửi phản hồi.");
      }
    } else {
      const res = approveOrRejectExpertLeaveWithResult(
        rejectTarget.staffId,
        rejectTarget.reqId,
        "rejected",
        reason,
        managerDisplayName
      );
      if (!res.ok) {
        toast.error(res.error || "Không thể từ chối đơn đăng ký.");
      } else {
        refreshRequests();
        toast.success("Đã từ chối đơn và nhả trạng thái hold slot cho chuyên viên.");
      }
    }
    setRejectTarget(null);
  };

  return (
    <div className="space-y-4">
      {/* Persistent Queue: Bookings currently waiting for Emergency Coordination (BR-STF-05) */}
      {pendingCoordQueue.length > 0 && (
        <div className="p-3.5 sm:p-4 rounded-2xl border border-rose-300 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/25 text-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-rose-900 dark:text-rose-200">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>
                Hàng đợi Cần điều phối từ Nghỉ đột xuất ({pendingCoordQueue.length} lịch hẹn đang chờ xử lý)
              </span>
            </div>
            <Link
              href={readOnly ? "/admin/bookings" : "/manager/bookings?status=emergency"}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition-colors"
            >
              <span>{readOnly ? "Xem Lịch hẹn →" : "Điều phối ngay →"}</span>
            </Link>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pendingCoordQueue.slice(0, 8).map((b) => (
              <Link
                key={b.id || b.code}
                href={
                  readOnly
                    ? "/admin/bookings"
                    : `/manager/bookings?code=${encodeURIComponent(b.code)}`
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-card border border-rose-200 dark:border-rose-800 hover:border-rose-400 transition-colors text-[11px]"
              >
                <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
                  {b.code}
                </span>
                <span className="text-zinc-500">
                  {formatDateDdMmYyyy(b.date)} {b.startTime}
                </span>
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  {b.staffName}
                </span>
                {b.isPreferredStaff && (
                  <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 text-[9px] font-extrabold">
                    +10% Đích danh
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className={`${panelCard} space-y-4`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              {readOnly
                ? "Tra Cứu Đơn Xin Nghỉ Phép & Nghỉ Đột Xuất"
                : "Duyệt Đơn Xin Nghỉ Phép & Nghỉ Đột Xuất"}
            </h3>
            <Popover>
              <PopoverTrigger
                type="button"
                aria-label="Thông tin quy tắc duyệt đơn"
                title="Xem quy tắc duyệt đơn"
                className="inline-flex items-center justify-center rounded-full p-1 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 transition-colors cursor-pointer"
              >
                <Info className="w-4 h-4" />
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-80 sm:w-96 p-3.5 rounded-2xl text-xs space-y-2.5 leading-relaxed"
              >
                <p className="text-zinc-600 dark:text-zinc-300">
                  Quỹ nghỉ chuẩn{" "}
                  <strong className="text-zinc-900 dark:text-foreground">
                    4 ngày/tháng
                  </strong>{" "}
                  (nghỉ nguyên ngày, reset ngày 01). Đơn đã duyệt không thể hủy.
                </p>
                <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200/60 dark:border-sky-900 text-[11px] text-sky-800 dark:text-sky-300 space-y-1">
                  <div>
                    <strong>• BS &amp; NVCS (Nghỉ thường):</strong> Gửi trước{" "}
                    <strong>≥ 2 ngày</strong>; chặn nếu có lịch{" "}
                    <strong>chọn đích danh (+10%)</strong>. Lịch tự gán vẫn được gửi và{" "}
                    <strong>tự chuyển sang đồng nghiệp ít ca nhất</strong> trong 1 transaction khi QL duyệt (chặn duyệt nếu hết người thay).
                  </div>
                  <div>
                    <strong>• Lễ tân:</strong> Không khóa slot đặt lịch khách; QL nhận cảnh báo{" "}
                    <strong>trống quầy</strong> để bố trí người trực thay.
                  </div>
                  <div>
                    <strong>• Nghỉ đột xuất:</strong> Hết 4 ngày vẫn cho QL tạo và tự gắn cờ{" "}
                    <strong>Vượt hạn mức (Nghỉ không lương)</strong>.
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setLeaveAuditOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground text-xs font-bold shadow-xs transition-colors cursor-pointer"
              title="Xem nhật ký sự kiện gửi/hủy/duyệt/đột xuất & đồng bộ lịch (EC-02)"
            >
              <History className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Nhật ký xử lý</span>
              {leaveAuditCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-zinc-100 dark:bg-muted text-[10px] font-extrabold text-zinc-600 dark:text-zinc-300">
                  {leaveAuditCount}
                </span>
              )}
            </button>

            {!readOnly ? (
              <button
                type="button"
                onClick={() => setEmergencyModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo nghỉ đột xuất</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300 text-xs font-bold">
                <Eye className="w-3.5 h-3.5" />
                Chế độ chỉ xem (Admin)
              </span>
            )}

            {/* Status Segmented Switcher */}
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-zinc-100/80 dark:bg-muted/50 p-1 border border-zinc-200/70 dark:border-border/60 text-xs w-fit">
              {(["all", "pending", "approved", "rejected"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setStatusFilter(s);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                    statusFilter === s
                      ? "bg-[#6B1F2E] text-white shadow-xs"
                      : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
                  }`}
                >
                  {
                    {
                      all: "Tất cả",
                      pending: "Chờ duyệt",
                      approved: "Đã duyệt",
                      rejected: "Từ chối",
                    }[s]
                  }
                </button>
              ))}
            </div>
          </div>
        </div>

        {lastEmergencyBanner && (
          <ImpactedAppointmentsBanner
            data={lastEmergencyBanner}
            onDismiss={() => setLastEmergencyBanner(null)}
          />
        )}

        {/* Filter Bar: Regular vs Emergency Leave + Role Select */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-zinc-100 dark:border-border/60">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-zinc-100/80 dark:bg-muted/50 p-1 border border-zinc-200/70 dark:border-border/60">
            {(
              [
                { id: "all", label: "Tất cả đơn" },
                { id: "regular", label: `Nghỉ phép thường (${regularPendingCount} chờ)` },
                { id: "emergency", label: `Nghỉ đột xuất (${emergencyCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`req-type-${t.id}`}
                onClick={() => {
                  setLeaveCategoryFilter(t.id);
                  setCurrentPage(1);
                  if (t.id === "emergency" && statusFilter === "pending") {
                    setStatusFilter("all");
                  }
                }}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                  leaveCategoryFilter === t.id
                    ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                    : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-zinc-400 font-semibold">Vai trò:</span>
            <Select
              value={roleFilter}
              onValueChange={(val) => {
                if (val) {
                  setRoleFilter(val as "all" | UnifiedRole);
                  setCurrentPage(1);
                }
              }}
              items={{
                all: "Tất cả vai trò",
                vet: "Bác sĩ thú y",
                care: "NV Chăm sóc",
                receptionist: "Lễ tân",
              }}
            >
              <SelectTrigger className="w-40 h-9! rounded-xl bg-zinc-100/80 dark:bg-muted/50 border-zinc-200/70 dark:border-border/60 text-xs font-semibold px-3">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả vai trò</SelectItem>
                <SelectItem value="vet">Bác sĩ thú y</SelectItem>
                <SelectItem value="care">NV Chăm sóc</SelectItem>
                <SelectItem value="receptionist">Lễ tân</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60">
              <TableRow className="hover:bg-transparent">
                <TableHead className={thClass}>Nhân sự</TableHead>
                <TableHead className={thClass}>Loại nghỉ</TableHead>
                <TableHead className={thClass}>Ngày nghỉ</TableHead>
                <TableHead className={thClass}>Thời lượng</TableHead>
                <TableHead className={thClass}>Lý do &amp; Cảnh báo chính sách</TableHead>
                <TableHead className={`${thClass} text-center`}>Trạng thái</TableHead>
                <TableHead className={`${thClass} text-center`}>Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRequests.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-zinc-400">
                    Không có đơn xin nghỉ phép nào phù hợp bộ lọc.
                  </TableCell>
                </TableRow>
              )}
              {paginatedRequests.map((item) => {
                const roleLabel =
                  item.role === "vet"
                    ? "Bác sĩ thú y"
                    : item.role === "care"
                    ? "NV Chăm sóc"
                    : "Lễ tân";

                return (
                  <TableRow
                    key={`${item.source}-${item.staffId}-${item.reqId}`}
                    data-testid={`req-row-${item.reqId}`}
                  >
                    <TableCell className="py-3 px-3">
                      <div className="font-bold text-zinc-900 dark:text-foreground">
                        {item.staffName}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        {roleLabel} •{" "}
                        <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                          Full-time
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-3">
                      <div className="font-bold text-zinc-900 dark:text-foreground">
                        {item.leaveType === "emergency"
                          ? item.role === "receptionist"
                            ? "Nghỉ gấp LT (QL tạo hộ)"
                            : "Nghỉ đột xuất (QL tạo)"
                          : "Nghỉ phép thường"}
                      </div>
                      {item.leaveType && (
                        <div className="text-[10px] text-zinc-500">
                          Loại: {getLeaveTypeLabel(item.leaveType)}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                      <div>{formatDateDdMmYyyy(item.date)}</div>
                      <div className="text-[10px] text-rose-600 dark:text-rose-400 font-sans font-semibold">
                        {item.role === "receptionist"
                          ? "Cả ngày • Không khóa slot"
                          : "Nghỉ cả ngày"}
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-3 font-semibold whitespace-nowrap">
                      1 ngày
                    </TableCell>

                    <TableCell className="py-3 px-3 max-w-[280px] whitespace-normal space-y-1.5">
                      <div className="text-zinc-700 dark:text-zinc-300">{item.reason}</div>

                      <div className="flex flex-wrap gap-1">
                        {item.exceedsMonthlyLeaveLimit && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Vượt hạn mức (Nghỉ không lương)</span>
                          </span>
                        )}

                        {item.role === "receptionist" &&
                          item.status !== "rejected" &&
                          !item.coverStaffName && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>Trống quầy — cần bố trí người trực thay</span>
                            </span>
                          )}

                        {item.coverStaffName && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <UserCheck className="w-3 h-3 shrink-0" />
                            <span>Trực quầy thay: {item.coverStaffName}</span>
                          </span>
                        )}
                      </div>

                      {item.policyWarnings &&
                        item.policyWarnings.length > 0 &&
                        item.role !== "receptionist" && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-400 italic">
                            {item.policyWarnings[0]}
                          </div>
                        )}

                      {item.adminNote && (
                        <div className="text-[10px] text-zinc-500 bg-zinc-100 dark:bg-muted px-2 py-0.5 rounded">
                          Ghi chú QL: {item.adminNote}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="py-3 px-3 text-center">
                      <StatusPill status={item.status} />
                    </TableCell>

                    <TableCell className="py-3 px-3 text-center whitespace-nowrap">
                      {readOnly ? (
                        <span className="text-[10px] text-zinc-400 italic">Chỉ xem</span>
                      ) : item.status === "pending" ? (
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            className={approveBtn}
                            data-testid={`req-approve-${item.reqId}`}
                            onClick={() => openApprovePreviewModal(item)}
                          >
                            Duyệt
                          </button>
                          <button
                            type="button"
                            className={rejectBtn}
                            onClick={() =>
                              setRejectTarget({
                                source: item.source,
                                staffId: item.staffId,
                                reqId: item.reqId,
                              })
                            }
                          >
                            Từ chối
                          </button>
                        </div>
                      ) : item.status === "approved" && item.kind === "leave" ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400 italic">
                          <Lock className="w-3 h-3" /> Đã duyệt – không thể hủy
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-400 italic">Đã xử lý</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
        />
      </div>

      {/* Modal Xem Trước Tác Động Duyệt Đơn (BR-STF-02 / BR-STF-03 - Câu 1 Option C) */}
      <Dialog
        open={Boolean(approveModalItem)}
        onOpenChange={(open) => {
          if (!open) setApproveModalItem(null);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-zinc-900 dark:text-foreground">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Xem Trước Tác Động Trước Khi Duyệt Đơn
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Hệ thống kiểm tra xung đột lịch hẹn, độ phủ trực và đồng bộ tự chuyển lịch tự gán trong 1 giao dịch.
            </DialogDescription>
          </DialogHeader>

          {approveModalItem && (
            <div className="space-y-4 text-xs">
              {/* Summary Strip */}
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-zinc-200/70 dark:border-border flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-zinc-900 dark:text-foreground">
                    {approveModalItem.staffName}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {getLeaveTypeLabel(approveModalItem.leaveType)} • Lý do:{" "}
                    {approveModalItem.reason}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/20 dark:text-[#FF7F6B] font-mono font-bold shrink-0">
                  {formatDateDdMmYyyy(approveModalItem.date)}
                </span>
              </div>

              {/* Expert Impact Analysis */}
              {approveModalItem.source === "expert" && approvePreview && (
                <div className="space-y-3">
                  {!approvePreview.canApprove ? (
                    <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 space-y-2">
                      <div className="font-bold flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>Chặn duyệt đơn nghỉ phép thường</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        {approvePreview.blockReason}
                      </p>
                      {(approvePreview.preferredConflicts.length > 0 ||
                        approvePreview.unassignableBookings.length > 0) && (
                        <div className="space-y-1 pt-1">
                          {[
                            ...approvePreview.preferredConflicts,
                            ...approvePreview.unassignableBookings,
                          ].map((c) => (
                            <div
                              key={c.bookingId || c.bookingCode}
                              className="px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-card border border-rose-200 dark:border-rose-900 flex items-center justify-between text-[11px]"
                            >
                              <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
                                {c.bookingCode} ({c.startTime}–{c.endTime})
                              </span>
                              <span className="text-zinc-600 dark:text-zinc-300">
                                {c.serviceName} •{" "}
                                <strong>
                                  {c.isPreferredStaff
                                    ? "Chọn đích danh (+10%)"
                                    : "Hết đồng nghiệp rảnh"}
                                </strong>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {approvePreview.plannedReassignments.length > 0 ? (
                        <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
                          <div className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              Sẽ tự động chuyển {approvePreview.plannedReassignments.length} lịch tự gán sang đồng nghiệp ít ca nhất:
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            {approvePreview.plannedReassignments.map((p) => (
                              <div
                                key={p.bookingId || p.bookingCode}
                                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-card border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mr-1.5">
                                    {p.bookingCode}
                                  </span>
                                  <span className="text-zinc-500">
                                    {p.startTime}–{p.endTime} • {p.serviceName}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 font-bold text-zinc-900 dark:text-foreground shrink-0">
                                  <ArrowRight className="w-3 h-3 text-emerald-600" />
                                  <span>{p.toStaffName}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            Ngày {formatDateDdMmYyyy(approveModalItem.date)} chưa có lịch hẹn khách hàng — có thể phê duyệt và khóa slot ngay.
                          </span>
                        </div>
                      )}

                      {approvePreview.willLeaveZeroVets && (
                        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            <strong>Cảnh báo độ phủ:</strong> Nếu duyệt đơn này, ngày{" "}
                            {formatDateDdMmYyyy(approveModalItem.date)} sẽ còn{" "}
                            <strong>0 Bác sĩ trực khám</strong> tại phòng khám.
                          </span>
                        </div>
                      )}

                      {approvePreview.invalidatedSupplementalCount > 0 && (
                        <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-zinc-300 text-[11px]">
                          • Sẽ tự động vô hiệu{" "}
                          <strong>{approvePreview.invalidatedSupplementalCount} Ca bổ sung cao điểm</strong>{" "}
                          cùng ngày trên Lịch làm việc (EC-02).
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Receptionist Impact & Cover Staff */}
              {approveModalItem.source === "receptionist" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Cảnh báo trống quầy Lễ tân:</strong> Đơn nghỉ của Lễ tân{" "}
                      <strong>không khóa slot đặt lịch khách hàng</strong>. Vui lòng bố trí người trực quầy thay thế ngày{" "}
                      {formatDateDdMmYyyy(approveModalItem.date)}.
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-zinc-700 dark:text-foreground flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                      <span>Người trực quầy thay thế (khuyến nghị ghi nhận)</span>
                    </label>
                    <input
                      type="text"
                      value={approveCoverStaff}
                      onChange={(e) => setApproveCoverStaff(e.target.value)}
                      placeholder="VD: Quản lý trực quầy hỗ trợ hoặc NV luân phiên..."
                      className="w-full h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {COVER_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setApproveCoverStaff(preset)}
                          className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-muted hover:bg-zinc-200 text-[10px] font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Optional manager note */}
              {(!approvePreview || approvePreview.canApprove) && (
                <div className="space-y-1">
                  <label className="font-bold text-zinc-700 dark:text-foreground block">
                    Ghi chú phản hồi (tuỳ chọn — lưu vào Audit Log)
                  </label>
                  <Textarea
                    rows={2}
                    value={approveNote}
                    onChange={(e) => setApproveNote(e.target.value)}
                    placeholder="VD: Đã duyệt, bàn giao ca đầy đủ trước ngày nghỉ..."
                    className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-border">
                <button
                  type="button"
                  onClick={() => setApproveModalItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
                >
                  Đóng
                </button>
                {approvePreview && !approvePreview.canApprove ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = approveModalItem;
                      setApproveModalItem(null);
                      setRejectTarget({
                        source: target.source,
                        staffId: target.staffId,
                        reqId: target.reqId,
                      });
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                  >
                    Chuyển sang Từ chối đơn
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConfirmApprove}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
                  >
                    {approveModalItem.source === "receptionist"
                      ? "Xác nhận duyệt đơn Lễ tân"
                      : "Xác nhận duyệt & Đồng bộ"}
                  </button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <RejectReasonDialog
        open={Boolean(rejectTarget)}
        title="Từ chối đơn xin nghỉ phép"
        defaultReason="Ca trực cần đảm bảo đủ nhân sự phục vụ khách hàng."
        presetReasons={[
          "Ca trực cần đảm bảo đủ nhân sự phục vụ khách hàng.",
          "Quầy lễ tân chưa có người trực thay trong ngày này.",
          "Ngày xin nghỉ có lịch chọn đích danh (+10%) hoặc hết đồng nghiệp rảnh thay thế.",
          "Cần nộp đơn trước tối thiểu 2 ngày theo quy định.",
        ]}
        onCancel={() => setRejectTarget(null)}
        onConfirm={handleRejectConfirmed}
      />

      {!readOnly && (
        <EmergencyLeaveDialog
          open={emergencyModalOpen}
          onOpenChange={setEmergencyModalOpen}
          expertProfiles={expertProfiles}
          managerDisplayName={managerDisplayName}
          onCreated={(result) => {
            setLastEmergencyBanner(result);
            setStatusFilter("approved");
            setLeaveCategoryFilter("all");
            refreshRequests();
          }}
        />
      )}

      {/* Drawer Nhật ký Audit Log Nghỉ phép & Đồng bộ Lịch (scope="leave") */}
      <Sheet open={leaveAuditOpen} onOpenChange={setLeaveAuditOpen}>
        <SheetContent
          side="right"
          showCloseButton={true}
          className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-2xl p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
        >
          <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
            <SheetTitle className="text-base font-bold flex items-center gap-2 text-zinc-900 dark:text-foreground">
              <History className="w-4 h-4 text-[#FF7F6B]" />
              Nhật Ký Xử Lý Nghỉ Phép &amp; Đồng Bộ Lịch (Audit Log)
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Lưu bất biến toàn bộ sự kiện gửi/tự hủy/duyệt/từ chối đơn nghỉ (BS, NVCS, LT), tạo nghỉ đột xuất, tự chuyển ca &amp; vô hiệu Ca bổ sung (EC-02).
            </SheetDescription>
          </SheetHeader>
          <ScrollArea className="flex-1 min-h-0 overflow-hidden">
            <div className="p-6">
              <StaffAuditLogPanel scope="leave" compact />
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </div>
  );
}
