"use client";

import React, { useMemo } from "react";
import {
  Building2,
  Calculator,
  ChevronRight,
  History,
  Package,
  Pencil,
  Plus,
  ShieldAlert,
  Tag,
  Truck,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { PetSpecies, ShopPetGroup } from "@/types/animora.type";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import { calcDiscountPercent } from "@/services/animora/productApi";
import {
  PO_STATUS_LABEL,
  type PurchaseOrder,
  formatVnd,
} from "@/data/managerOpsData";
import {
  type SupplierCatalogMeta,
  type SupplierProfile,
} from "@/data/supplierPortalData";
import {
  STOCK_MOVEMENT_META,
  type StockMovementRecord,
} from "@/sync/stockLedger";
import type { ProductReorderSuggestion } from "@/policies/shopInventoryPolicy";
import {
  formatDateDdMmYyyy,
  formatDateTimeDdMmYyyy,
} from "@/utils/dateFormat";

interface ProductDetailDrawerProps {
  readOnly?: boolean;
  product: ExtendedProduct | null;
  suggestion?: ProductReorderSuggestion | null;
  catalogMeta?: SupplierCatalogMeta | null;
  supplierProfile?: SupplierProfile | null;
  movements: StockMovementRecord[];
  purchaseOrders: PurchaseOrder[];
  onClose: () => void;
  onCreatePO?: (product: ExtendedProduct, qty: number) => void;
  onEdit?: (product: ExtendedProduct) => void;
  onOpenPOByCode?: (poCode: string) => void;
  onOpenOrderByCode?: (orderCode: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  food: "Thức ăn & Dinh dưỡng",
  care: "Chăm sóc & Vệ sinh",
  toys: "Đồ chơi thú cưng",
  accessories: "Phụ kiện & Trang bị",
  medicine: "Thuốc & Vắc-xin",
};

const OPEN_PO_STATUSES = new Set([
  "draft",
  "sent",
  "supplier_confirmed",
  "delivering",
  "received_at_dock",
  "received_partial",
]);

function mapPetGroupsToSpecies(petTypes?: ShopPetGroup[]): PetSpecies[] {
  if (!petTypes || petTypes.length === 0) return ["Chó", "Mèo"];
  const set = new Set<PetSpecies>();
  for (const g of petTypes) {
    if (g === "dog") set.add("Chó");
    else if (g === "cat") set.add("Mèo");
    else if (g === "rabbit_rodent") {
      set.add("Chuột");
      set.add("Thỏ");
    }
  }
  return set.size > 0 ? Array.from(set) : ["Chó", "Mèo"];
}

export function ProductDetailDrawer({
  readOnly = false,
  product,
  suggestion,
  catalogMeta,
  supplierProfile,
  movements,
  purchaseOrders,
  onClose,
  onCreatePO,
  onEdit,
  onOpenPOByCode,
  onOpenOrderByCode,
}: ProductDetailDrawerProps) {
  const recentMovements = useMemo(() => {
    if (!product) return [];
    const nameKey = product.name.trim().toLowerCase();
    return movements
      .filter(
        (m) =>
          m.productId === product.id ||
          m.productName.trim().toLowerCase() === nameKey
      )
      .slice(0, 8);
  }, [product, movements]);

  const relatedOpenPOs = useMemo(() => {
    if (!product) return [];
    const nameKey = product.name.trim().toLowerCase();
    return purchaseOrders
      .filter((po) => OPEN_PO_STATUSES.has(po.status))
      .map((po) => {
        const line = po.lines.find(
          (l) =>
            l.productId === product.id ||
            l.productName.trim().toLowerCase() === nameKey
        );
        if (!line) return null;
        const expected = line.confirmedQuantity ?? line.quantity;
        const handled =
          (line.receivedQuantity ?? 0) + (line.receivedDefectiveQuantity ?? 0);
        const remaining = Math.max(0, expected - handled);
        return { po, expected, remaining };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [product, purchaseOrders]);

  if (!product) {
    return (
      <Sheet open={false} onOpenChange={() => {}}>
        <SheetContent side="right" />
      </Sheet>
    );
  }

  const price = product.price || 0;
  const oldPrice =
    product.oldPrice && product.oldPrice > price ? product.oldPrice : undefined;
  const discountPercent = oldPrice
    ? product.discountPercent || calcDiscountPercent(price, oldPrice)
    : 0;
  const costPrice = product.costPrice ?? Math.round(price * 0.65);
  const profit = price - costPrice;
  const marginPct = price > 0 ? Math.round((profit / price) * 100) : 0;
  const currentStock = product.stock || 0;
  const supplierName =
    suggestion?.supplierName ||
    catalogMeta?.supplierName ||
    product.supplierName ||
    "Chưa gán NCC";
  const supplierStock = catalogMeta?.supplierStock ?? 250;
  const isSupplierDiscontinued = catalogMeta?.supplyStatus === "discontinued";
  const speciesList = mapPetGroupsToSpecies(product.petTypes);
  const suggestedOrderQty =
    suggestion && suggestion.suggestedQty > 0 ? suggestion.suggestedQty : 10;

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
          <div className="flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                product.images?.[0] ||
                product.image ||
                "/assets/aistudio/cute_dog_transparent.png"
              }
              alt={product.name}
              className="w-14 h-14 rounded-2xl object-cover border border-border shrink-0 bg-muted/40"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono font-bold text-[#FF7F6B]">
                  {product.id}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    product.isHidden
                      ? "bg-zinc-100 dark:bg-muted text-zinc-500"
                      : currentStock > 0
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {product.isHidden
                    ? "Đang ẩn"
                    : currentStock > 0
                    ? "Đang bán"
                    : "Tạm hết"}
                </span>
                {product.requiresPrescription && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25">
                    <ShieldAlert className="w-2.5 h-2.5" />
                    Cần đơn BS
                  </span>
                )}
              </div>
              <SheetTitle className="text-base font-heading font-bold text-foreground leading-snug">
                {product.name}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                {CATEGORY_LABELS[product.category] || product.category}
                {product.spec ? ` · Quy cách: ${product.spec}` : ""}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-6 space-y-4 text-xs">
            {/* Block 1: Pricing & Product Info */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-3">
              <div className="font-bold text-foreground flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-[#FF7F6B]" />
                <span>Giá Bán &amp; Thông Tin Sản Phẩm</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70">
                  <span className="text-[10px] text-muted-foreground block">
                    Giá bán lẻ
                  </span>
                  <strong className="text-sm font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
                    {formatVnd(price)}
                  </strong>
                  {oldPrice && (
                    <div className="mt-0.5 flex items-center gap-1 text-[10px]">
                      <span className="line-through text-zinc-400">
                        {formatVnd(oldPrice)}
                      </span>
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        -{discountPercent}%
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70">
                  <span className="text-[10px] text-muted-foreground block">
                    Giá vốn nhập
                  </span>
                  <strong className="text-sm font-bold text-foreground">
                    {formatVnd(costPrice)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70">
                  <span className="text-[10px] text-muted-foreground block">
                    Lãi gộp
                  </span>
                  <strong
                    className={`text-xs font-extrabold block mt-0.5 ${
                      profit >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-500"
                    }`}
                  >
                    {profit >= 0 ? "+" : ""}
                    {formatVnd(profit)} ({marginPct}%)
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-muted-foreground font-semibold">
                  Loài phù hợp:
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {speciesList.map((sp) => (
                    <span
                      key={sp}
                      className="px-2 py-0.5 rounded-lg bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] text-[10px] font-bold"
                    >
                      {sp}
                    </span>
                  ))}
                </div>
              </div>

              {product.description && (
                <p className="text-[11px] text-muted-foreground leading-relaxed pt-2 border-t border-zinc-200/70 dark:border-border/60">
                  {product.description}
                </p>
              )}
            </div>

            {/* Block 2: Inventory, Supplier & Reorder Formula */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-3">
              <div className="font-bold text-foreground flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#FF7F6B]" />
                <span>Kho Hàng &amp; Nguồn Cung Ứng</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70">
                  <span className="text-[10px] text-muted-foreground block">
                    Trong kho
                  </span>
                  <strong
                    className={`text-sm font-extrabold ${
                      currentStock < 5
                        ? "text-rose-600 dark:text-rose-400"
                        : currentStock < 10
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {currentStock} món
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70">
                  <span className="text-[10px] text-muted-foreground block">
                    Đang đặt nhập
                  </span>
                  <strong className="text-sm font-extrabold text-sky-600 dark:text-sky-400">
                    +{suggestion?.inTransitQty ?? 0}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70">
                  <span className="text-[10px] text-muted-foreground block">
                    Sẵn có tại NCC
                  </span>
                  {isSupplierDiscontinued ? (
                    <strong className="text-[11px] font-bold text-rose-500">
                      Tạm ngưng
                    </strong>
                  ) : (
                    <strong
                      className={`text-sm font-extrabold ${
                        supplierStock <= 0
                          ? "text-rose-500"
                          : supplierStock < 15
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {supplierStock} món
                    </strong>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-foreground inline-flex items-center gap-1.5 min-w-0">
                    <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{supplierName}</span>
                  </span>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    Giao chuẩn: {supplierProfile?.leadTimeDays ?? 3} ngày
                  </span>
                </div>
                {supplierProfile?.phone && (
                  <div className="text-[10px] text-muted-foreground">
                    Liên hệ: {supplierProfile.contactPerson} ·{" "}
                    {supplierProfile.phone}
                  </div>
                )}
              </div>

              {suggestion && (
                <div className="p-3 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between font-bold text-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Calculator className="w-3.5 h-3.5 text-[#FF7F6B]" />
                      Gợi ý nhập (Kỳ {suggestion.periodDays}N · Dự trữ{" "}
                      {suggestion.reserveDays}N)
                    </span>
                    <span
                      className={
                        suggestion.suggestedQty > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {suggestion.suggestedQty > 0
                        ? `Nhập +${suggestion.suggestedQty}`
                        : "Đủ hàng"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                    <div className="flex justify-between">
                      <span>Tiêu thụ (Bán + BS):</span>
                      <strong className="text-foreground">
                        {suggestion.soldQty} + {suggestion.usedQty}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Tốc độ/ngày:</span>
                      <strong className="text-foreground">
                        {suggestion.dailyVelocity.toFixed(2)} đv
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Ngày còn hàng:</span>
                      <strong className="text-foreground">
                        {suggestion.inStockDays}/{suggestion.periodDays}N
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Định mức mục tiêu:</span>
                      <strong className="text-foreground">
                        {suggestion.targetStock} đv
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Block 3: Related Open POs */}
            {relatedOpenPOs.length > 0 && (
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-2.5">
                <div className="font-bold text-foreground flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-sky-500" />
                    <span>Đơn Nhập Đang Mở ({relatedOpenPOs.length})</span>
                  </span>
                </div>
                <div className="space-y-1.5">
                  {relatedOpenPOs.map(({ po, expected, remaining }) => (
                    <button
                      key={po.id}
                      type="button"
                      onClick={() => {
                        if (!onOpenPOByCode) return;
                        onClose();
                        onOpenPOByCode(po.code);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70 flex items-center justify-between gap-2 transition-colors ${
                        onOpenPOByCode
                          ? "hover:border-sky-500/40 hover:bg-sky-500/5 cursor-pointer group"
                          : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-foreground group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                          {po.code}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {PO_STATUS_LABEL[po.status] || po.status} · Dự kiến{" "}
                          {formatDateDdMmYyyy(po.expectedDate)}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                          Chờ nhận {remaining}/{expected}
                        </span>
                        {onOpenPOByCode && (
                          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-sky-500 transition-colors" />
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Block 4: Recent Stock Ledger Movements */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/50 border border-zinc-100 dark:border-border space-y-2.5">
              <div className="font-bold text-foreground flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#FF7F6B]" />
                  <span>Lịch Sử Kho Gần Nhất</span>
                </span>
                <span className="text-[10px] text-muted-foreground font-semibold">
                  {recentMovements.length} giao dịch
                </span>
              </div>

              {recentMovements.length === 0 ? (
                <div className="py-4 text-center text-[11px] text-muted-foreground">
                  Chưa có giao dịch biến động kho nào cho sản phẩm này.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {recentMovements.map((m) => {
                    const meta = STOCK_MOVEMENT_META[m.type];
                    const deltaText =
                      m.type === "defective_return"
                        ? `0 (Lỗi ${m.rawQuantity})`
                        : m.quantityDelta > 0
                        ? `+${m.quantityDelta}`
                        : `${m.quantityDelta}`;
                    const refCode = m.referenceCode || "";
                    const isPoRef =
                      Boolean(onOpenPOByCode) &&
                      (m.referenceType === "po" || refCode.startsWith("PO-"));
                    const isOrderRef =
                      Boolean(onOpenOrderByCode) &&
                      (m.referenceType === "shop_order" ||
                        refCode.startsWith("ORD-") ||
                        refCode.startsWith("DH-"));
                    const clickable = isPoRef || isOrderRef;

                    const handleMovementClick = () => {
                      if (!clickable) return;
                      onClose();
                      if (isPoRef && onOpenPOByCode) {
                        onOpenPOByCode(refCode);
                      } else if (isOrderRef && onOpenOrderByCode) {
                        onOpenOrderByCode(refCode);
                      }
                    };

                    return (
                      <div
                        key={m.id}
                        role={clickable ? "button" : undefined}
                        tabIndex={clickable ? 0 : undefined}
                        onClick={clickable ? handleMovementClick : undefined}
                        onKeyDown={
                          clickable
                            ? (e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleMovementClick();
                                }
                              }
                            : undefined
                        }
                        className={`p-2.5 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border/70 space-y-1 transition-colors ${
                          clickable
                            ? "hover:border-sky-500/40 hover:bg-sky-500/5 cursor-pointer group"
                            : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span
                              className={`font-mono font-extrabold text-[11px] ${meta.deltaClass}`}
                            >
                              {deltaText}
                            </span>
                            {clickable && (
                              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-sky-500 transition-colors" />
                            )}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-muted-foreground">
                          <span>
                            Kho: {m.beforeStock} →{" "}
                            <strong className="text-foreground">
                              {m.afterStock}
                            </strong>
                            {refCode ? (
                              <>
                                {" "}
                                ·{" "}
                                <span
                                  className={
                                    clickable
                                      ? "font-mono font-semibold text-sky-600 dark:text-sky-400"
                                      : "font-mono"
                                  }
                                >
                                  {refCode}
                                </span>
                              </>
                            ) : null}
                          </span>
                          <span className="font-mono">
                            {formatDateTimeDdMmYyyy(m.createdAt)}
                          </span>
                        </div>
                        {m.reason && (
                          <div className="text-[10px] text-muted-foreground italic leading-snug">
                            {m.reason}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </ScrollArea>

        {/* Footer Action Bar */}
        <div className="px-6 py-4 border-t border-border shrink-0 flex flex-wrap items-center gap-2">
          {readOnly ? (
            <div className="w-full flex items-center justify-between text-xs">
              <span className="text-muted-foreground italic">
                Chế độ chỉ xem (Admin)
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          ) : (
            <>
              {onCreatePO && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCreatePO(product, suggestedOrderQty);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {suggestion && suggestion.suggestedQty > 0
                      ? `Tạo đơn nhập (+${suggestion.suggestedQty})`
                      : "Tạo đơn nhập"}
                  </span>
                </button>
              )}
              {onEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(product);
                  }}
                  className="py-2.5 px-3.5 rounded-xl border border-border bg-muted hover:bg-muted/80 text-foreground font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Chỉnh sửa</span>
                </button>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
