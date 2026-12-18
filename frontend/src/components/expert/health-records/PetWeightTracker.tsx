"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Minus,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { LineChart, LinePoint } from "@/components/expert/Charts";

interface PetWeightTrackerProps {
  currentWeight: number;
  weightDeltaKg?: number | null;
  points: LinePoint[];
  onAddWeight?: (weightKg: number) => void;
}

export function PetWeightTracker({
  currentWeight,
  weightDeltaKg,
  points,
  onAddWeight,
}: PetWeightTrackerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [inputWeight, setInputWeight] = useState("");

  const stats = useMemo(() => {
    if (points.length === 0) return null;
    const values = points.map((p) => p.value);
    return {
      min: Math.min(...values),
      max: Math.max(...values),
      count: points.length,
    };
  }, [points]);

  const parsedWeight = Number(inputWeight.replace(",", "."));
  const isWeightValid =
    Number.isFinite(parsedWeight) && parsedWeight > 0 && parsedWeight <= 150;

  const handleOpenAdd = () => {
    setInputWeight(currentWeight > 0 ? String(currentWeight) : "");
    setShowAddForm(true);
  };

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isWeightValid || !onAddWeight) return;
    onAddWeight(Math.round(parsedWeight * 100) / 100);
    setShowAddForm(false);
    setInputWeight("");
  };

  return (
    <section className="rounded-3xl border border-zinc-200/80 dark:border-border bg-white/90 dark:bg-card/85 backdrop-blur-md p-5 space-y-4 shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-[#FF7F6B]/15 text-[#FF7F6B] flex items-center justify-center shrink-0">
            <Scale className="w-4 h-4" />
          </div>
          <h3 className="font-heading font-extrabold text-sm text-zinc-900 dark:text-foreground">
            Biểu Đồ Cân Nặng (kg)
          </h3>
        </div>

        {onAddWeight && !showAddForm && (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-muted/60 text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:border-[#6B1F2E]/40 transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Ghi cân</span>
          </button>
        )}
      </div>

      {/* Chỉ số cân nặng hiện tại + Xu hướng */}
      <div className="flex items-end justify-between gap-2 flex-wrap">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-muted-foreground block">
            Cân nặng gần nhất
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="font-heading font-extrabold text-2xl text-zinc-900 dark:text-foreground leading-none">
              {currentWeight}
            </span>
            <span className="text-xs font-bold text-zinc-400 dark:text-muted-foreground">
              kg
            </span>
          </div>
        </div>

        {weightDeltaKg !== null && weightDeltaKg !== undefined && (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
              weightDeltaKg > 0
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                : weightDeltaKg < 0
                  ? "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                  : "bg-zinc-100 text-zinc-600 dark:bg-muted dark:text-muted-foreground"
            }`}
          >
            {weightDeltaKg > 0 ? (
              <>
                <TrendingUp className="w-3 h-3" />
                <span>+{weightDeltaKg.toFixed(2).replace(/\.?0+$/, "")} kg</span>
              </>
            ) : weightDeltaKg < 0 ? (
              <>
                <TrendingDown className="w-3 h-3" />
                <span>{weightDeltaKg.toFixed(2).replace(/\.?0+$/, "")} kg</span>
              </>
            ) : (
              <>
                <Minus className="w-3 h-3" />
                <span>Ổn định</span>
              </>
            )}
          </span>
        )}
      </div>

      {/* Form cập nhật nhanh cân nặng */}
      {showAddForm && (
        <form
          onSubmit={handleSaveWeight}
          className="p-3 rounded-2xl border border-[#EBCFC6] dark:border-border bg-[#FAF6F0]/80 dark:bg-muted/45 space-y-2"
        >
          <label className="text-[11px] font-bold text-zinc-700 dark:text-foreground/85 block">
            Nhập cân nặng đo hôm nay (kg)
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              step="0.01"
              min="0.05"
              max="150"
              required
              autoFocus
              value={inputWeight}
              onChange={(e) => setInputWeight(e.target.value)}
              placeholder="VD: 3.9"
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-bold text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B]"
            />
            <button
              type="submit"
              disabled={!isWeightValid}
              aria-label="Lưu cân nặng"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#6B1F2E] text-white text-xs font-bold hover:bg-[#521723] disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Lưu</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Hủy cập nhật cân nặng"
              className="p-1.5 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-zinc-500 hover:text-zinc-800 dark:hover:text-foreground cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      )}

      {/* Biểu đồ hoặc Empty State */}
      {points.length > 0 ? (
        <div className="pt-1">
          <LineChart points={points} unit="kg" height={170} />
        </div>
      ) : (
        <div className="py-6 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-border bg-zinc-50/50 dark:bg-muted/25 text-center space-y-2">
          <p className="text-[11px] text-zinc-500 dark:text-muted-foreground">
            Chưa có mốc lịch sử cân nặng định kỳ cho bé.
          </p>
          {onAddWeight && !showAddForm && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Ghi nhận mốc cân đầu tiên</span>
            </button>
          )}
        </div>
      )}

      {/* Thanh thống kê min / max / số lần đo */}
      {stats && (
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-zinc-100 dark:border-border text-center">
          <div className="p-2 rounded-xl bg-zinc-50/80 dark:bg-muted/40">
            <span className="text-[10px] text-zinc-400 dark:text-muted-foreground block">
              Thấp nhất
            </span>
            <strong className="text-xs font-extrabold text-zinc-800 dark:text-foreground">
              {stats.min} kg
            </strong>
          </div>
          <div className="p-2 rounded-xl bg-zinc-50/80 dark:bg-muted/40">
            <span className="text-[10px] text-zinc-400 dark:text-muted-foreground block">
              Cao nhất
            </span>
            <strong className="text-xs font-extrabold text-zinc-800 dark:text-foreground">
              {stats.max} kg
            </strong>
          </div>
          <div className="p-2 rounded-xl bg-zinc-50/80 dark:bg-muted/40">
            <span className="text-[10px] text-zinc-400 dark:text-muted-foreground block">
              Số lần đo
            </span>
            <strong className="text-xs font-extrabold text-zinc-800 dark:text-foreground">
              {stats.count} lần
            </strong>
          </div>
        </div>
      )}
    </section>
  );
}
