"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, Building2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import {
  fetchSupplierProfileApi,
  fetchSupplierStatisticsApi,
  updateSupplierProfileApi,
  type SupplierProfileRow,
  type SupplierStatsRow,
} from "@/services/animora/supplierApi";
import { formatVnd } from "@/data/managerOpsData";

export default function SupplierProfilePage() {
  const [profile, setProfile] = useState<SupplierProfileRow | null>(null);
  const [stats, setStats] = useState<SupplierStatsRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [contactPerson, setContactPerson] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [address, setAddress] = useState("");
  const [taxCode, setTaxCode] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prof, st] = await Promise.all([
        fetchSupplierProfileApi(),
        fetchSupplierStatisticsApi().catch(() => null),
      ]);
      setProfile(prof);
      setStats(st);
      setContactPerson(prof.contact_person || "");
      setPhoneNumber(prof.phone_number || "");
      setAddress(prof.address || "");
      setTaxCode(prof.tax_code || "");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải hồ sơ Nhà cung cấp từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadProfile();
    });
    return () => {
      cancelled = true;
    };
  }, [loadProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      const updated = await updateSupplierProfileApi({
        contactPerson: contactPerson.trim(),
        phoneNumber: phoneNumber.trim(),
        address: address.trim(),
        taxCode: taxCode.trim(),
      });
      setProfile(updated);
      window.dispatchEvent(new Event("animora_supplier_profile_updated"));
      toast.success(
        `Đã cập nhật hồ sơ ${updated.supplier_name} vào cơ sở dữ liệu!`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể lưu hồ sơ Nhà cung cấp."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-500">
        <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
        <span>Đang tải hồ sơ Nhà cung cấp...</span>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="p-6 rounded-3xl border border-rose-500/30 bg-rose-500/10 max-w-2xl space-y-3 text-xs text-rose-700 dark:text-rose-300">
        <div className="flex items-center gap-2 font-bold">
          <AlertCircle className="w-4 h-4" />
          <span>{error || "Không tìm thấy hồ sơ Nhà cung cấp."}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12 max-w-3xl">
      <div>
        <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
          <Building2 className="w-6 h-6 text-teal-600 dark:text-teal-400" />
          Hồ Sơ Nhà Cung Cấp
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Cập nhật thông tin liên hệ, địa chỉ kho và mã số thuế đối soát với Animora (tài khoản do Admin cấp)
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
            <div className="text-zinc-500">Tổng đơn PO</div>
            <div className="text-xl font-extrabold mt-1">
              {Number(stats.total_pos || 0)}
            </div>
            <div className="text-[10px] text-zinc-400 mt-0.5">
              Đang giao: {Number(stats.shipping_count || 0)} · Giao bù:{" "}
              {Number(stats.partially_stocked_count || 0)}
            </div>
          </div>
          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
            <div className="text-zinc-500">Chờ phản hồi</div>
            <div className="text-xl font-extrabold mt-1 text-amber-600">
              {Number(stats.pending_response_count || 0)}
            </div>
            <div className="text-[10px] text-zinc-400 mt-0.5">
              Sẵn sàng giao: {Number(stats.responded_count || 0)}
            </div>
          </div>
          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
            <div className="text-zinc-500">Đã hoàn tất</div>
            <div className="text-xl font-extrabold mt-1 text-emerald-600">
              {Number(stats.completed_count || 0)}
            </div>
            <div className="text-[10px] text-zinc-400 mt-0.5">
              Chờ kiểm đếm: {Number(stats.received_count || 0)}
            </div>
          </div>
          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card">
            <div className="text-zinc-500">Doanh số đối soát</div>
            <div className="text-base font-extrabold mt-1 text-[#6B1F2E] dark:text-[#FF7F6B]">
              {formatVnd(Number(stats.total_revenue || 0))}
            </div>
            <div className="text-[10px] text-zinc-400 mt-0.5">
              Theo SL đạt chuẩn thực nhận
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSave(e)}
        className="p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4 text-xs"
      >
        <div className="pb-3 border-b border-border/60">
          <div className="text-base font-bold text-zinc-900 dark:text-foreground">
            {profile.supplier_name}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5 font-mono">
            Mã đối tác: {profile.supplier_code} · Email tài khoản: {profile.email || "—"}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="font-semibold text-foreground/80 block">
              Người đại diện / Liên hệ
            </label>
            <input
              type="text"
              required
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-border bg-zinc-50 dark:bg-muted/60 text-xs font-medium"
            />
          </div>
          <div className="space-y-1.5">
            <label className="font-semibold text-foreground/80 block">
              Hotline liên hệ
            </label>
            <input
              type="text"
              required
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-border bg-zinc-50 dark:bg-muted/60 text-xs font-medium"
            />
          </div>
          <div className="space-y-1.5">
            <label className="font-semibold text-foreground/80 block">
              Email nhận đơn hàng (cố định theo tài khoản)
            </label>
            <input
              type="email"
              disabled
              value={profile.email || ""}
              className="w-full h-10 px-3 rounded-xl border border-border bg-zinc-100 dark:bg-muted/40 text-xs font-medium text-zinc-500 cursor-not-allowed"
            />
          </div>
          <div className="space-y-1.5">
            <label className="font-semibold text-foreground/80 block">
              Mã số thuế
            </label>
            <input
              type="text"
              value={taxCode}
              onChange={(e) => setTaxCode(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-border bg-zinc-50 dark:bg-muted/60 text-xs font-medium"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="font-semibold text-foreground/80 block">
            Địa chỉ kho xuất hàng
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-border bg-zinc-50 dark:bg-muted/60 text-xs font-medium"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Lưu &amp; Đồng bộ hồ sơ</span>
          </button>
        </div>
      </form>
    </div>
  );
}
