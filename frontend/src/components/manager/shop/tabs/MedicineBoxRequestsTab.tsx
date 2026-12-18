"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BriefcaseMedical,
  CheckCircle2,
  ExternalLink,
  History,
  Layers,
  PackagePlus,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TabsContent } from "@/components/ui/tabs";
import { TablePagination } from "@/components/ui/table-pagination";
import { RejectReasonDialog } from "@/components/manager/staff/RejectReasonDialog";
import type { MedicineBoxItem, MedicineBoxRequest } from "@/types/expert.type";
import type { DoctorShelfOverviewRow } from "@/sync/medicineBoxSync";
import type { PurchaseOrder } from "@/data/managerOpsData";
import type { ShopOrder } from "@/components/manager/shop/shopTypesAndData";
import { reviewManagerProposalApi } from "@/services/animora/managerApi";
import type { StockMovementRecord } from "@/sync/stockLedger";
import type { ProductReorderSuggestion } from "@/policies/shopInventoryPolicy";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";

type RequestTypeFilter = "all" | "restock" | "new_medicine" | "discontinue" | "remove";
type RequestStatusFilter = "pending" | "approved" | "rejected" | "all";

const REQ_TYPE_LABELS: Record<RequestTypeFilter, string> = {
  all: "Mọi loại đề xuất",
  restock: "Báo bổ sung kho",
  new_medicine: "Đề xuất thuốc mới",
  discontinue: "Đề xuất ngừng KD",
  remove: "Đề xuất xuất hủy",
};

interface MedicineBoxRequestsTabProps {
  requests: MedicineBoxRequest[];
  items: MedicineBoxItem[];
  overviewRows?: DoctorShelfOverviewRow[];
  movements: StockMovementRecord[];
  orders?: ShopOrder[];
  purchaseOrders?: PurchaseOrder[];
  suggestionsByProductId: Record<string, ProductReorderSuggestion>;
  bookingRoutePrefix: "/manager/bookings" | "/admin/bookings";
  onRefresh: () => void;
  onJumpToUsageLedger: () => void;
  onCreatePOForMedicine?: (shopProductId: string, suggestedQty?: number) => void;
  readOnly?: boolean;
}

