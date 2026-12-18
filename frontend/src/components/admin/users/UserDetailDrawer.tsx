"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  ExternalLink,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateDdMmYyyy, formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import {
  ROLE_META_V15,
  type RoleRbacPermissionItem,
  type SystemUserAccount,
  type UserAccountAuditLogEntry,
} from "@/policies/userAccountPolicy";

interface UserDetailDrawerProps {
  user: SystemUserAccount | null;
  onClose: () => void;
  auditLogs: UserAccountAuditLogEntry[];
}

const PERM_BADGE: Record<
  RoleRbacPermissionItem["level"],
  { label: string; cls: string; Icon: typeof CheckCircle2 }
> = {
  allow: {
    label: "Được phép",
    cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    Icon: CheckCircle2,
  },
  readonly: {
    label: "Chỉ xem",
    cls: "bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/25",
    Icon: Eye,
  },
  conditional: {
    label: "Có điều kiện",
    cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/25",
    Icon: AlertTriangle,
  },
  deny: {
    label: "Bị chặn",
    cls: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/25",
    Icon: XCircle,
  },
};

/**
 * BR-USR-08:
 * Drawer Chi tiết Tài khoản 2 Tab: (1) Hồ sơ & Trạng thái + Deep-link, (2) Quyền hạn RBAC v1.5 của Role.
 */
export function UserDetailDrawer({
  user,
  onClose,
  auditLogs,
}: UserDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<"profile" | "rbac">("profile");

  if (!user) return null;

  const meta = ROLE_META_V15[user.role];
  const userLogs = auditLogs
    .filter(
      (l) =>
        l.targetUserId === user.id ||
        l.targetEmail.toLowerCase() === user.email.toLowerCase()
    )
    .slice(0, 5);

  const deepLink =
    user.role === "user"
      ? {
          href: `/admin/customers?q=${encodeURIComponent(user.phone || user.email)}`,
          label: "Mở Hồ sơ Khách hàng 360°",
        }
      : user.role === "supplier"
      ? {
          href: "/admin/shop?tab=suppliers",
          label: "Xem Đơn nhập & NCC",
        }
      : user.role === "vet" || user.role === "care_staff" || user.role === "receptionist"
      ? {
          href: "/admin/staff?tab=directory",
          label: "Xem Hồ sơ Nhân sự & Quỹ nghỉ",
        }
      : null;

  return (
    <Sheet open={!!user} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl overflow-y-auto p-6 space-y-5"
      >
        <SheetHeader className="pr-8">
          <SheetTitle className="text-base font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>{user.fullName}</span>
          </SheetTitle>
          <SheetDescription className="text-xs">
            {meta.label} · {user.email}
          </SheetDescription>
        </SheetHeader>

        {/* 2 Tab gọn */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-muted text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className={`py-2 rounded-xl transition-all cursor-pointer ${
              activeTab === "profile"
                ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                : "text-zinc-500 dark:text-muted-foreground"
            }`}
          >
            Hồ sơ &amp; Lịch sử
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("rbac")}
            className={`py-2 rounded-xl transition-all cursor-pointer ${
              activeTab === "rbac"
                ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                : "text-zinc-500 dark:text-muted-foreground"
            }`}
          >
            Quyền hạn RBAC ({meta.shortCode})
          </button>
        </div>

        {activeTab === "profile" ? (
          <div className="space-y-4 text-xs">
            {/* Banner Khóa tài khoản nếu đang khóa */}
            {user.status === "locked" && (
              <div className="p-3.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Lock className="w-4 h-4" />
                  <span>Tài khoản đang bị khóa đăng nhập</span>
                </div>
                {user.lockedReason && (
                  <p className="text-[11px]">Lý do: {user.lockedReason}</p>
                )}
                {user.lockedBy && (
                  <p className="text-[10px] opacity-80">
                    Thực hiện bởi {user.lockedBy}
                    {user.lockedAt ? ` · ${user.lockedAt.slice(0, 16).replace("T", " ")}` : ""}
                  </p>
                )}
              </div>
            )}

            {/* Thông tin định danh */}
            <div className="p-4 rounded-2xl border border-border bg-muted/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Mã tài khoản</span>
                <span className="font-mono font-bold">{user.id}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" /> Email
                </span>
                <span className="font-semibold">{user.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" /> Số điện thoại
                </span>
                <span className="font-mono font-semibold">
                  {user.phone || "Chưa cập nhật"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Ngày tạo</span>
                <span className="font-mono">{formatDateDdMmYyyy(user.createdAt)}</span>
              </div>

              {user.role === "vet" && (
                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Số CCHN Thú y</span>
                    <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                      {user.licenseNumber || "Đã xác minh thủ công"}
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    ✓ Đã xác minh bằng cấp &amp; CCHN thủ công ngoài hệ thống
                  </div>
                </div>
              )}

              {user.role === "supplier" && (
                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" /> Mã NCC
                    </span>
                    <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                      {user.supplierCode || user.id.toUpperCase()}
                    </span>
                  </div>
                  {user.supplyCategory && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground shrink-0">Nhóm hàng</span>
                      <span className="font-semibold text-right">
                        {user.supplyCategory}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Lead time giao hàng</span>
                    <span className="font-mono font-semibold">
                      {user.leadTimeDays ?? 3} ngày
                    </span>
                  </div>
                </div>
              )}

              {user.specialty && (
                <div className="pt-2 border-t border-border/60">
                  <span className="text-muted-foreground block mb-0.5">
                    Chuyên môn / Phạm vi
                  </span>
                  <span className="font-semibold text-foreground">{user.specialty}</span>
                </div>
              )}
            </div>

            {deepLink && (
              <Link
                href={deepLink.href}
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-[#6B1F2E]/10 hover:bg-[#6B1F2E]/20 dark:bg-[#FF7F6B]/15 dark:hover:bg-[#FF7F6B]/25 text-[#6B1F2E] dark:text-[#FF7F6B] font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>{deepLink.label}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}

            {/* 5 vết Audit gần nhất của tài khoản */}
            <div className="space-y-2 pt-2">
              <h4 className="font-bold text-foreground">
                Lịch sử thao tác gần nhất ({userLogs.length})
              </h4>
              {userLogs.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-border text-center text-muted-foreground">
                  Chưa có biến động Audit Log nào ghi nhận trên tài khoản này.
                </div>
              ) : (
                userLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl border border-border bg-muted/20 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground">
                        {log.actionLabel}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                        {formatDateTimeDdMmYyyy(log.createdAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground break-words">
                      {log.beforeState} → {log.afterState}
                    </div>
                    {log.reason && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">
                        Lý do: {log.reason}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl border border-[#6B1F2E]/20 dark:border-[#FF7F6B]/25 bg-[#6B1F2E]/5 dark:bg-[#FF7F6B]/10 space-y-1">
              <div className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                Ranh giới quyền trọng yếu — {meta.label}
              </div>
              <p className="text-[11px] text-foreground/85 leading-relaxed">
                {meta.boundarySummary}
              </p>
            </div>

            <div className="space-y-2.5">
              {meta.permissions.map((perm) => {
                const badge = PERM_BADGE[perm.level];
                const Icon = badge.Icon;
                return (
                  <div
                    key={`${perm.module}-${perm.capability}`}
                    className="p-3 rounded-2xl border border-border bg-muted/20 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground">{perm.module}</span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}
                      >
                        <Icon className="w-3 h-3" />
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-foreground/90">{perm.capability}</div>
                    {perm.note && (
                      <div className="text-[11px] text-muted-foreground italic">
                        Lưu ý: {perm.note}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
