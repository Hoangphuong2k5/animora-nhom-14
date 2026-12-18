"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  Shield,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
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
import {
  ROLE_META_V15,
  generateRandomTempPassword,
  type SystemRole,
  type SystemUserAccount,
} from "@/policies/userAccountPolicy";

function getLockModalDescription(target: SystemUserAccount | null): string {
  if (!target) return "";
  if (target.status === "locked") {
    return target.role === "user"
      ? "Khôi phục quyền đăng nhập cho tài khoản khách hàng, đồng bộ mở khóa sang hồ sơ Khách hàng và lưu Audit Log."
      : "Khôi phục quyền đăng nhập cho tài khoản và lưu Audit Log hệ thống.";
  }
  if (target.role === "user") {
    return "Tài khoản khách hàng sẽ bị chặn đăng nhập ngay lập tức và đồng bộ trạng thái 2 chiều sang hồ sơ Khách hàng.";
  }
  if (target.role === "supplier") {
    return "Tài khoản Nhà cung cấp sẽ bị chặn đăng nhập Cổng NCC ngay lập tức và lưu Audit Log hệ thống.";
  }
  return "Tài khoản nhân sự sẽ bị chặn đăng nhập ngay lập tức và lưu Audit Log hệ thống.";
}

function getLockReasonPresets(target: SystemUserAccount | null): string[] {
  if (!target) return [];
  if (target.status === "locked") {
    return target.role === "user"
      ? [
          "Khách hàng đã xác minh danh tính yêu cầu mở khóa",
          "Hoàn tất rà soát, mở khóa tài khoản hoạt động trở lại",
        ]
      : [
          "Hoàn tất xác minh, mở khóa tài khoản hoạt động trở lại",
          "Nhân sự / Đối tác tiếp tục công tác trở lại",
        ];
  }
  if (target.role === "user") {
    return [
      "Khách hàng yêu cầu tạm khóa tài khoản",
      "Vi phạm chính sách sử dụng / nghi ngờ gian lận",
    ];
  }
  if (target.role === "supplier") {
    return [
      "Tạm ngừng hợp tác cung ứng với Nhà cung cấp",
      "Vi phạm điều khoản cung ứng / chờ rà soát đối tác",
    ];
  }
  return [
    "Nhân sự nghỉ việc / tạm dừng công tác",
    "Vi phạm quy định vận hành / bảo mật nội bộ",
  ];
}

const ROLE_REASON_PRESETS = [
  "Điều chuyển vị trí công tác theo quyết định Quản lý",
  "Khắc phục sai sót phân quyền ban đầu",
];

const RESET_PWD_PRESETS = [
  "Người dùng quên mật khẩu và yêu cầu Admin hỗ trợ",
  "Đặt lại mật khẩu định kỳ sau khi xác minh danh tính",
];

interface AccountActionModalsProps {
  lockTarget: SystemUserAccount | null;
  onCloseLock: () => void;
  onConfirmLock: (
    target: SystemUserAccount,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };

  roleTarget: SystemUserAccount | null;
  onCloseRole: () => void;
  onConfirmRole: (
    target: SystemUserAccount,
    newRole: SystemRole,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };

