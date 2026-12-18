"use client";

import React, { useState } from "react";
import { AlertCircle, Package, Plus, RefreshCw, Sparkles } from "lucide-react";
import { useSupplierCatalog } from "@/hooks/supplier/useSupplierCatalog";
import type { SupplierProductRow } from "@/services/animora/supplierApi";
import { SupplierCatalogTable } from "./SupplierCatalogTable";
import { SupplierProductDetailDrawer } from "./SupplierProductDetailDrawer";
import {
  CreateOfferingDialog,
  EditOfferingDialog,
} from "./SupplierOfferingDialogs";

/** Workspace chính quản lý Danh mục Hàng hóa & Năng lực cung ứng của Nhà cung cấp. */
export const SupplierCatalogWorkspace = () => {
  const catalog = useSupplierCatalog();
  const [detailRow, setDetailRow] = useState<SupplierProductRow | null>(null);

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <Package className="w-6 h-6 text-teal-600 dark:text-teal-400" />
            Danh Mục Hàng Hóa &amp; Năng Lực Cung Ứng
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Khai báo sản phẩm mới, cập nhật tồn sẵn có, đơn giá nhập sỉ &amp;
            LeadTime của{" "}
            <strong className="text-zinc-800 dark:text-foreground">
              {catalog.profile?.supplier_name || "Nhà cung cấp"}
            </strong>{" "}
            — đồng bộ trực tiếp sang kho &amp; đơn đặt hàng PO của Animora.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void catalog.loadCatalog()}
            disabled={catalog.loading}
            className="px-3.5 py-2.5 rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <RefreshCw
              className={`w-4 h-4 ${catalog.loading ? "animate-spin" : ""}`}
            />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={catalog.openAddDialog}
            className="px-4 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm sản phẩm cung ứng</span>
          </button>
        </div>
      </div>

      {catalog.error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{catalog.error}</span>
          </div>
          <button
            type="button"
            onClick={() => void catalog.loadCatalog()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      <div className="p-3.5 sm:p-4 rounded-2xl border border-sky-500/25 bg-sky-500/5 text-xs text-sky-900 dark:text-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Quy trình đồng bộ kho Animora:</strong> Sản phẩm NCC mới
            khai báo sẽ ở trạng thái{" "}
            <span className="font-bold text-sky-700 dark:text-sky-300">
              Chờ Quản lý tiếp nhận
            </span>{" "}
            (chưa hiện ở danh mục bán). Sau khi Quản lý tiếp nhận vào danh mục
            phòng khám và nhập hàng qua <strong>đơn PO</strong>, tồn kho sẽ cập
            nhật để mở bán trên Shop.
          </p>
        </div>
        {catalog.statusCounts.newOfferings > 0 && (
          <button
            type="button"
            onClick={() => {
              catalog.setSupplyFilter("NEW_OFFERING");
              catalog.setCurrentPage(1);
            }}
            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-[11px] shrink-0 self-start sm:self-auto cursor-pointer"
          >
            Xem {catalog.statusCounts.newOfferings} SP chờ tiếp nhận
          </button>
        )}
      </div>

      <SupplierCatalogTable
        loading={catalog.loading}
        searchQuery={catalog.searchQuery}
        onSearchChange={catalog.setSearchQuery}
        supplyFilter={catalog.supplyFilter}
        onSupplyFilterChange={catalog.setSupplyFilter}
        statusCounts={catalog.statusCounts}
        paginatedRows={catalog.paginatedRows}
        safePage={catalog.safePage}
        totalPages={catalog.totalPages}
        onPageChange={catalog.setCurrentPage}
        onSelectRow={setDetailRow}
        onOpenEditDialog={catalog.openEditDialog}
      />

      <SupplierProductDetailDrawer
        product={detailRow}
        supplierName={catalog.profile?.supplier_name}
        onClose={() => setDetailRow(null)}
        onOpenEdit={catalog.openEditDialog}
      />

      <CreateOfferingDialog
        open={catalog.addModalOpen}
        onOpenChange={catalog.setAddModalOpen}
        profile={catalog.profile}
        creating={catalog.creating}
        newName={catalog.newName}
        setNewName={catalog.setNewName}
        newCategory={catalog.newCategory}
        setNewCategory={catalog.setNewCategory}
        newUnitName={catalog.newUnitName}
        setNewUnitName={catalog.setNewUnitName}
        newBrand={catalog.newBrand}
        setNewBrand={catalog.setNewBrand}
        newSpecies={catalog.newSpecies}
        toggleNewSpecies={catalog.toggleNewSpecies}
        newUnitCost={catalog.newUnitCost}
        setNewUnitCost={catalog.setNewUnitCost}
        newAvailableStock={catalog.newAvailableStock}
        setNewAvailableStock={catalog.setNewAvailableStock}
        newLeadTimeDays={catalog.newLeadTimeDays}
        setNewLeadTimeDays={catalog.setNewLeadTimeDays}
        newSupplyStatus={catalog.newSupplyStatus}
        setNewSupplyStatus={catalog.setNewSupplyStatus}
        newNote={catalog.newNote}
        setNewNote={catalog.setNewNote}
        onSubmit={(e) => void catalog.handleCreateOffering(e)}
      />

      <EditOfferingDialog
        editingRow={catalog.editingRow}
        onClose={() => catalog.setEditingRow(null)}
        saving={catalog.saving}
        editAvailableStock={catalog.editAvailableStock}
        setEditAvailableStock={catalog.setEditAvailableStock}
        editUnitCost={catalog.editUnitCost}
        setEditUnitCost={catalog.setEditUnitCost}
        editLeadTimeDays={catalog.editLeadTimeDays}
        setEditLeadTimeDays={catalog.setEditLeadTimeDays}
        editSupplyStatus={catalog.editSupplyStatus}
        setEditSupplyStatus={catalog.setEditSupplyStatus}
        editNote={catalog.editNote}
        setEditNote={catalog.setEditNote}
        onSubmit={(e) => void catalog.handleSaveCatalogItem(e)}
      />
    </div>
  );
};
