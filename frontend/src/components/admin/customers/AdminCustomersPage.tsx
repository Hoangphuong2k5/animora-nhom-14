"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { useAdminCustomers } from "@/hooks/admin/useAdminCustomers";
import type { CustomerWorkspaceMode } from "@/policies/customerPolicy";
import { CustomerKpiStrip } from "./CustomerKpiStrip";
import { CustomersFilterBar } from "./CustomersFilterBar";
import { CustomersTable } from "./CustomersTable";
import { CustomerDetailSheet } from "./CustomerDetailSheet";
import { CustomerAuditLogDrawer } from "./CustomerAuditLogDrawer";
import { CustomerActionReasonDialog } from "./CustomerActionReasonDialog";

export interface AdminCustomersPageProps {
  mode?: CustomerWorkspaceMode;
}

function AdminCustomersContent({
  mode = "manager",
}: AdminCustomersPageProps) {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || searchParams.get("phone");
  const cus = useAdminCustomers(mode, initialQuery);

  const handleKpiTotalClick = () => {
    cus.resetFilters();
  };

  const handleKpiPostpaidLockedClick = () => {
    cus.setViolationFilter(
      cus.violationFilter === "locked_postpaid" ? "all" : "locked_postpaid"
    );
  };

  const handleKpiHiddenPetsClick = () => {
    cus.setStatusFilter(
      cus.statusFilter === "has_hidden_pets" ? "all" : "has_hidden_pets"
    );
  };

  const handleKpiLockedAccountsClick = () => {
    cus.setStatusFilter(cus.statusFilter === "locked" ? "all" : "locked");
  };

  return (
    <div className="space-y-5 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <Users className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Quản Lý Khách Hàng</span>
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {mode === "manager"
              ? "Hồ sơ hợp nhất khách Web & vãng lai, giám sát vi phạm 90 ngày, khôi phục thú cưng đã ẩn & đồng bộ ghi chú chăm sóc tới quầy Lễ tân."
              : "Kiểm soát toàn diện tài khoản Web khách hàng (Khóa / Mở khóa có Audit Log), giám sát vi phạm 90 ngày & tra cứu dữ liệu vận hành chỉ xem."}
          </p>
        </div>

        <span
          className={`self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-[11px] font-bold border ${
            mode === "admin"
              ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
              : "bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] border-[#6B1F2E]/20 dark:border-[#FF7F6B]/30"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>
            {mode === "admin"
              ? "Admin · Độc quyền Khóa/Mở TK Web"
              : "Quản lý · Vận hành & Khôi phục thú cưng"}
          </span>
        </span>
      </div>

      {/* 4 Interactive KPI Cards */}
      <CustomerKpiStrip
        mode={mode}
        kpis={cus.kpis}
        activeViolationFilter={cus.violationFilter}
        activeStatusFilter={cus.statusFilter}
        activeAccountTypeFilter={cus.accountTypeFilter}
        onClickTotal={handleKpiTotalClick}
        onClickPostpaidLocked={handleKpiPostpaidLockedClick}
        onClickHiddenPets={handleKpiHiddenPetsClick}
        onClickLockedAccounts={handleKpiLockedAccountsClick}
      />

      {/* Multi-dimensional Filter Bar + Audit Log Drawer Trigger */}
      <CustomersFilterBar
        totalMatched={cus.filteredCustomers.length}
        totalCustomers={cus.customers.length}
        auditLogCount={cus.auditLogs.length}
        searchQuery={cus.searchQuery}
        onChangeSearch={cus.setSearchQuery}
        accountTypeFilter={cus.accountTypeFilter}
        onChangeAccountType={cus.setAccountTypeFilter}
        violationFilter={cus.violationFilter}
        onChangeViolation={cus.setViolationFilter}
        statusFilter={cus.statusFilter}
        onChangeStatus={cus.setStatusFilter}
        hasActiveFilters={cus.hasActiveFilters}
        onResetFilters={cus.resetFilters}
        onOpenAuditDrawer={() => cus.setIsAuditDrawerOpen(true)}
      />

      {/* Error Banner with Retry */}
      {cus.error && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-200">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{cus.error}</span>
          </div>
          <button
            type="button"
            onClick={() => void cus.reload()}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-bold hover:bg-rose-500/25 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* Paginated Customer Table (Max 5 rows/page) */}
      {cus.loading && cus.customers.length === 0 ? (
        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-zinc-200 dark:border-white/10 bg-white/70 dark:bg-zinc-900/40 py-14 text-sm text-zinc-500 dark:text-zinc-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#FF7F6B]" />
          <span>Đang tải danh bạ khách hàng từ máy chủ...</span>
        </div>
      ) : (
        <CustomersTable
          mode={mode}
          customers={cus.filteredCustomers}
          onSelectCustomer={cus.setSelectedCustomer}
          onRequestToggleLock={cus.requestToggleWebAccountLock}
        />
      )}

      {/* 4-Tab 360° Detail Drawer */}
      <CustomerDetailSheet
        mode={mode}
        customer={cus.selectedCustomer}
        onClose={() => cus.setSelectedCustomer(null)}
        onRequestToggleLock={cus.requestToggleWebAccountLock}
        onRequestRestorePet={cus.requestRestoreHiddenPet}
        onAddInternalNote={cus.handleAddInternalNote}
      />

      {/* Contextual Customer Audit Log Drawer */}
      <CustomerAuditLogDrawer
        open={cus.isAuditDrawerOpen}
        logs={cus.auditLogs}
        onClose={() => cus.setIsAuditDrawerOpen(false)}
      />

      {/* Modal 1: Admin Lock / Unlock Web Account (Mandatory Reason + Audit Log) */}
      <CustomerActionReasonDialog
        open={Boolean(cus.lockModalCustomer)}
        variant={
          cus.lockModalCustomer?.status === "active"
            ? "lock_account"
            : "unlock_account"
        }
        title={
          cus.lockModalCustomer?.status === "active"
            ? "Xác nhận Khóa tài khoản Web"
            : "Xác nhận Mở khóa tài khoản Web"
        }
        description={
          cus.lockModalCustomer?.status === "active"
            ? "Tài khoản sẽ bị chặn đăng nhập vào hệ thống Web/Đặt lịch Online. Toàn bộ lịch sử khám & hồ sơ thú cưng vẫn được bảo toàn."
            : "Tài khoản Web sẽ được khôi phục quyền đăng nhập bình thường (không tự xóa đếm vi phạm Trả sau 90 ngày nếu có)."
        }
        subjectSummary={
          cus.lockModalCustomer
            ? `${cus.lockModalCustomer.fullName} · ${cus.lockModalCustomer.displayPhone} (${cus.lockModalCustomer.email || "TK Web"})`
            : ""
        }
        confirmLabel={
          cus.lockModalCustomer?.status === "active"
            ? "Xác nhận khóa tài khoản"
            : "Xác nhận mở khóa"
        }
        presetReasons={
          cus.lockModalCustomer?.status === "active"
            ? [
                "Tài khoản đặt lịch ảo liên tiếp gây ảnh hưởng lịch bác sĩ",
                "Phát hiện hành vi gian lận / lạm dụng mã khuyến mãi",
                "Khóa tạm theo yêu cầu xác minh chủ tài khoản",
              ]
            : [
                "Đã xác minh chủ tài khoản và giải quyết khiếu nại",
                "Hết thời hạn tạm khóa theo quy định phòng khám",
              ]
        }
        onClose={() => cus.setLockModalCustomer(null)}
        onConfirm={cus.confirmToggleWebAccountLock}
      />

      {/* Modal 2: Manager Restore Hidden Pet (Mandatory Reason + Audit Log + Dual-store Sync) */}
      <CustomerActionReasonDialog
        open={Boolean(cus.restorePetModalTarget)}
        variant="restore_pet"
        title="Khôi phục hồ sơ thú cưng đã ẩn"
        description="Thú cưng sẽ hiển thị trở lại trong danh sách thú cưng hoạt động và bộ chọn đặt lịch của khách hàng/Lễ tân, giữ nguyên 100% lịch sử y tế."
        subjectSummary={
          cus.restorePetModalTarget
            ? `Bé ${cus.restorePetModalTarget.pet.name} (${cus.restorePetModalTarget.pet.species} · ${cus.restorePetModalTarget.pet.breed}) — Chủ nuôi: ${cus.restorePetModalTarget.customer.fullName}`
            : ""
        }
        confirmLabel="Khôi phục thú cưng"
        presetReasons={[
          "Khách bấm nhầm ẩn hồ sơ thú cưng, yêu cầu mở lại",
          "Thú cưng quay lại phòng khám tiếp tục liệu trình chăm sóc",
          "Khôi phục theo xác minh trực tiếp tại quầy Lễ tân",
        ]}
        onClose={() => cus.setRestorePetModalTarget(null)}
        onConfirm={cus.confirmRestoreHiddenPet}
      />
    </div>
  );
}

/** Unified Customer Directory & 360° Operations Workspace (Manager operational vs. Admin Web-account governance). */
export function AdminCustomersPage(props: AdminCustomersPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-zinc-400">
          Đang tải danh bạ khách hàng...
        </div>
      }
    >
      <AdminCustomersContent {...props} />
    </Suspense>
  );
}
