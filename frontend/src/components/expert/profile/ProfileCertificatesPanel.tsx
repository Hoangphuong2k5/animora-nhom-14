"use client";

import React from "react";
import { Award, CheckCircle2, Eye, ShieldCheck } from "lucide-react";
import { ExpertCertificate } from "@/types/expert.type";
import { normalizeVietnameseSentenceTitle } from "./profileUtils";

interface ProfileCertificatesPanelProps {
  lang: "vi" | "en";
  displayCertificates: ExpertCertificate[];
  onOpenViewCertificate: (cert: ExpertCertificate) => void;
}

/**
 * Hiển thị hồ sơ văn bằng & chứng chỉ chuyên môn ở chế độ chỉ đọc (Animora v1.5).
 * Mọi bằng cấp đều được AD/QL xác minh thủ công ngoài hệ thống trước khi cấp tài khoản.
 */
export function ProfileCertificatesPanel({
  lang,
  displayCertificates,
  onOpenViewCertificate,
}: ProfileCertificatesPanelProps) {
  return (
    <div className="relative z-10 rounded-3xl border border-zinc-200/80 dark:border-border bg-white/95 dark:bg-card/90 backdrop-blur-md shadow-xs p-5 sm:p-6 space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-border">
        <div>
          <h3 className="font-heading font-extrabold text-sm sm:text-base text-zinc-900 dark:text-foreground">
            {lang === "en"
              ? "Verified degrees and certificates"
              : "Hồ sơ bằng cấp và chứng chỉ đã xác minh"}
          </h3>
          <p className="text-[11px] text-zinc-500 dark:text-muted-foreground mt-0.5">
            {lang === "en"
              ? "Professional credentials verified manually during account provisioning (read-only)."
              : "Văn bằng và chứng chỉ chuyên môn đã được xác minh thủ công khi cấp tài khoản (chế độ chỉ xem)."}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 shrink-0 w-fit">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            {displayCertificates.length}{" "}
            {lang === "en" ? "verified records" : "hồ sơ đã xác minh"}
          </span>
        </span>
      </div>

      {/* Certificates List (Read-only) */}
      <div className="space-y-2.5">
        {displayCertificates.length === 0 ? (
          <div className="p-6 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center text-zinc-500 dark:text-muted-foreground">
            {lang === "en"
              ? "No professional certificates recorded on this profile."
              : "Chưa có văn bằng/chứng chỉ nào được ghi nhận trên hồ sơ."}
          </div>
        ) : (
          displayCertificates.map((cert) => (
            <div
              key={cert.id}
              className="p-3.5 rounded-2xl border bg-[#FAF6F0]/60 dark:bg-muted/40 border-zinc-200/80 dark:border-border transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Award className="w-4 h-4 text-[#FF7F6B] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-bold text-zinc-900 dark:text-foreground">
                      {normalizeVietnameseSentenceTitle(cert.name)}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-muted-foreground font-medium">
                      {lang === "en" ? "Issued by: " : "Cấp bởi: "}
                      {cert.issuer} ({cert.year})
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>{lang === "en" ? "Verified" : "Đã xác minh"}</span>
                  </span>

                  <button
                    type="button"
                    onClick={() => onOpenViewCertificate(cert)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-zinc-700 dark:text-foreground/80 hover:bg-zinc-200/70 dark:hover:bg-muted cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{lang === "en" ? "View" : "Xem"}</span>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
