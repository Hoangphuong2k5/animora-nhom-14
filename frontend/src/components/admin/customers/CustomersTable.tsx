"use client";

import React from "react";
import {
  AlertTriangle,
  Dog,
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
} from "@/utils/customerPolicy";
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
    <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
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
          <div className="overflow-x-auto">
            <Table className="w-full text-left text-xs">
              <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
                <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                  <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Khách hàng
                  </TableHead>
                  <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Liên hệ
                  </TableHead>
                  <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Thú cưng
                  </TableHead>
                  <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Lượt khám &amp; Chi tiêu
                  </TableHead>
                  <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Vi phạm / Trả sau (90N)
                  </TableHead>
                  <TableHead className="py-3 px-3 text-center text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Tài khoản
                  </TableHead>
                  <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
                {paginatedItems.map((c) => (
                  <TableRow
                    key={c.phone}
                    className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors group"
                  >
                    {/* Khách hàng */}
                    <TableCell className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={c.avatar}
                          alt={c.fullName}
                          className="w-10 h-10 rounded-full object-cover border border-zinc-200 dark:border-border shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-zinc-900 dark:text-foreground flex items-center gap-1.5 flex-wrap">
                            <span>{c.fullName}</span>
                            {c.internalNotes.length > 0 && (
                              <span
                                title={`Có ${c.internalNotes.length} ghi chú chăm sóc nội bộ`}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20"
                              >
                                <MessageSquareText className="w-2.5 h-2.5" />
                                {c.internalNotes.length}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                c.accountType === "web"
                                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                                  : "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25"
                              }`}
                            >
                              {c.accountType === "web"
                                ? "Tài khoản Web"
                                : "Khách vãng lai"}
                            </span>
                            {c.isWalkInUpgraded && (
                              <span className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300">
                                Nâng cấp từ Quầy
                              </span>
                            )}
                            <span className="text-[10px] text-zinc-400 font-mono">
                              {formatDateDdMmYyyy(c.registeredDate)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    {/* Liên hệ */}
                    <TableCell className="py-3.5 px-3">
                      <div className="flex items-center gap-1.5 font-semibold text-zinc-800 dark:text-foreground/90 font-mono">
                        <Phone className="w-3.5 h-3.5 text-[#FF7F6B] shrink-0" />
                        <span>{c.displayPhone}</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 mt-0.5 max-w-[200px] truncate">
                        <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">
                          {c.email ||
                            (c.accountType === "web"
                              ? "Chưa cập nhật email"
                              : "Chưa gắn email (Vãng lai)")}
                        </span>
                      </div>
                    </TableCell>

                    {/* Thú cưng */}
                    <TableCell className="py-3.5 px-3 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-muted font-bold text-zinc-900 dark:text-foreground">
                          <Dog className="w-3.5 h-3.5 text-[#FF7F6B]" />
                          {c.petCount} bé
                        </span>
                        {c.hiddenPetCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            <EyeOff className="w-2.5 h-2.5" />+{c.hiddenPetCount}{" "}
                            đã ẩn
                          </span>
                        )}
                      </div>
                    </TableCell>

                    {/* Lượt khám & Chi tiêu */}
                    <TableCell className="py-3.5 px-3 text-right">
                      <div className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        {c.totalSpent.toLocaleString("vi-VN")}₫
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
                        {c.bookingsCount} lịch · {c.orderHistory.length} đơn Shop
                      </div>
                    </TableCell>

                    {/* Vi phạm 90 ngày / Quyền Trả sau */}
                    <TableCell className="py-3.5 px-3 text-center">
                      {c.accountType === "walk_in" ? (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-500 dark:text-muted-foreground border border-zinc-200 dark:border-border">
                          Không áp dụng (Vãng lai)
                        </span>
                      ) : c.violationLevel === "locked_postpaid" ? (
                        <div className="flex flex-col items-center gap-1">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                            <AlertTriangle className="w-3 h-3" />
                            Khóa Trả sau ({c.violation.violationCount}/2)
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            Mở lại: {c.violation.prepaidCompletedSinceLock}/2 ca
                            Trả trước
                          </span>
                        </div>
                      ) : c.violationLevel === "warning" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          <AlertTriangle className="w-3 h-3" />
                          Cảnh báo ({c.violation.violationCount}/2)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                          <ShieldCheck className="w-3 h-3" />
                          Bình thường (0/2)
                        </span>
                      )}
                    </TableCell>

                    {/* Trạng thái tài khoản */}
                    <TableCell className="py-3.5 px-3 text-center">
                      {c.accountType === "walk_in" ? (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground border border-zinc-200 dark:border-border">
                          Chưa tạo TK Web
                        </span>
                      ) : (
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.status === "active"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                              : "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                          }`}
                        >
                          {c.status === "active" ? "Hoạt động" : "TK bị khóa"}
                        </span>
                      )}
                    </TableCell>

                    {/* Thao tác */}
                    <TableCell className="py-3.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectCustomer(c)}
                          className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 font-bold text-zinc-700 dark:text-foreground transition-colors cursor-pointer"
                        >
                          Hồ sơ
                        </button>

                        {mode === "admin" && c.accountType === "web" && (
                          <button
                            type="button"
                            onClick={() => onRequestToggleLock(c)}
                            className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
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
