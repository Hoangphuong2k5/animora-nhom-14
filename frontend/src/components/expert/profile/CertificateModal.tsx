/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";
import { Award, CheckCircle2, XCircle } from "lucide-react";
import { ExpertCertificate } from "@/types/expert.type";

interface CertificateModalProps {
  isOpen: boolean;
  certificate?: ExpertCertificate | null;
  lang?: "vi" | "en";
  onClose: () => void;
}

const DEFAULT_SCAN_PLACEHOLDER =
  "https://images.unsplash.com/photo-1589330694653-ded6df03f754?w=800&auto=format&fit=crop&q=80";

/**
 * Modal xem chi tiết văn bằng & bản scan lưu trữ (chỉ đọc theo nghiệp vụ Animora v1.5).
 */
export function CertificateModal({
  isOpen,
  certificate,
  lang = "vi",
  onClose,
}: CertificateModalProps) {
  if (!isOpen || !certificate) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
      />
      <div className="relative z-10 w-full max-w-lg rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-zinc-200/80 dark:border-border">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <h3 className="font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
              {lang === "en"
                ? "Certificate details"
                : "Chi tiết bằng cấp và chứng chỉ"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === "en" ? "Close" : "Đóng"}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-800 dark:text-muted-foreground dark:hover:text-foreground cursor-pointer"
          >
            <XCircle className="w-5 h-5" />
          </button>
        </div>

        {/* Body (Read-only) */}
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-[#FAF6F0] dark:bg-muted/60 border border-zinc-200/80 dark:border-border">
            <div className="min-w-0">
              <div className="text-zinc-500 dark:text-muted-foreground text-[11px] font-medium">
                {lang === "en" ? "Credential title" : "Tên văn bằng / chứng chỉ"}
              </div>
              <div className="font-bold text-zinc-900 dark:text-foreground mt-0.5">
                {certificate.name}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60 shrink-0">
              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>{lang === "en" ? "Verified" : "Đã xác minh"}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-zinc-200/80 dark:border-border bg-zinc-50 dark:bg-muted/40">
              <div className="text-zinc-500 dark:text-muted-foreground text-[11px]">
                {lang === "en" ? "Issued by" : "Nơi cấp"}
              </div>
              <div className="font-bold text-zinc-900 dark:text-foreground mt-0.5">
                {certificate.issuer}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-zinc-200/80 dark:border-border bg-zinc-50 dark:bg-muted/40">
              <div className="text-zinc-500 dark:text-muted-foreground text-[11px]">
                {lang === "en" ? "Year issued" : "Năm cấp"}
              </div>
              <div className="font-bold text-zinc-900 dark:text-foreground mt-0.5">
                {certificate.year}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-bold text-zinc-700 dark:text-foreground/90">
              {lang === "en" ? "Archived scan copy" : "Ảnh bản scan lưu trữ"}
            </div>
            <div className="rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-border bg-zinc-100 dark:bg-muted/60 h-48 flex items-center justify-center">
              <img
                src={certificate.scanUrl || DEFAULT_SCAN_PLACEHOLDER}
                alt={certificate.name}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-[11px] leading-relaxed">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              {lang === "en"
                ? "Verified credentials are read-only on the portal. Contact Admin directly if your personnel records need an update."
                : "Hồ sơ bằng cấp đã được xác minh thủ công khi cấp tài khoản và hiển thị ở chế độ chỉ đọc. Vui lòng liên hệ Quản trị viên nếu cần cập nhật hồ sơ nhân sự."}
            </span>
          </div>

          <div className="flex items-center justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl font-bold border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {lang === "en" ? "Close" : "Đóng"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
