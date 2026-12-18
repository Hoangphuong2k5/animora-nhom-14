"use client";

import React from "react";
import {
  AlertTriangle,
  Dog,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageSquareText,
  Phone,
  ShieldCheck,
  Unlock,
  Users,
} from "lucide-react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  TablePagination,
  usePagination,
} from "@/components/ui/table-pagination";
import type {
  CustomerWorkspaceMode,
  UnifiedCustomerProfile,
} from "@/policies/customerPolicy";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";

interface CustomersTableProps {
  mode: CustomerWorkspaceMode;
  customers: UnifiedCustomerProfile[];
  onSelectCustomer: (customer: UnifiedCustomerProfile) => void;
  onRequestToggleLock: (customer: UnifiedCustomerProfile) => void;
}

/** Unified customer directory table with max-5 pagination, RBAC lock visibility, violation badges & hidden pet badges. */
export function CustomersTable({
  mode,
  customers,
  onSelectCustomer,
  onRequestToggleLock,
}: CustomersTableProps) {
  const { currentPage, setCurrentPage, totalPages, paginatedItems } =
    usePagination(customers, 5);

  return (
    <div className="p-4 sm:p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
      {customers.length === 0 ? (
        <div className="py-16 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-muted flex items-center justify-center mx-auto text-zinc-400">
            <Users className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-zinc-600 dark:text-muted-foreground">
            Không tìm thấy hồ sơ khách hàng nào khớp bộ lọc
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-zinc-200/70 dark:border-border/80">
            <Table className="w-full text-left text-xs">
              <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200/80 dark:border-border">
                <TableRow className="hover:bg-transparent border-zinc-200/80 dark:border-border">
                  <TableHead className="py-2.5 px-2.5 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-bold text-[10px] whitespace-nowrap">
                    Khách hàng
                  </TableHead>
                  <TableHead className="py-2.5 px-2.5 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-bold text-[10px] whitespace-nowrap">
                    Liên hệ
                  </TableHead>
                  <TableHead className="py-2.5 px-2 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-bold text-[10px] whitespace-nowrap">
                    Thú cưng
                  </TableHead>
                  <TableHead className="py-2.5 px-2.5 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-bold text-[10px] whitespace-nowrap">
                    Chi tiêu
                  </TableHead>
                  <TableHead className="py-2.5 px-2 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-bold text-[10px] whitespace-nowrap">
                    Trả sau (90N)
                  </TableHead>
                  <TableHead className="py-2.5 px-2 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-bold text-[10px] whitespace-nowrap">
                    Tài khoản
                  </TableHead>
                  <TableHead className="py-2.5 px-2.5 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-bold text-[10px] whitespace-nowrap">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
                {paginatedItems.map((c, idx) => (
                  <TableRow
                    key={c.id || c.phone || c.email || `cus-${idx}`}
                    className="hover:bg-[#FBF6F7]/60 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors group"
                  >
                    {/* Khách hàng */}
                    <TableCell className="py-3 px-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {c.avatar ? (
                          <img
                            src={c.avatar}
                            alt={c.fullName}
                            className="w-8 h-8 rounded-full object-cover border border-zinc-200 dark:border-border shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border border-[#FF7F6B]/30 font-extrabold text-xs flex items-center justify-center shrink-0">
                            {(c.fullName || "K").trim().charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-zinc-900 dark:text-foreground flex items-center gap-1">
                            <span className="truncate max-w-[145px]" title={c.fullName}>
                              {c.fullName}
                            </span>
                            {c.internalNotes.length > 0 && (
                              <span
                                title={`Có ${c.internalNotes.length} ghi chú chăm sóc nội bộ`}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 shrink-0"
                              >
                                <MessageSquareText className="w-2.5 h-2.5" />
                                {c.internalNotes.length}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                c.accountType === "web"
                                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                                  : "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25"
                              }`}
                            >
                              {c.accountType === "web" ? "TK Web" : "Vãng lai"}
                            </span>
                            {c.isWalkInUpgraded && (
                              <span className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300">
                                Nâng cấp
                              </span>
                            )}
                            <span className="text-[10px] text-zinc-400 font-mono tabular-nums">
                              {formatDateDdMmYyyy(c.registeredDate)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    {/* Liên hệ */}
                    <TableCell className="py-3 px-2.5">
                      <div className="space-y-0.5 max-w-[175px]">
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <Phone className="w-3 h-3 text-[#FF7F6B] shrink-0" />
                          {c.displayPhone ? (
                            <span className="font-semibold text-zinc-800 dark:text-foreground/90 font-mono tabular-nums text-[11px]">
                              {c.displayPhone}
                            </span>
                          ) : (
                            <span className="text-[11px] text-zinc-400 italic">
                              Chưa có SĐT
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[11px] text-zinc-500 dark:text-muted-foreground flex items-center gap-1.5"
                          title={c.email || undefined}
                        >
                          <Mail className="w-3 h-3 text-zinc-400 shrink-0" />
                          <span className="truncate">
                            {c.email ||
                              (c.accountType === "web"
                                ? "Chưa có email"
                                : "Chưa gắn email")}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    {/* Thú cưng */}
                    <TableCell className="py-3 px-2 text-center whitespace-nowrap">
                      <div className="flex flex-col items-center gap-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-muted font-bold text-zinc-900 dark:text-foreground text-[11px] tabular-nums">
                          <Dog className="w-3 h-3 text-[#FF7F6B] shrink-0" />
                          {c.petCount} bé
                        </span>
                        {c.hiddenPetCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            <EyeOff className="w-2.5 h-2.5 shrink-0" />
                            +{c.hiddenPetCount} ẩn
                          </span>
                        )}
                      </div>
                    </TableCell>

                    {/* Lượt khám & Chi tiêu */}
                    <TableCell className="py-3 px-2.5 text-right whitespace-nowrap">
                      <div className="font-extrabold text-xs text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums">
                        {c.totalSpent.toLocaleString("vi-VN")}₫
                      </div>
                      <div className="text-[10px] text-zinc-500 dark:text-muted-foreground mt-0.5 tabular-nums">
                        {c.bookingsCount} lịch · {c.orderHistory.length} đơn
                      </div>
                    </TableCell>

                    {/* Vi phạm 90 ngày / Quyền Trả sau */}
                    <TableCell className="py-3 px-2 text-center whitespace-nowrap">
                      {c.accountType === "walk_in" ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-500 dark:text-muted-foreground border border-zinc-200 dark:border-border">
                          Không áp dụng
                        </span>
                      ) : c.violationLevel === "locked_postpaid" ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Khóa ({c.violation.violationCount}/2)
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            Mở: {c.violation.prepaidCompletedSinceLock}/2 ca
                          </span>
                        </div>
                      ) : c.violationLevel === "warning" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Cảnh báo ({c.violation.violationCount}/2)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                          <ShieldCheck className="w-3 h-3 shrink-0" />
                          Bình thường (0/2)
                        </span>
                      )}
                    </TableCell>

                    {/* Trạng thái tài khoản */}
                    <TableCell className="py-3 px-2 text-center whitespace-nowrap">
                      {c.accountType === "walk_in" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground border border-zinc-200 dark:border-border">
                          <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                          Chưa tạo TK
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.status === "active"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                              : "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              c.status === "active"
                                ? "bg-emerald-500"
                                : "bg-rose-500"
                            }`}
                          />
                          {c.status === "active" ? "Hoạt động" : "Đã khóa"}
                        </span>
                      )}
                    </TableCell>

                    {/* Thao tác */}
                    <TableCell className="py-3 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectCustomer(c)}
                          className="h-7.5 px-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 font-bold text-[11px] text-zinc-700 dark:text-foreground inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
                        >
                          <Eye className="w-3 h-3 opacity-75 shrink-0" />
                          <span>Hồ sơ</span>
                        </button>

                        {mode === "admin" && c.accountType === "web" && (
                          <button
                            type="button"
                            onClick={() => onRequestToggleLock(c)}
                            className={`h-7.5 w-7.5 rounded-xl border inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              c.status === "active"
                                ? "border-rose-200 hover:bg-rose-50 dark:border-rose-900/60 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400"
                                : "border-emerald-200 hover:bg-emerald-50 dark:border-emerald-900/60 dark:hover:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                            }`}
                            title={
                              c.status === "active"
                                ? "Khóa tài khoản Web (AD)"
                                : "Mở khóa tài khoản Web (AD)"
                            }
                          >
                            {c.status === "active" ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            tone="manager"
          />
        </>
      )}
    </div>
  );
}
