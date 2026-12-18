"use client";

import React from "react";
import { Edit3, Loader2, Plus } from "lucide-react";
import type {
  CreateSupplierCatalogProductPayload,
  SupplierProductRow,
  SupplierProfileRow,
  SupplierSupplyStatus,
} from "@/services/animora/supplierApi";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  CATEGORY_OPTIONS,
  SPECIES_OPTIONS,
} from "./supplierCatalogConstants";

interface CreateOfferingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: SupplierProfileRow | null;
  creating: boolean;
  newName: string;
  setNewName: (val: string) => void;
  newCategory: CreateSupplierCatalogProductPayload["categoryKey"];
  setNewCategory: (
    val: CreateSupplierCatalogProductPayload["categoryKey"]
  ) => void;
  newUnitName: string;
  setNewUnitName: (val: string) => void;
  newBrand: string;
  setNewBrand: (val: string) => void;
  newSpecies: string[];
  toggleNewSpecies: (code: string) => void;
  newUnitCost: number;
  setNewUnitCost: (val: number) => void;
  newAvailableStock: number;
  setNewAvailableStock: (val: number) => void;
  newLeadTimeDays: number;
  setNewLeadTimeDays: (val: number) => void;
  newSupplyStatus: "AVAILABLE" | "LOW_STOCK";
  setNewSupplyStatus: (val: "AVAILABLE" | "LOW_STOCK") => void;
  newNote: string;
  setNewNote: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** Modal thêm sản phẩm cung ứng mới của Nhà cung cấp. */
