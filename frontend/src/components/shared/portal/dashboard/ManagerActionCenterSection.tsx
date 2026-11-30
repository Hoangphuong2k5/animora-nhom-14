"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  PackagePlus,
  Plus,
  ShieldAlert,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { DashboardActionAlert } from "@/utils/dashboardPolicy";
import type { TopProductSalesRow } from "@/utils/financePolicy";

interface ManagerActionCenterSectionProps {
  alerts: DashboardActionAlert[];
  reorderItems: TopProductSalesRow[];
  isLowStockModalOpen: boolean;
  onOpenLowStockModal: (open: boolean) => void;
}

const SEVERITY_STYLES: Record<
  DashboardActionAlert["severity"],
  { card: string; tag: string; cta: string; dot: string }
> = {
  critical: {
    card: "border-rose-200/90 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/20 hover:border-rose-400",
    tag: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    cta: "text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500",
  },
  warning: {
    card: "border-amber-200/90 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20 hover:border-amber-400",
    tag: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    cta: "text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500",
  },
  info: {
    card: "border-sky-200/90 dark:border-sky-500/30 bg-sky-50/50 dark:bg-sky-950/20 hover:border-sky-400",
    tag: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    cta: "text-sky-700 dark:text-sky-300",
    dot: "bg-sky-500",
  },
};

/**
 * BR-DSH-04 / EC-DSH-10:
 * Trung tâm Điều phối & Việc Cần Xử Lý Ngay cho Quản lý (tối đa 6 thẻ ưu tiên có count > 0).
 */
export function ManagerActionCenterSection({
  alerts,
  reorderItems,
  isLowStockModalOpen,
  onOpenLowStockModal,
}: ManagerActionCenterSectionProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
          <h2 className="text-base font-bold text-zinc-900 dark:text-foreground">
            Trung Tâm Điều Phối &amp; Việc Cần Xử Lý Ngay
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B]">
            {alerts.length} hạng mục
          </span>
        </div>
        <span className="text-[11px] text-zinc-500 dark:text-muted-foreground">
          Tự động tổng hợp live từ 7 vai trò · ưu tiên Khẩn cấp → Cần duyệt → Đối soát
        </span>
      </div>

      {alerts.length === 0 ? (
        <div className="p-5 rounded-2xl border border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/20 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div>
            <div className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
              Hệ thống vận hành ổn định — Không có đầu việc khẩn cấp
            </div>
            <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 mt-0.5">
              Không có ca nghỉ đột xuất chờ điều phối, không thiếu trực hôm nay và tồn kho đạt ngưỡng an toàn.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {alerts.map((alert) => {
            const st = SEVERITY_STYLES[alert.severity];
            const inner = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${st.tag}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                    {alert.tag}
                  </span>
                  <span className="text-xs font-mono font-extrabold text-zinc-700 dark:text-foreground">
                    {alert.count}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="text-sm font-bold text-zinc-900 dark:text-foreground leading-snug">
                    {alert.title}
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-muted-foreground leading-relaxed line-clamp-2">
                    {alert.description}
                  </p>
                </div>

                <div
                  className={`text-xs font-bold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform ${st.cta}`}
                >
                  <span>{alert.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </>
            );

            const cls = `p-4 rounded-2xl border transition-all group flex flex-col justify-between gap-3 cursor-pointer text-left ${st.card}`;

            if (alert.actionType === "low_stock_modal") {
              return (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => onOpenLowStockModal(true)}
                  className={cls}
                >
                  {inner}
                </button>
              );
            }

            return (
              <Link key={alert.id} href={alert.href} className={cls}>
                {inner}
              </Link>
            );
          })}
        </div>
      )}

      {/* Modal Gợi ý Nhập kho SSOT Module 6.4 */}
      <Dialog open={isLowStockModalOpen} onOpenChange={onOpenLowStockModal}>
        <DialogContent
          showCloseButton={true}
          className="flex flex-col sm:max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl"
        >
          <DialogHeader className="pr-8">
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-rose-500">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Gợi Ý Nhập Kho Chuẩn SSOT (Module 6.4)</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Công thức: max(0, Tốc độ (Bán + Xuất dùng BS)/ngày còn hàng × (3N giao + 7N dự trữ) − Tồn kho − Hàng PO đang giao). Loại bỏ sản phẩm ngừng kinh doanh.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 text-xs pt-2 w-full min-w-0">
            {reorderItems.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-border text-center text-muted-foreground">
                Toàn bộ sản phẩm đang kinh doanh đều ở mức tồn kho an toàn.
              </div>
            ) : (
              reorderItems.map((item) => (
                <div
                  key={item.productId}
                  className="w-full min-w-0 p-3 rounded-2xl border border-border/70 bg-muted/30 flex items-center justify-between gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-foreground truncate">
                      {item.productName}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                      NCC: {item.supplierName} · Tốc độ: {item.dailyVelocity}/ngày · Đang giao PO:{" "}
                      {item.inTransitQty}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.currentStock === 0
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        Tồn: {item.currentStock}
                      </span>
                      <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        Gợi ý nhập: +{item.suggestedQty}
                      </div>
                    </div>
                    <Link
                      href={`/manager/shop?tab=suppliers&createPO=1&productId=${encodeURIComponent(
                        item.productId
                      )}`}
                      onClick={() => onOpenLowStockModal(false)}
                      title={`Tạo đơn nhập ${item.productName}`}
                      className="p-1.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 text-xs">
            <button
              type="button"
              onClick={() => onOpenLowStockModal(false)}
              className="px-4 py-2 rounded-xl text-muted-foreground hover:bg-muted font-semibold cursor-pointer"
            >
              Đóng
            </button>
            <Link
              href="/manager/shop?tab=suppliers&createPO=1"
              onClick={() => onOpenLowStockModal(false)}
              className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold inline-flex items-center gap-1.5"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Tạo đơn nhập NCC</span>
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
