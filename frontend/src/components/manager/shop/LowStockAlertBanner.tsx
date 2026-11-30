"use client";

import React from "react";
import { AlertTriangle, Layers } from "lucide-react";

interface LowStockAlertBannerProps {
  readOnly?: boolean;
  lowStockCount: number;
  reorderNeededCount: number;
  onFilterReorder: () => void;
  onOpenBatchPO: () => void;
}

/**
 * Banner cảnh báo khi có sản phẩm dưới ngưỡng an toàn (< 5) hoặc cần nhập theo công thức Module 6.4.
 */
export function LowStockAlertBanner({
  readOnly = false,
  lowStockCount,
  reorderNeededCount,
  onFilterReorder,
  onOpenBatchPO,
}: LowStockAlertBannerProps) {
  if (lowStockCount <= 0 && reorderNeededCount <= 0) return null;

  return (
    <div className="p-4 rounded-3xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
      <div className="flex items-start md:items-center gap-3">
        <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5 md:mt-0" />
        <div>
          <span className="font-bold text-rose-900 dark:text-rose-200 block">
            Cảnh Báo Sắp Hết Hàng &amp; Đề Xuất Nhập
          </span>
          <p className="text-rose-700 dark:text-rose-300 mt-0.5">
            {reorderNeededCount > 0
              ? `Có ${reorderNeededCount} sản phẩm cần đặt nhập theo tốc độ tiêu thụ (trong đó ${lowStockCount} sản phẩm còn dưới 5 đơn vị trong kho).`
              : `Có ${lowStockCount} sản phẩm còn dưới 5 đơn vị trong kho.`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {reorderNeededCount > 0 && (
          <button
            type="button"
            onClick={onFilterReorder}
            className="px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-white/80 dark:bg-rose-950/40 hover:bg-white dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-200 font-bold text-xs whitespace-nowrap cursor-pointer transition-colors"
          >
            Lọc SP cần nhập ({reorderNeededCount})
          </button>
        )}
        {!readOnly && reorderNeededCount > 0 && (
          <button
            type="button"
            onClick={onOpenBatchPO}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 transition-colors"
          >
            <Layers className="w-3.5 h-3.5" />
            Gom tạo đơn nhập theo NCC
          </button>
        )}
      </div>
    </div>
  );
}