export function MedicineBoxRequestsTab({
  requests,
  items,
  overviewRows = [],
  movements,
  orders = [],
  purchaseOrders = [],
  suggestionsByProductId,
  bookingRoutePrefix,
  onRefresh,
  onJumpToUsageLedger,
  onCreatePOForMedicine,
  readOnly = false,
}: MedicineBoxRequestsTabProps) {
  // Section 1: Requests filters & pagination
  const [reqSearch, setReqSearch] = useState("");
  const [reqTypeFilter, setReqTypeFilter] = useState<RequestTypeFilter>("all");
  const [statusFilter, setStatusFilter] =
    useState<RequestStatusFilter>("pending");
  const [reqPage, setReqPage] = useState(1);
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);

  // Section 2: Shared Warehouse vs Doctor Usage filters & pagination
  const [overviewSearch, setOverviewSearch] = useState("");
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("all");
  const [overviewPage, setOverviewPage] = useState(1);
  const [traceRow, setTraceRow] = useState<DoctorShelfOverviewRow | null>(null);

  const PAGE_SIZE = 5;

  const doctorsList = useMemo(() => {
    const first = overviewRows[0];
    if (!first) return [];
    return first.byDoctor.map((d) => ({
      expertId: d.expertId,
      expertName: d.expertName,
    }));
  }, [overviewRows]);

  const filteredRequests = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (reqTypeFilter === "restock" && (r.type !== "add" || r.isNewMedicineProposal)) {
        return false;
      }
      if (reqTypeFilter === "new_medicine" && !(r.type === "add" && r.isNewMedicineProposal)) {
        return false;
      }
      if (reqTypeFilter === "discontinue" && r.type !== "discontinue") {
        return false;
      }
      if (reqTypeFilter === "remove" && r.type !== "remove") {
        return false;
      }
      if (q) {
        const hay = `${r.expertName} ${r.medicineName} ${r.reason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, statusFilter, reqTypeFilter, reqSearch]);

  const reqTotalPages = Math.max(1, Math.ceil(filteredRequests.length / PAGE_SIZE));
  const safeReqPage = Math.min(reqPage, reqTotalPages);
  const paginatedRequests = useMemo(() => {
    const start = (safeReqPage - 1) * PAGE_SIZE;
    return filteredRequests.slice(start, start + PAGE_SIZE);
  }, [filteredRequests, safeReqPage]);

  const filteredOverviewRows = useMemo(() => {
    const q = overviewSearch.trim().toLowerCase();
    return overviewRows.filter((row) => {
      if (q && !row.medicineName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [overviewRows, overviewSearch]);

  const overviewTotalPages = Math.max(
    1,
    Math.ceil(filteredOverviewRows.length / PAGE_SIZE)
  );
  const safeOverviewPage = Math.min(overviewPage, overviewTotalPages);
  const paginatedOverview = useMemo(() => {
    const start = (safeOverviewPage - 1) * PAGE_SIZE;
    return filteredOverviewRows.slice(start, start + PAGE_SIZE);
  }, [filteredOverviewRows, safeOverviewPage]);

  const visibleDoctors = useMemo(() => {
    if (selectedDoctorId === "all") return doctorsList;
    return doctorsList.filter((d) => d.expertId === selectedDoctorId);
  }, [doctorsList, selectedDoctorId]);

  const traceMovements = useMemo(() => {
    if (!traceRow) return [];
    return movements.filter((m) => {
      if (m.type !== "usage") return false;
      const matchesProd =
        m.productId === traceRow.shopProductId ||
        m.productName.toLowerCase() === traceRow.medicineName.toLowerCase();
      if (!matchesProd) return false;
      if (
        selectedDoctorId !== "all" &&
        m.expertId &&
        m.expertId !== selectedDoctorId
      ) {
        return false;
      }
      return true;
    });
  }, [traceRow, movements, selectedDoctorId]);

  const handleApprove = async (reqId: string) => {
    if (readOnly) return;
    const req = requests.find((r) => r.id === reqId);
    try {
      const res = (await reviewManagerProposalApi(reqId, {
        proposalStatus: "APPROVED",
        reviewNote: "Quản lý đã phê duyệt đề xuất kho thuốc",
      })) as { createdProductId?: number | null };
      if (res?.createdProductId || req?.isNewMedicineProposal) {
        toast.success(
          "Đã duyệt tạo SKU thuốc mới! Bấm 'Tạo đơn nhập NCC' hoặc vào tab Kho hàng để gom PO."
        );
      } else if (req?.type === "add") {
        toast.success(
          "Đã duyệt đề xuất bổ sung kho! Nhu cầu đã tự đồng bộ vào Gợi ý nhập kho & có thể gom tạo PO ngay."
        );
      } else {
        toast.success(
          "Đã phê duyệt đề xuất và cập nhật trạng thái Kho thuốc chung!"
        );
      }
      onRefresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể phê duyệt đề xuất."
      );
    }
  };

  const handleConfirmReject = async (reason: string) => {
    if (readOnly || !rejectTarget) return;
    try {
      await reviewManagerProposalApi(rejectTarget, {
        proposalStatus: "REJECTED",
        reviewNote: reason,
      });
      toast.info("Đã từ chối đề xuất và lưu phản hồi.");
      onRefresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể từ chối đề xuất."
      );
    } finally {
      setRejectTarget(null);
    }
  };

  const selectedDoctorLabel =
    selectedDoctorId === "all"
      ? "Tất cả Bác sĩ"
      : doctorsList.find((d) => d.expertId === selectedDoctorId)?.expertName ||
        "Tất cả Bác sĩ";

  return (
    <TabsContent value="medicine-box" className="space-y-5">
      {/* Section 1: Vet Requests */}
      <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <BriefcaseMedical className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              {readOnly
                ? "Tra Cứu Đề Xuất Kho Thuốc Chung Của Bác Sĩ"
                : "Duyệt Đề Xuất Kho Thuốc Chung (Bổ Sung / Thuốc Mới / Xuất Hủy)"}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Duyệt đề xuất từ Bác sĩ để tạo đơn nhập về Kho thuốc chung hoặc ghi nhận xuất hủy / ngừng kinh doanh.
            </p>
          </div>

          <button
            type="button"
            onClick={onJumpToUsageLedger}
            className="self-start sm:self-center px-3 py-2 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted hover:bg-zinc-100 dark:hover:bg-muted/80 text-xs font-bold text-zinc-700 dark:text-foreground inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <History className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            Xem lịch sử xuất dùng BS
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={reqSearch}
                onChange={(e) => {
                  setReqSearch(e.target.value);
                  setReqPage(1);
                }}
                placeholder="Tìm tên thuốc, bác sĩ gửi, lý do..."
                className="w-full h-10 pl-9 pr-9 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
              />
              {reqSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setReqSearch("");
                    setReqPage(1);
                  }}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <Select
              value={reqTypeFilter}
              onValueChange={(val) => {
                if (val) {
                  setReqTypeFilter(val as RequestTypeFilter);
                  setReqPage(1);
                }
              }}
            >
              <SelectTrigger className="w-48 h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                <SelectValue>{REQ_TYPE_LABELS[reqTypeFilter]}</SelectValue>
              </SelectTrigger>
              <SelectContent
                align="start"
                className="w-auto min-w-[215px] rounded-2xl"
              >
                {(Object.keys(REQ_TYPE_LABELS) as RequestTypeFilter[]).map(
                  (key) => (
                    <SelectItem key={key} value={key}>
                      {REQ_TYPE_LABELS[key]}
                    </SelectItem>
                  )
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["pending", "approved", "rejected", "all"] as const).map((s) => {
                const count =
                  s === "all"
                    ? requests.length
                    : requests.filter((r) => r.status === s).length;
                const label = {
                  pending: "Chờ duyệt",
                  approved: "Đã duyệt",
                  rejected: "Từ chối",
                  all: "Tất cả",
                }[s];
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setStatusFilter(s);
                      setReqPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                      statusFilter === s
                        ? "bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950"
                        : "bg-zinc-100 dark:bg-muted/60 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-muted dark:hover:text-foreground"
                    }`}
                  >
                    {label} ({count})
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-zinc-500">
              Hiển thị{" "}
              <strong className="text-zinc-800 dark:text-foreground">
                {filteredRequests.length}
              </strong>{" "}
              đề xuất
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                <TableHead className="py-3 px-3 text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                  Bác sĩ gửi
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                  Loại đề xuất
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                  Thuốc &amp; Số lượng
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                  Trong kho chung
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                  Lý do &amp; Ràng buộc
                </TableHead>
                <TableHead className="py-3 px-3 text-center text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                  Trạng thái
                </TableHead>
                <TableHead className="py-3 px-3 text-right text-zinc-500 uppercase tracking-wider font-semibold text-[11px]">
                  Thao tác
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60">
              {paginatedRequests.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-zinc-400">
                    Không có đề xuất kho thuốc nào phù hợp bộ lọc.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRequests.map((req) => {
                  const matched = items.find(
                    (it) =>
                      (req.shopProductId &&
                        it.shopProductId === req.shopProductId) ||
                      (req.medicineId && it.id === req.medicineId)
                  );

                  const isLowOrEmptyWarehouse =
                    Boolean(matched) &&
                    (matched!.warehouseStock <= 0 ||
                      matched!.warehouseStock < matched!.minShelfThreshold);

                  const canCreatePOForRow =
                    !readOnly &&
                    Boolean(onCreatePOForMedicine) &&
                    Boolean(matched) &&
                    req.type === "add" &&
                    req.status !== "rejected" &&
                    (!req.isNewMedicineProposal || req.status === "approved");

                  const discontinueConstraints = (() => {
                    if (req.type !== "discontinue" || req.status !== "pending" || !matched) {
                      return null;
                    }
                    const pid = String(matched.shopProductId || "");
                    const reasons: string[] = [];
                    const openOrderCount = orders.filter(
                      (o) =>
                        (o.status === "pending" ||
                          o.status === "packing" ||
                          o.status === "shipping") &&
                        o.items.some((it) => String(it.productId || "") === pid)
                    ).length;
                    if (openOrderCount > 0) {
                      reasons.push(`Còn ${openOrderCount} đơn Shop đang xử lý`);
                    }
                    const openPoCount = purchaseOrders.filter(
                      (po) =>
                        po.status !== "received" &&
                        po.status !== "closed_short" &&
                        po.status !== "supplier_rejected" &&
                        po.lines.some((l) => String(l.productId || "") === pid)
                    ).length;
                    if (openPoCount > 0) {
                      reasons.push(`Còn ${openPoCount} đơn nhập PO đang mở`);
                    }
                    return { canDelete: reasons.length === 0, reasons };
                  })();

                  return (
                    <TableRow
                      key={req.id}
                      className="hover:bg-zinc-50 dark:hover:bg-muted/40 transition-colors"
                    >
                      <TableCell className="py-3 px-3 font-bold text-zinc-900 dark:text-foreground whitespace-nowrap">
                        {req.expertName}
                      </TableCell>

                      <TableCell className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            req.type === "add"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : req.type === "discontinue"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          }`}
                        >
                          {req.type === "add"
                            ? req.isNewMedicineProposal
                              ? "Đề xuất thuốc mới"
                              : "Báo bổ sung kho"
                            : req.type === "discontinue"
                            ? "Đề xuất ngừng KD"
                            : "Đề xuất xuất hủy"}
                        </span>
                      </TableCell>

                      <TableCell className="py-3 px-3 max-w-[220px] whitespace-normal">
                        <div className="font-bold text-zinc-900 dark:text-foreground">
                          {req.medicineName}
                        </div>
                        {req.type !== "discontinue" && (
                          <div className="text-[11px] font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                            Đề nghị: {req.quantity} {req.unit}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="py-3 px-3 text-center whitespace-nowrap">
                        {matched ? (
                          <div className="space-y-0.5 text-[11px]">
                            <strong
                              className={
                                isLowOrEmptyWarehouse
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }
                            >
                              {matched.warehouseStock} {matched.unit}
                            </strong>
                            {isLowOrEmptyWarehouse && (
                              <div className="inline-flex items-center gap-0.5 text-[10px] text-rose-600 font-bold block">
                                <AlertTriangle className="w-3 h-3 inline mr-0.5" />
                                {matched.warehouseStock <= 0
                                  ? "Hết hàng"
                                  : "Sắp hết"}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-sky-600 font-semibold">
                            Thuốc mới ngoài kho
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="py-3 px-3 max-w-[240px] whitespace-normal">
                        <div className="text-zinc-700 dark:text-zinc-300">
                          {req.reason}
                        </div>
                        {discontinueConstraints &&
                          discontinueConstraints.reasons.length > 0 && (
                            <div className="text-[10px] text-amber-700 dark:text-amber-300 mt-1 bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded">
                              Ràng buộc: {discontinueConstraints.reasons.join(" · ")}
                            </div>
                          )}
                        {req.adminNote && (
                          <div className="text-[10px] text-zinc-500 mt-1 bg-zinc-100 dark:bg-muted px-2 py-0.5 rounded">
                            QL: {req.adminNote}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            req.status === "approved"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : req.status === "rejected"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {req.status === "approved"
                            ? "Đã duyệt"
                            : req.status === "rejected"
                            ? "Từ chối"
                            : "Chờ duyệt"}
                        </span>
                      </TableCell>

                      <TableCell className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {canCreatePOForRow && matched && (
                            <button
                              type="button"
                              onClick={() =>
                                onCreatePOForMedicine?.(
                                  matched.shopProductId,
                                  req.quantity > 0 ? req.quantity : 20
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
                            >
                              <PackagePlus className="w-3.5 h-3.5" />
                              Tạo đơn nhập NCC
                            </button>
                          )}

                          {!readOnly && req.status === "pending" ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(req.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Duyệt
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectTarget(req.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Từ chối
                              </button>
                            </>
                          ) : (
                            !canCreatePOForRow && (
                              <span className="text-[11px] text-zinc-400">
                                {readOnly ? "Chỉ xem" : "Đã xử lý"}
                              </span>
                            )
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <TablePagination
          currentPage={safeReqPage}
          totalPages={reqTotalPages}
          onPageChange={setReqPage}
        />
      </div>

      {/* Section 2: Shared Medicine Warehouse & Doctor Usage Breakdown */}
      {overviewRows.length > 0 && (
        <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                Đối Chiếu Kho Thuốc Chung &amp; Sản Lượng Xuất Dùng Theo Bác Sĩ
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Toàn bộ thuốc và vắc-xin nằm trong một Kho chung duy nhất; bấm &quot;Truy vết&quot; để xem từng ca khám bác sĩ đã xuất dùng.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-52">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={overviewSearch}
                  onChange={(e) => {
                    setOverviewSearch(e.target.value);
                    setOverviewPage(1);
                  }}
                  placeholder="Tìm tên thuốc / vắc-xin..."
                  className="w-full h-9 pl-8 pr-7 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted"
                />
                {overviewSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setOverviewSearch("");
                      setOverviewPage(1);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <Select
                value={selectedDoctorId}
                onValueChange={(val) => {
                  if (val) setSelectedDoctorId(val);
                }}
              >
                <SelectTrigger className="w-52 h-9! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue>{selectedDoctorLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  className="w-auto min-w-[225px] rounded-2xl"
                >
                  <SelectItem value="all">Tất cả Bác sĩ</SelectItem>
                  {doctorsList.map((doc) => (
                    <SelectItem key={doc.expertId} value={doc.expertId}>
                      {doc.expertName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table className="w-full text-left text-xs">
              <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
                <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                  <TableHead className="py-2.5 px-3 text-zinc-500 uppercase text-[11px] font-semibold">
                    Thuốc / Vắc-xin
                  </TableHead>
                  <TableHead className="py-2.5 px-3 text-center text-zinc-500 uppercase text-[11px] font-semibold">
                    Kho chung
                  </TableHead>
                  {visibleDoctors.map((doc) => (
                    <TableHead
                      key={doc.expertId}
                      className="py-2.5 px-3 text-center text-zinc-500 uppercase text-[11px] font-semibold"
                    >
                      {doc.expertName.replace(/^BS\.\s*/, "")}
                    </TableHead>
                  ))}
                  <TableHead className="py-2.5 px-3 text-center text-zinc-500 uppercase text-[11px] font-semibold">
                    Tổng xuất dùng
                  </TableHead>
                  <TableHead className="py-2.5 px-3 text-center text-zinc-500 uppercase text-[11px] font-semibold">
                    Gợi ý nhập
                  </TableHead>
                  <TableHead className="py-2.5 px-3 text-center text-zinc-500 uppercase text-[11px] font-semibold">
                    Truy vết
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-zinc-100 dark:divide-border/60">
                {paginatedOverview.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={visibleDoctors.length + 5}
                      className="py-8 text-center text-zinc-400"
                    >
                      Không có thuốc nào phù hợp tìm kiếm.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedOverview.map((row) => {
                    const sug = suggestionsByProductId[row.shopProductId];
                    return (
                      <TableRow
                        key={row.shopProductId}
                        className="hover:bg-zinc-50 dark:hover:bg-muted/40"
                      >
                        <TableCell className="py-2.5 px-3 font-semibold text-zinc-900 dark:text-foreground">
                          {row.medicineName}
                          {row.isHidden && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                              Ngừng KD
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-center font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          {row.warehouseStock} {row.unit}
                        </TableCell>
                        {visibleDoctors.map((doc) => {
                          const cell = row.byDoctor.find(
                            (d) => d.expertId === doc.expertId
                          );
                          return (
                            <TableCell
                              key={doc.expertId}
                              className="py-2.5 px-3 text-center font-semibold text-zinc-700 dark:text-zinc-300"
                            >
                              {cell?.shelfStock ?? 0}
                            </TableCell>
                          );
                        })}
                        <TableCell className="py-2.5 px-3 text-center font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] whitespace-nowrap">
                          {row.totalAllocatedOnShelves} {row.unit}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-center whitespace-nowrap">
                          {sug && sug.suggestedQty > 0 ? (
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                onCreatePOForMedicine?.(
                                  row.shopProductId,
                                  sug.suggestedQty
                                )
                              }
                              className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[11px] hover:bg-amber-500/25 disabled:cursor-default cursor-pointer"
                            >
                              Nhập +{sug.suggestedQty}
                            </button>
                          ) : (
                            <span className="text-[11px] text-zinc-400">
                              Đủ hàng
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setTraceRow(row)}
                            className="px-2.5 py-1 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 font-bold text-[11px] text-zinc-700 dark:text-foreground cursor-pointer"
                          >
                            Truy vết
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          <TablePagination
            currentPage={safeOverviewPage}
            totalPages={overviewTotalPages}
            onPageChange={setOverviewPage}
          />
        </div>
      )}

      {/* Usage Trace Drawer (Deep-link tới Lịch hẹn DL-...) */}
      <Sheet
        open={Boolean(traceRow)}
        onOpenChange={(open) => {
          if (!open) setTraceRow(null);
        }}
      >
        <SheetContent
          side="right"
          showCloseButton={true}
          className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
        >
          {traceRow && (
            <>
              <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
                <span className="text-xs font-mono font-bold text-[#FF7F6B]">
                  {traceRow.shopProductId}
                </span>
                <SheetTitle className="text-base font-bold">
                  Truy Vết Xuất Dùng — {traceRow.medicineName}
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                  Đang có trong kho chung: {traceRow.warehouseStock}{" "}
                  {traceRow.unit} · Lọc bác sĩ: {selectedDoctorLabel}
                </SheetDescription>
              </SheetHeader>

              <ScrollArea className="flex-1 min-h-0 overflow-hidden">
                <div className="p-6 space-y-3 text-xs">
                  {traceMovements.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground">
                      Chưa ghi nhận giao dịch xuất dùng lâm sàng nào cho thuốc này trong Lịch sử kho.
                    </div>
                  ) : (
                    traceMovements.map((m) => (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-2xl border border-border bg-muted/40 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-foreground">
                            {m.expertName || m.actorName}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {formatDateTimeDdMmYyyy(m.createdAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-rose-600 dark:text-rose-400">
                            {m.quantityDelta} {m.unit || traceRow.unit}
                            <span className="font-mono font-normal text-muted-foreground ml-2">
                              ({m.beforeStock} → {m.afterStock})
                            </span>
                          </span>
                          {m.bookingCode && (
                            <Link
                              href={`${bookingRoutePrefix}?code=${encodeURIComponent(
                                m.bookingCode
                              )}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-500/12 text-violet-700 dark:text-violet-300 font-mono text-[11px] font-bold hover:underline"
                            >
                              {m.bookingCode}
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}
                        </div>
                        {m.reason && (
                          <p className="text-[11px] text-muted-foreground">
                            {m.reason}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>

              <div className="px-6 py-4 border-t border-border shrink-0 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTraceRow(null);
                    onJumpToUsageLedger();
                  }}
                  className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline cursor-pointer"
                >
                  Mở toàn bộ tại Lịch sử kho →
                </button>
                <button
                  type="button"
                  onClick={() => setTraceRow(null)}
                  className="px-4 py-2 rounded-xl bg-muted hover:bg-muted/80 text-xs font-bold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {!readOnly && (
        <RejectReasonDialog
          open={Boolean(rejectTarget)}
          onCancel={() => setRejectTarget(null)}
          title="Từ chối đề xuất kho thuốc"
          description="Nhập lý do từ chối để Bác sĩ nắm thông tin và điều chỉnh lại."
          onConfirm={handleConfirmReject}
        />
      )}
    </TabsContent>
  );
}