export const CreateOfferingDialog = ({
  open,
  onOpenChange,
  profile,
  creating,
  newName,
  setNewName,
  newCategory,
  setNewCategory,
  newUnitName,
  setNewUnitName,
  newBrand,
  setNewBrand,
  newSpecies,
  toggleNewSpecies,
  newUnitCost,
  setNewUnitCost,
  newAvailableStock,
  setNewAvailableStock,
  newLeadTimeDays,
  setNewLeadTimeDays,
  newSupplyStatus,
  setNewSupplyStatus,
  newNote,
  setNewNote,
  onSubmit,
}: CreateOfferingDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={(next) => {
      if (!creating) onOpenChange(next);
    }}
  >
    <DialogContent
      showCloseButton={!creating}
      className="sm:max-w-lg max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-background text-zinc-900 dark:text-foreground p-6 gap-4 shadow-2xl"
    >
      <DialogHeader className="pb-2 border-b border-zinc-100 dark:border-border">
        <DialogTitle className="font-heading font-extrabold text-base flex items-center gap-2">
          <Plus className="w-4 h-4 text-teal-600" />
          Thêm Sản Phẩm Cung Ứng Mới
        </DialogTitle>
        <DialogDescription className="text-xs text-zinc-500">
          Khai báo mặt hàng mới của{" "}
          <strong>{profile?.supplier_name || "Nhà cung cấp"}</strong>. Sau khi
          tạo, mặt hàng ở trạng thái <strong>Chờ Quản lý tiếp nhận</strong>;
          Quản lý Animora sẽ tiếp nhận vào danh mục phòng khám và tạo đơn PO
          nhập kho để mở bán trên Shop.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} className="space-y-3.5 text-xs">
        <div className="space-y-1">
          <label className="font-bold text-zinc-700 dark:text-foreground/80">
            Tên sản phẩm / Thuốc <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="VD: Hạt Royal Canin Hairball Care cho mèo (2kg)..."
            className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card font-semibold text-xs"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Danh mục *
            </label>
            <Select
              value={newCategory}
              onValueChange={(val) => {
                if (val) {
                  setNewCategory(
                    val as CreateSupplierCatalogProductPayload["categoryKey"]
                  );
                }
              }}
            >
              <SelectTrigger className="w-full h-10! px-3 rounded-xl border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs font-bold">
                <SelectValue>
                  {CATEGORY_OPTIONS.find((c) => c.key === newCategory)?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {CATEGORY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.key} value={opt.key}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Quy cách / Đơn vị *
            </label>
            <input
              type="text"
              required
              value={newUnitName}
              onChange={(e) => setNewUnitName(e.target.value)}
              placeholder="VD: Túi 2kg, Hộp 10 ống, Lọ 50ml..."
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Đơn giá nhập sỉ (VNĐ) *
            </label>
            <input
              type="number"
              min={1000}
              max={100000000}
              step={1000}
              required
              value={newUnitCost}
              onChange={(e) =>
                setNewUnitCost(Math.max(0, Number(e.target.value) || 0))
              }
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card font-extrabold text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Số lượng sẵn có *
            </label>
            <input
              type="number"
              min={0}
              max={100000}
              step={1}
              required
              value={newAvailableStock}
              onChange={(e) =>
                setNewAvailableStock(
                  Math.max(0, Math.trunc(Number(e.target.value) || 0))
                )
              }
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card font-extrabold text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Thời gian giao (ngày) *
            </label>
            <input
              type="number"
              min={1}
              max={30}
              step={1}
              required
              value={newLeadTimeDays}
              onChange={(e) =>
                setNewLeadTimeDays(
                  Math.min(
                    30,
                    Math.max(1, Math.trunc(Number(e.target.value) || 1))
                  )
                )
              }
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card font-extrabold text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Thương hiệu / Nhà sản xuất
            </label>
            <input
              type="text"
              value={newBrand}
              onChange={(e) => setNewBrand(e.target.value)}
              placeholder="VD: Royal Canin, Vemedim..."
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Trạng thái sẵn sàng *
            </label>
            <Select
              value={newSupplyStatus}
              onValueChange={(val) => {
                if (val === "AVAILABLE" || val === "LOW_STOCK") {
                  setNewSupplyStatus(val);
                }
              }}
            >
              <SelectTrigger className="w-full h-10! px-3 rounded-xl border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs font-bold">
                <SelectValue>
                  {newSupplyStatus === "LOW_STOCK"
                    ? "Số lượng ít (LOW_STOCK)"
                    : "Sẵn hàng (AVAILABLE)"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="AVAILABLE">Sẵn hàng (AVAILABLE)</SelectItem>
                <SelectItem value="LOW_STOCK">
                  Số lượng ít (LOW_STOCK)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="font-bold text-zinc-700 dark:text-foreground/80">
            Phù hợp cho loài (4 loài chuẩn Animora)
          </label>
          <div className="grid grid-cols-4 gap-2">
            {SPECIES_OPTIONS.map((sp) => {
              const checked = newSpecies.includes(sp.code);
              return (
                <button
                  key={sp.code}
                  type="button"
                  onClick={() => toggleNewSpecies(sp.code)}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                    checked
                      ? "bg-teal-600/15 border-teal-600 text-teal-700 dark:text-teal-300"
                      : "bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-zinc-500"
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <label className="font-bold text-zinc-700 dark:text-foreground/80">
            Ghi chú chào hàng gửi Animora
          </label>
          <Textarea
            rows={2}
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder="VD: Dòng sản phẩm mới 2026, date xa, chiết khấu đơn từ 20 sản phẩm..."
            className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs"
          />
        </div>

        <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-800 dark:text-sky-200">
          Sản phẩm mới sẽ ở trạng thái <strong>Chưa nhập kho Animora</strong>{" "}
          cho tới khi Quản lý Animora chốt giá bán lẻ &amp; đưa vào kho hoặc
          phát đơn đặt hàng (PO).
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={creating}
            onClick={() => onOpenChange(false)}
            className="px-4 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={creating}
            className="px-5 py-2 rounded-xl font-bold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Đăng sản phẩm cung ứng</span>
          </button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
);

interface EditOfferingDialogProps {
  editingRow: SupplierProductRow | null;
  onClose: () => void;
  saving: boolean;
  editAvailableStock: number;
  setEditAvailableStock: (val: number) => void;
  editUnitCost: number;
  setEditUnitCost: (val: number) => void;
  editLeadTimeDays: number;
  setEditLeadTimeDays: (val: number) => void;
  editSupplyStatus: SupplierSupplyStatus;
  setEditSupplyStatus: (val: SupplierSupplyStatus) => void;
  editNote: string;
  setEditNote: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** Modal cập nhật tồn sẵn có, đơn giá nhập sỉ và LeadTime cho SKU NCC. */
export const EditOfferingDialog = ({
  editingRow,
  onClose,
  saving,
  editAvailableStock,
  setEditAvailableStock,
  editUnitCost,
  setEditUnitCost,
  editLeadTimeDays,
  setEditLeadTimeDays,
  editSupplyStatus,
  setEditSupplyStatus,
  editNote,
  setEditNote,
  onSubmit,
}: EditOfferingDialogProps) => (
  <Dialog
    open={Boolean(editingRow)}
    onOpenChange={(open) => {
      if (!open && !saving) onClose();
    }}
  >
    <DialogContent
      showCloseButton={!saving}
      className="sm:max-w-lg rounded-2xl border border-zinc-200 dark:border-border bg-white dark:bg-background text-zinc-900 dark:text-foreground p-6 gap-4 shadow-2xl"
    >
      <DialogHeader className="pb-2 border-b border-zinc-100 dark:border-border">
        <DialogTitle className="font-heading font-extrabold text-base flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-teal-600" />
          Cập Nhật Năng Lực Cung Ứng NCC
        </DialogTitle>
        <DialogDescription className="text-xs text-zinc-500">
          {editingRow?.product_name} ({editingRow?.product_code}) — Thông số
          cập nhật sẽ đồng bộ trực tiếp sang công thức Gợi ý nhập hàng &amp; kiểm
          tra ràng buộc PO (EC-SHP-05).
        </DialogDescription>
      </DialogHeader>

      {editingRow && (
        <form onSubmit={onSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-bold text-zinc-700 dark:text-foreground/80">
                Số lượng sẵn có ({editingRow.unit_name || "đv"}) *
              </label>
              <input
                type="number"
                min={0}
                max={100000}
                step={1}
                required
                value={editAvailableStock}
                onChange={(e) =>
                  setEditAvailableStock(
                    Math.max(0, Math.trunc(Number(e.target.value) || 0))
                  )
                }
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card font-extrabold text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-zinc-700 dark:text-foreground/80">
                Thời gian giao dự kiến (ngày) *
              </label>
              <input
                type="number"
                min={1}
                max={30}
                step={1}
                required
                value={editLeadTimeDays}
                onChange={(e) =>
                  setEditLeadTimeDays(
                    Math.min(
                      30,
                      Math.max(1, Math.trunc(Number(e.target.value) || 1))
                    )
                  )
                }
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card font-extrabold text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-bold text-zinc-700 dark:text-foreground/80">
                Đơn giá nhập sỉ (VNĐ) *
              </label>
              <input
                type="number"
                min={1000}
                max={100000000}
                step={500}
                required
                value={editUnitCost}
                onChange={(e) =>
                  setEditUnitCost(
                    Math.max(0, Math.round(Number(e.target.value) || 0))
                  )
                }
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card font-extrabold text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-zinc-700 dark:text-foreground/80">
                Trạng thái cung ứng *
              </label>
              <Select
                value={editSupplyStatus}
                onValueChange={(val) => {
                  if (val) setEditSupplyStatus(val as SupplierSupplyStatus);
                }}
              >
                <SelectTrigger className="w-full h-10! px-3 rounded-xl border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs font-bold">
                  <SelectValue>
                    {editSupplyStatus === "DISCONTINUED"
                      ? "Tạm ngưng cung ứng (DISCONTINUED)"
                      : editSupplyStatus === "LOW_STOCK"
                        ? "Sắp hết tại NCC (LOW_STOCK)"
                        : "Sẵn hàng (AVAILABLE)"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="AVAILABLE">
                    Sẵn hàng (AVAILABLE)
                  </SelectItem>
                  <SelectItem value="LOW_STOCK">
                    Sắp hết tại NCC (LOW_STOCK)
                  </SelectItem>
                  <SelectItem value="DISCONTINUED">
                    Tạm ngưng cung ứng (DISCONTINUED)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {(editSupplyStatus === "DISCONTINUED" ||
            editAvailableStock === 0) && (
            <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-[11px] text-amber-800 dark:text-amber-200">
              <strong>Lưu ý ràng buộc EC-SHP-05:</strong> Khi tồn sẵn có bằng
              0 hoặc trạng thái là <strong>Tạm ngưng cung ứng</strong>, hệ thống
              sẽ tự động cảnh báo &amp; chặn Quản lý Animora tạo đơn nhập mới
              cho mặt hàng này cho tới khi bạn mở bán trở lại.
            </div>
          )}

          <div className="space-y-1">
            <label className="font-bold text-zinc-700 dark:text-foreground/80">
              Ghi chú báo kho gửi Animora
            </label>
            <Textarea
              rows={2}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder="VD: Lô mới về ngày 02/12, chiết khấu giữ nguyên giá nhập..."
              className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-card text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl font-bold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Lưu &amp; Đồng bộ SQL</span>
            </button>
          </div>
        </form>
      )}
    </DialogContent>
  </Dialog>
);