  resetTarget: SystemUserAccount | null;
  onCloseReset: () => void;
  onConfirmReset: (
    target: SystemUserAccount,
    newPassword: string,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
}

/**
 * BR-USR-04, BR-USR-05, BR-USR-06:
 * 3 Modal xác nhận có Guard 2 lớp & bắt buộc Lý do ≥ 5 ký tự để ghi Audit Log bất biến.
 */
export function AccountActionModals({
  lockTarget,
  onCloseLock,
  onConfirmLock,
  roleTarget,
  onCloseRole,
  onConfirmRole,
  resetTarget,
  onCloseReset,
  onConfirmReset,
}: AccountActionModalsProps) {
  const [lockReason, setLockReason] = useState("");
  const [lockError, setLockError] = useState<string | null>(null);
  const lockInputRef = useRef<HTMLTextAreaElement>(null);

  const [selectedRole, setSelectedRole] = useState<SystemRole>("care_staff");
  const [roleReason, setRoleReason] = useState("");
  const [roleError, setRoleError] = useState<string | null>(null);
  const roleInputRef = useRef<HTMLTextAreaElement>(null);

  const [tempPassword, setTempPassword] = useState("animora2026");
  const [resetReason, setResetReason] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const resetInputRef = useRef<HTMLTextAreaElement>(null);

  const effectiveSelectedRole: SystemRole =
    roleTarget && selectedRole === roleTarget.role
      ? roleTarget.role === "care_staff"
        ? "receptionist"
        : "care_staff"
      : selectedRole;

  const handleLockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockTarget) return;
    const res = await onConfirmLock(lockTarget, lockReason);
    if (!res.ok) {
      setLockError(res.error || "Không thể thực hiện thao tác.");
      lockInputRef.current?.focus();
      return;
    }
    setLockReason("");
    setLockError(null);
    onCloseLock();
  };

  const handleRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTarget) return;
    const res = await onConfirmRole(roleTarget, effectiveSelectedRole, roleReason);
    if (!res.ok) {
      setRoleError(res.error || "Không thể thay đổi vai trò.");
      roleInputRef.current?.focus();
      return;
    }
    setRoleReason("");
    setRoleError(null);
    onCloseRole();
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const res = await onConfirmReset(resetTarget, tempPassword, resetReason);
    if (!res.ok) {
      setResetError(res.error || "Không thể đặt lại mật khẩu.");
      resetInputRef.current?.focus();
      return;
    }
    setResetReason("");
    setResetError(null);
    setTempPassword(generateRandomTempPassword(8));
    onCloseReset();
  };

  return (
    <>
      {/* 1. MODAL KHÓA / MỞ KHÓA TÀI KHOẢN */}
      <Dialog
        open={!!lockTarget}
        onOpenChange={(open) => {
          if (!open) {
            setLockReason("");
            setLockError(null);
            onCloseLock();
          }
        }}
      >
        <DialogContent className="max-w-md p-6 bg-white dark:bg-card border-border rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-heading font-extrabold flex items-center gap-2">
              {lockTarget?.status === "active" ? (
                <Lock className="w-5 h-5 text-rose-500" />
              ) : (
                <Unlock className="w-5 h-5 text-emerald-500" />
              )}
              <span>
                {lockTarget?.status === "active"
                  ? "Xác Nhận Khóa Tài Khoản"
                  : "Xác Nhận Mở Khóa Tài Khoản"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500">
              {getLockModalDescription(lockTarget)}
            </DialogDescription>
          </DialogHeader>

          {lockTarget && (
            <form onSubmit={handleLockSubmit} className="space-y-3.5 pt-1">
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border text-xs">
                <div className="font-bold text-zinc-900 dark:text-foreground">
                  {lockTarget.fullName}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {lockTarget.email} · {ROLE_META_V15[lockTarget.role].label}
                </div>
              </div>

              {lockError && (
                <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{lockError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                  Lý do bắt buộc (≥ 5 ký tự) <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {getLockReasonPresets(lockTarget).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setLockReason(preset);
                        setLockError(null);
                      }}
                      className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-muted hover:bg-zinc-200 dark:hover:bg-muted/80 text-[10px] font-semibold text-zinc-700 dark:text-muted-foreground cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  ref={lockInputRef}
                  rows={3}
                  value={lockReason}
                  onChange={(e) => {
                    setLockReason(e.target.value);
                    setLockError(null);
                  }}
                  placeholder="Nhập rõ lý do khóa/mở khóa để ghi Audit Log bất biến..."
                  className={`w-full px-3 py-2 rounded-xl text-xs border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 ${
                    lockError
                      ? "border-rose-500 ring-2 ring-rose-500/20"
                      : "border-zinc-200 dark:border-border focus:ring-[#FF7F6B]"
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseLock}
                  className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-foreground cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                    lockTarget.status === "active"
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {lockTarget.status === "active"
                    ? "Xác nhận Khóa"
                    : "Xác nhận Mở khóa"}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* 2. MODAL ĐỔI VAI TRÒ AN TOÀN */}
      <Dialog
        open={!!roleTarget}
        onOpenChange={(open) => {
          if (!open) {
            setRoleReason("");
            setRoleError(null);
            onCloseRole();
          }
        }}
      >
        <DialogContent className="max-w-md p-6 bg-white dark:bg-card border-border rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-heading font-extrabold flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>Thay Đổi Phân Quyền Vai Trò</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500">
              Áp dụng Guard 2 lớp: chặn leo thang quyền lên Admin/BS (BS cần xác minh CCHN thủ công) và chặn đổi khi có lịch hẹn/PO mở.
            </DialogDescription>
          </DialogHeader>

          {roleTarget && (
            <form onSubmit={handleRoleSubmit} className="space-y-3.5 pt-1">
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border text-xs">
                <div className="font-bold text-zinc-900 dark:text-foreground">
                  {roleTarget.fullName}
                </div>
                <div className="text-[11px] text-zinc-500">
                  Hiện tại: <strong>{ROLE_META_V15[roleTarget.role].label}</strong>
                </div>
              </div>

              {roleError && (
                <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{roleError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                  Vai trò mới
                </label>
                <Select
                  value={effectiveSelectedRole}
                  onValueChange={(val) => {
                    if (val) {
                      setSelectedRole(val as SystemRole);
                      setRoleError(null);
                    }
                  }}
                  items={Object.fromEntries(
                    (
                      ["care_staff", "receptionist", "manager", "supplier", "vet"] as SystemRole[]
                    ).map((r) => [r, ROLE_META_V15[r].label])
                  )}
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      ["care_staff", "receptionist", "manager", "supplier", "vet"] as SystemRole[]
                    )
                      .filter((r) => r !== roleTarget.role)
                      .map((r) => (
                        <SelectItem key={r} value={r} className="text-xs">
                          {ROLE_META_V15[r].label}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                  Lý do đổi vai trò (≥ 5 ký tự) <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {ROLE_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setRoleReason(preset);
                        setRoleError(null);
                      }}
                      className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-muted hover:bg-zinc-200 dark:hover:bg-muted/80 text-[10px] font-semibold text-zinc-700 dark:text-muted-foreground cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  ref={roleInputRef}
                  rows={2}
                  value={roleReason}
                  onChange={(e) => {
                    setRoleReason(e.target.value);
                    setRoleError(null);
                  }}
                  placeholder="Nhập lý do phân quyền mới để lưu Audit Log..."
                  className={`w-full px-3 py-2 rounded-xl text-xs border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 ${
                    roleError
                      ? "border-rose-500 ring-2 ring-rose-500/20"
                      : "border-zinc-200 dark:border-border focus:ring-[#FF7F6B]"
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseRole}
                  className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-foreground cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold cursor-pointer"
                >
                  Lưu thay đổi vai trò
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* 3. MODAL ĐẶT LẠI MẬT KHẨU AN TOÀN */}
      <Dialog
        open={!!resetTarget}
        onOpenChange={(open) => {
          if (!open) {
            setResetReason("");
            setResetError(null);
            onCloseReset();
          }
        }}
      >
        <DialogContent className="max-w-md p-6 bg-white dark:bg-card border-border rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-heading font-extrabold flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-amber-500" />
              <span>Đặt Lại Mật Khẩu Tài Khoản</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500">
              Cập nhật mật khẩu tạm mới (nếu là TK Web) và ghi Audit Log an toàn (không lưu mật khẩu plaintext vào nhật ký).
            </DialogDescription>
          </DialogHeader>

          {resetTarget && (
            <form onSubmit={handleResetSubmit} className="space-y-3.5 pt-1">
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border text-xs">
                <div className="font-bold text-zinc-900 dark:text-foreground">
                  {resetTarget.fullName}
                </div>
                <div className="text-[11px] text-zinc-500">{resetTarget.email}</div>
              </div>

              {resetError && (
                <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                  {resetError}
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                  Mật khẩu tạm mới (≥ 6 ký tự)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
                  />
                  <button
                    type="button"
                    title="Tạo mật khẩu ngẫu nhiên 8 ký tự"
                    onClick={() => setTempPassword(generateRandomTempPassword(8))}
                    className="p-2 rounded-xl border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Sao chép mật khẩu"
                    onClick={() => {
                      navigator.clipboard?.writeText(tempPassword);
                      toast.success("Đã sao chép mật khẩu tạm!");
                    }}
                    className="p-2 rounded-xl border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                  Lý do đặt lại mật khẩu (≥ 5 ký tự) <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {RESET_PWD_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setResetReason(preset);
                        setResetError(null);
                      }}
                      className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-muted hover:bg-zinc-200 dark:hover:bg-muted/80 text-[10px] font-semibold text-zinc-700 dark:text-muted-foreground cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  ref={resetInputRef}
                  rows={2}
                  value={resetReason}
                  onChange={(e) => {
                    setResetReason(e.target.value);
                    setResetError(null);
                  }}
                  placeholder="Nhập lý do hỗ trợ đặt lại mật khẩu..."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseReset}
                  className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-foreground cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  Xác nhận Đặt lại
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
