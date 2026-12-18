"use client";

import React from "react";
import {
  Building2,
  Clock,
  Edit3,
  Package,
  PawPrint,
  ShieldAlert,
  Sparkles,
  Tag,
  Warehouse,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatVnd } from "@/data/managerOpsData";
import type { SupplierProductRow } from "@/services/animora/supplierApi";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import {
  getEffectiveSupplyStatus,
  SPECIES_OPTIONS,
  SUPPLY_STATUS_META,
} from "./supplierCatalogConstants";

interface SupplierProductDetailDrawerProps {
  product: SupplierProductRow | null;
  supplierName?: string;
  onClose: () => void;
  onOpenEdit: (row: SupplierProductRow) => void;
}

const SPECIES_LABEL_MAP: Record<string, string> = Object.fromEntries(
  SPECIES_OPTIONS.map((s) => [s.code, s.label])
);

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  RETAIL: "Hàng bán lẻ (Shop)",
  MEDICINE: "Thuốc thú y kê đơn (Rx)",
  VACCINE: "Vắc-xin thú y (Rx)",
};

/** Drawer xem chi tiết sản phẩm / thuốc trong danh mục cung ứng của Nhà cung cấp. */
export const SupplierProductDetailDrawer = ({
  product,
  supplierName,
  onClose,
  onOpenEdit,
}: SupplierProductDetailDrawerProps) => {
  if (!product) {
    return (
      <Sheet open={false} onOpenChange={() => {}}>
        <SheetContent side="right" />
      </Sheet>
    );
  }

  const typeUpper = String(product.product_type || "RETAIL").toUpperCase();
  const isRx =
    Boolean(product.requires_prescription) ||
    typeUpper.includes("MED") ||
    typeUpper.includes("VAC") ||
    typeUpper.includes("RX");
  const inClinicCatalog = Boolean(product.in_clinic_catalog ?? 1);
  const supplyKey = getEffectiveSupplyStatus(product);
  const statusMeta = SUPPLY_STATUS_META[supplyKey];
  const availStock = Number(product.available_stock ?? 0);
  const unitCost = Number(
    product.supplier_unit_cost ?? product.cost_price ?? product.unit_price ?? 0
  );
  const unitLabel = product.unit_name || "đv";
  const minThreshold = Number(product.min_stock_threshold ?? (isRx ? 5 : 3));
  const speciesList = String(product.target_species_codes || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .map((code) => SPECIES_LABEL_MAP[code] || code);

  return (
    <Sheet
      open={Boolean(product)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={true}
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg p-0 gap-0 flex flex-col h-full bg-popover text-popover-foreground border-l border-border shadow-2xl"
      >
        <SheetHeader className="px-6 py-4 border-b border-border shrink-0 pr-12">
          <div className="flex items-start gap-3.5">
            <div className="w-16 h-16 rounded-2xl border border-border bg-white dark:bg-muted/60 shrink-0 overflow-hidden flex items-center justify-center p-1.5 shadow-xs">
              {product.thumbnail_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={product.thumbnail_url}
                  alt={product.product_name}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Package className="w-6 h-6 text-zinc-400" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono font-bold text-teal-600 dark:text-teal-400">
                  {product.product_code}
                </span>
                {!inClinicCatalog && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-500/30">
                    <Sparkles className="w-2.5 h-2.5" />
                    Chờ QL tiếp nhận
                  </span>
                )}
                {isRx && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                    <ShieldAlert className="w-2.5 h-2.5" />
                    Rx/Y tế
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusMeta.badgeCls}`}
                >
                  {statusMeta.icon}
                  <span>{statusMeta.label}</span>
                </span>
              </div>

              <SheetTitle className="font-heading font-extrabold text-base leading-snug text-foreground">
                {product.product_name}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                {product.brand || supplierName || "Animora Supplier"}
                {product.category_name ? ` · ${product.category_name}` : ""}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-6 space-y-5 text-xs">
            {/* Key Metrics Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl border border-border bg-muted/30 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  Đơn giá nhập sỉ
                </span>
                <div className="text-lg font-heading font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums">
                  {formatVnd(unitCost)}
                </div>
                <span className="block text-[11px] text-muted-foreground">
                  {inClinicCatalog
                    ? `Giá bán lẻ: ${formatVnd(Number(product.unit_price ?? 0))}`
                    : "Chờ Quản lý chốt giá bán"}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl border border-border bg-muted/30 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  Số lượng sẵn có tại NCC
                </span>
                <div className="text-lg font-heading font-extrabold text-teal-600 dark:text-teal-400 tabular-nums">
                  {availStock} {unitLabel}
                </div>
                <span className="block text-[11px] text-muted-foreground">
                  Trạng thái: {statusMeta.label}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl border border-border bg-muted/30 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-teal-600" />
                  Thời gian giao dự kiến
                </span>
                <div className="text-base font-heading font-extrabold text-foreground">
                  {Number(product.lead_time_days ?? 3)} ngày
                </div>
                <span className="block text-[11px] text-muted-foreground">
                  LeadTime tiêu chuẩn giao kho
                </span>
              </div>

              <div className="p-3.5 rounded-2xl border border-border bg-muted/30 space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Warehouse className="w-3.5 h-3.5 text-sky-600" />
                  Tồn kho Animora
                </span>
                <div className="text-base font-heading font-extrabold text-foreground tabular-nums">
                  {inClinicCatalog
                    ? `${product.stock_quantity} ${unitLabel}`
                    : "Chưa lên danh mục"}
                </div>
                <span className="block text-[11px] text-muted-foreground">
                  {inClinicCatalog
                    ? `Tồn sàn tối thiểu: ${minThreshold} ${unitLabel}`
                    : "Chờ Quản lý tiếp nhận"}
                </span>
              </div>
            </div>

            {/* Technical & Classification Details */}
            <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
              <div className="font-heading font-bold text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-teal-600" />
                Thông tin chi tiết mặt hàng
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                <div>
                  <dt className="text-[11px] text-muted-foreground">Mã sản phẩm</dt>
                  <dd className="font-mono font-bold text-foreground">
                    {product.product_code}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Mã SKU</dt>
                  <dd className="font-mono font-bold text-foreground">
                    {product.sku || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Thương hiệu</dt>
                  <dd className="font-semibold text-foreground">
                    {product.brand || "Chưa cập nhật"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted-foreground">Đơn vị tính</dt>
                  <dd className="font-semibold text-foreground">{unitLabel}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[11px] text-muted-foreground">Phân loại</dt>
                  <dd className="font-semibold text-foreground">
                    {PRODUCT_TYPE_LABELS[typeUpper] || typeUpper}
                    {product.category_name ? ` · ${product.category_name}` : ""}
                  </dd>
                </div>
                {speciesList.length > 0 && (
                  <div className="col-span-2">
                    <dt className="text-[11px] text-muted-foreground flex items-center gap-1 mb-1">
                      <PawPrint className="w-3 h-3 text-teal-600" />
                      Loài thú cưng phù hợp
                    </dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {speciesList.map((sp) => (
                        <span
                          key={sp}
                          className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-muted text-foreground border border-border"
                        >
                          {sp}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                <div className="col-span-2">
                  <dt className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-teal-600" />
                    Nhà cung cấp phụ trách
                  </dt>
                  <dd className="font-semibold text-foreground">
                    {supplierName || "Nhà cung cấp Animora"}
                  </dd>
                </div>
                {product.catalog_updated_at && (
                  <div className="col-span-2">
                    <dt className="text-[11px] text-muted-foreground">
                      Cập nhật cung ứng gần nhất
                    </dt>
                    <dd className="font-semibold text-foreground">
                      {formatDateTimeDdMmYyyy(product.catalog_updated_at)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {product.description && (
              <div className="rounded-2xl border border-border bg-card p-4 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Mô tả sản phẩm
                </div>
                <p className="text-xs leading-relaxed text-foreground/90">
                  {product.description}
                </p>
              </div>
            )}

            {product.supplier_note && (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Ghi chú cung ứng từ NCC
                </div>
                <p className="text-xs italic text-amber-800 dark:text-amber-200 leading-relaxed">
                  {product.supplier_note}
                </p>
              </div>
            )}
          </div>
        </ScrollArea>

        <div className="px-6 py-4 border-t border-border bg-card/80 shrink-0 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-muted cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => {
              const target = product;
              onClose();
              onOpenEdit(target);
            }}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Cập nhật tồn &amp; giá nhập sỉ</span>
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
};
