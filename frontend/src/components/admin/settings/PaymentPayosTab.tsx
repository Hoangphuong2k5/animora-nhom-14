"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  batchUpdateAdminSettingsApi,
  testAdminPayosHealthApi,
} from "@/services/animora/adminApi";
import {
  SYSTEM_SETTINGS_SYNC_EVENT,
  formatTransferContentPreview,
  validatePaymentGatewaySettings,
  type PaymentGatewaySettings,
  type SystemSettingsSnapshot,
} from "@/policies/systemSettingsPolicy";

interface PaymentPayosTabProps {
  settings: SystemSettingsSnapshot;
  actorName?: string;
  onSaved: (next: SystemSettingsSnapshot) => void;
}

const BANK_OPTIONS: ReadonlyArray<{ code: string; name: string }> = [
  { code: "MB", name: "MB Bank (Ngân hàng Quân đội)" },
  { code: "VCB", name: "Vietcombank (Ngoại thương Việt Nam)" },
  { code: "TCB", name: "Techcombank (Kỹ thương Việt Nam)" },
  { code: "ACB", name: "ACB (Ngân hàng Á Châu)" },
  { code: "BIDV", name: "BIDV (Đầu tư & Phát triển VN)" },
  { code: "TPB", name: "TPBank (Ngân hàng Tiên Phong)" },
  { code: "VPB", name: "VPBank (Việt Nam Thịnh Vượng)" },
];

const PAYMENT_REASON_PRESETS = [
  "Cập nhật tài khoản ngân hàng nhận chuyển khoản phòng khám",
  "Chuyển đổi cấu hình kênh thanh toán PayOS QR / Chuyển khoản",
  "Chuẩn hóa cú pháp nội dung chuyển khoản đối soát tự động",
];

export function PaymentPayosTab({
  settings,
  actorName = "Quản trị viên (Admin)",
  onSaved,
}: PaymentPayosTabProps) {
  const [draft, setDraft] = useState<PaymentGatewaySettings>(() => ({
    ...settings.payment,
    allowOnlineCashPrepay: false,
  }));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isTestingPayos, setIsTestingPayos] = useState(false);
  const [lastHealthError, setLastHealthError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const accountRef = useRef<HTMLInputElement | null>(null);
  const holderRef = useRef<HTMLInputElement | null>(null);
  const syntaxRef = useRef<HTMLInputElement | null>(null);
  const reasonRef = useRef<HTMLInputElement | null>(null);

  const hasChanges = useMemo(() => {
    const a = settings.payment;
    return (
      draft.payosQrEnabled !== a.payosQrEnabled ||
      draft.bankTransferEnabled !== a.bankTransferEnabled ||
      draft.counterCashCodEnabled !== a.counterCashCodEnabled ||
      draft.bankCode !== a.bankCode ||
      draft.bankName !== a.bankName ||
      draft.accountNumber.trim() !== a.accountNumber.trim() ||
      draft.accountHolder.trim() !== a.accountHolder.trim() ||
      draft.transferSyntax.trim() !== a.transferSyntax.trim() ||
      draft.payosEnvironment !== a.payosEnvironment
    );
  }, [draft, settings.payment]);

  const previewBookingTransfer = useMemo(
    () => formatTransferContentPreview(draft.transferSyntax, "DL-2026-0102"),
    [draft.transferSyntax]
  );

  const previewShopTransfer = useMemo(
    () => formatTransferContentPreview(draft.transferSyntax, "ORD-2026-8841"),
    [draft.transferSyntax]
  );

  const handleToggleOnlineMethod = (
    key: "payosQrEnabled" | "bankTransferEnabled",
    nextChecked: boolean
  ) => {
    const otherKey =
      key === "payosQrEnabled" ? "bankTransferEnabled" : "payosQrEnabled";
    if (!nextChecked && !draft[otherKey]) {
      toast.error(
        "Không thể tắt đồng thời cả PayOS QR và Chuyển khoản ngân hàng — bắt buộc duy trì tối thiểu 1 kênh trả trước Online."
      );
      return;
    }
    setDraft((prev) => ({ ...prev, [key]: nextChecked }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.payosQrEnabled;
      return next;
    });
  };

  const handleTestPayosConnection = async () => {
    setIsTestingPayos(true);
    const checkedAt = new Date().toISOString();

    if (!draft.payosQrEnabled) {
      const msg =
        "Kênh PayOS QR đang tạm tắt — hệ thống tự chuyển sang Chuyển khoản ngân hàng cho đơn Trả trước Online.";
      setLastHealthError(null);
      setDraft((prev) => ({
        ...prev,
        payosConnectionStatus: "degraded",
        payosLastCheckedAt: checkedAt,
        payosLastLatencyMs: 0,
      }));
      setIsTestingPayos(false);
      toast.warning(msg);
      return;
    }

    try {
      const health = await testAdminPayosHealthApi();
      setDraft((prev) => ({
        ...prev,
        payosConnectionStatus: health.ok ? "connected" : "degraded",
        payosLastCheckedAt: health.checkedAt || checkedAt,
        payosLastLatencyMs: health.latencyMs,
      }));

      if (health.ok) {
        setLastHealthError(null);
        toast.success(health.message);
      } else {
        setLastHealthError(health.message);
        toast.error(health.message);
      }
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : "Không thể kết nối máy chủ Backend để kiểm tra PayOS.";
      setLastHealthError(errMsg);
      setDraft((prev) => ({
        ...prev,
        payosConnectionStatus: "degraded",
        payosLastCheckedAt: checkedAt,
      }));
      toast.error(errMsg);
    } finally {
      setIsTestingPayos(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!hasChanges) {
      toast.info("Chưa có thay đổi nào ở cấu hình Thanh toán & PayOS.");
      return;
    }

    const normalizedDraft: PaymentGatewaySettings = {
      ...draft,
      allowOnlineCashPrepay: false,
      accountNumber: draft.accountNumber.replace(/\s+/g, ""),
      accountHolder: draft.accountHolder.trim().toUpperCase(),
      transferSyntax: draft.transferSyntax.trim(),
    };

    const validation = validatePaymentGatewaySettings(normalizedDraft);
    if (!validation.valid) {
      setErrors(validation.errors);
      if (validation.firstErrorField === "accountNumber") accountRef.current?.focus();
      if (validation.firstErrorField === "accountHolder") holderRef.current?.focus();
      if (validation.firstErrorField === "transferSyntax") syntaxRef.current?.focus();
      toast.error(validation.firstErrorMessage || "Thông tin thanh toán chưa hợp lệ.");
      return;
    }

    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      setErrors({
        reason: "Vui lòng nhập lý do cập nhật cấu hình thanh toán (tối thiểu 5 ký tự).",
      });
      reasonRef.current?.focus();
      toast.error("Bắt buộc nhập lý do tối thiểu 5 ký tự để ghi Audit Log.");
      return;
    }

    setSaving(true);
    try {
      const prev = settings.payment;
      const changedItems: Array<{
        settingKey: string;
        settingValue: string;
        description: string;
      }> = [];

      if (normalizedDraft.payosQrEnabled !== prev.payosQrEnabled) {
        changedItems.push({
          settingKey: "payment.payos_qr_enabled",
          settingValue: String(normalizedDraft.payosQrEnabled),
          description: "Bật/tắt kênh thanh toán PayOS VietQR",
        });
      }
      if (normalizedDraft.bankTransferEnabled !== prev.bankTransferEnabled) {
        changedItems.push({
          settingKey: "payment.bank_transfer_enabled",
          settingValue: String(normalizedDraft.bankTransferEnabled),
          description: "Bật/tắt kênh Chuyển khoản ngân hàng",
        });
      }
      if (normalizedDraft.counterCashCodEnabled !== prev.counterCashCodEnabled) {
        changedItems.push({
          settingKey: "payment.counter_cash_cod_enabled",
          settingValue: String(normalizedDraft.counterCashCodEnabled),
          description: "Bật/tắt thanh toán Tiền mặt tại quầy / COD",
        });
      }
      if (normalizedDraft.bankCode !== prev.bankCode) {
        changedItems.push({
          settingKey: "payment.bank_code",
          settingValue: normalizedDraft.bankCode,
          description: "Mã ngân hàng nhận chuyển khoản",
        });
      }
      if (normalizedDraft.bankName !== prev.bankName) {
        changedItems.push({
          settingKey: "payment.bank_name",
          settingValue: normalizedDraft.bankName,
          description: "Tên ngân hàng nhận chuyển khoản",
        });
      }
      if (normalizedDraft.accountNumber !== prev.accountNumber.replace(/\s+/g, "")) {
        changedItems.push({
          settingKey: "payment.account_number",
          settingValue: normalizedDraft.accountNumber,
          description: "Số tài khoản ngân hàng nhận thanh toán",
        });
      }
      if (normalizedDraft.accountHolder !== prev.accountHolder.trim().toUpperCase()) {
        changedItems.push({
          settingKey: "payment.account_holder",
          settingValue: normalizedDraft.accountHolder,
          description: "Tên chủ tài khoản nhận thanh toán",
        });
      }
      if (normalizedDraft.transferSyntax !== prev.transferSyntax.trim()) {
        changedItems.push({
          settingKey: "payment.transfer_syntax",
          settingValue: normalizedDraft.transferSyntax,
          description: "Mẫu cú pháp nội dung chuyển khoản đối soát",
        });
      }
      if (normalizedDraft.payosEnvironment !== prev.payosEnvironment) {
        changedItems.push({
          settingKey: "payment.payos_environment",
          settingValue: normalizedDraft.payosEnvironment,
          description: "Môi trường vận hành cổng PayOS (sandbox | live)",
        });
      }

      if (changedItems.length === 0) {
        toast.info("Chưa có thay đổi nào ở cấu hình Thanh toán & PayOS.");
        return;
      }

      await batchUpdateAdminSettingsApi({
        items: changedItems,
        reason: cleanReason,
      });

      const nowIso = new Date().toISOString();
      const nextSnapshot: SystemSettingsSnapshot = {
        ...settings,
        payment: normalizedDraft,
        updatedAt: nowIso,
        updatedBy: actorName,
      };
      window.dispatchEvent(new Event(SYSTEM_SETTINGS_SYNC_EVENT));
      setDraft(normalizedDraft);
      setReason("");
      setErrors({});
      onSaved(nextSnapshot);
      toast.success("Đã lưu cấu hình Thanh toán & PayOS và ghi Audit Log!");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể lưu cấu hình Thanh toán & PayOS lên máy chủ."
      );
    } finally {
      setSaving(false);
    }
  };

  const bankItemsMap = useMemo(
    () => Object.fromEntries(BANK_OPTIONS.map((b) => [b.code, b.name])),
    []
  );

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* 1. 3 Phương thức thanh toán chuẩn + Khóa cứng quy tắc */}
      <section className="p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
              <span>3 Phương Thức Thanh Toán Chuẩn Toàn Hệ Thống</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Đồng bộ cho Đặt lịch Online, Thanh toán Cửa hàng (Shop) và Thu tiền tại Quầy Lễ tân.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 text-[11px] font-bold">
            <Lock className="w-3.5 h-3.5" />
            Khóa cứng: Không hỗ trợ tiền mặt nộp trước Online
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* PayOS QR */}
          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/25 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-xs text-zinc-900 dark:text-foreground">
                    PayOS QR (Tức thì)
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Online Trả trước &amp; Quầy LT
                  </div>
                </div>
              </div>
              <Switch
                checked={draft.payosQrEnabled}
                onCheckedChange={(checked) =>
                  handleToggleOnlineMethod("payosQrEnabled", checked)
                }
              />
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-muted-foreground leading-relaxed">
              Quét mã QR xác nhận thanh toán tự động qua cổng PayOS; giữ chỗ theo thời lượng đã cấu hình.
            </p>
          </div>

          {/* Chuyển khoản ngân hàng */}
          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/25 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-xs text-zinc-900 dark:text-foreground">
                    Chuyển khoản ngân hàng
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Online Trả trước · Shop · Quầy LT
                  </div>
                </div>
              </div>
              <Switch
                checked={draft.bankTransferEnabled}
                onCheckedChange={(checked) =>
                  handleToggleOnlineMethod("bankTransferEnabled", checked)
                }
              />
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-muted-foreground leading-relaxed">
              Hiển thị trực tiếp thông tin tài khoản nhận tiền và cú pháp đối soát chuẩn ở Checkout &amp; Quầy.
            </p>
          </div>

          {/* Tiền mặt / COD */}
          <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/25 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-xs text-zinc-900 dark:text-foreground">
                    Tiền mặt tại quầy / COD
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Trả sau tại quầy &amp; Shop COD
                  </div>
                </div>
              </div>
              <Switch
                checked={draft.counterCashCodEnabled}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    counterCashCodEnabled: checked,
                  }))
                }
              />
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-muted-foreground leading-relaxed">
              Tự động ẩn với khách bị khóa Trả sau hoặc dịch vụ cấu hình bắt buộc Trả trước Online.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Tài khoản nhận Chuyển khoản & Trạng thái kết nối PayOS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Cột trái (7/12): Tài khoản nhận chuyển khoản */}
        <section className="xl:col-span-7 p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-foreground">
              Tài Khoản Nhận Chuyển Khoản &amp; Đối Soát Thanh Toán
            </h3>
            <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
              Đồng bộ live sang Bước 3 Đặt lịch Online, Checkout Cửa hàng và hóa đơn Quầy Lễ tân.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="sm:col-span-2">
              <label className="font-semibold text-zinc-500 block mb-1">
                Ngân hàng thụ hưởng *
              </label>
              <Select
                value={draft.bankCode}
                onValueChange={(code) => {
                  const found = BANK_OPTIONS.find((b) => b.code === code);
                  if (found) {
                    setDraft((prev) => ({
                      ...prev,
                      bankCode: found.code,
                      bankName: found.name,
                    }));
                  }
                }}
                items={bankItemsMap}
              >
                <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BANK_OPTIONS.map((bank) => (
                    <SelectItem key={bank.code} value={bank.code} className="text-xs">
                      {bank.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Số tài khoản *
              </label>
              <input
                ref={accountRef}
                type="text"
                value={draft.accountNumber}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, accountNumber: e.target.value }));
                  if (errors.accountNumber) {
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.accountNumber;
                      return next;
                    });
                  }
                }}
                placeholder="VD: 0337203332"
                className={`w-full h-10 rounded-xl bg-zinc-50 dark:bg-muted border px-3 font-bold tabular-nums ${
                  errors.accountNumber
                    ? "border-rose-500"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
              {errors.accountNumber && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                  {errors.accountNumber}
                </p>
              )}
            </div>

            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Tên chủ tài khoản (IN HOA không dấu) *
              </label>
              <input
                ref={holderRef}
                type="text"
                value={draft.accountHolder}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, accountHolder: e.target.value }));
                  if (errors.accountHolder) {
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.accountHolder;
                      return next;
                    });
                  }
                }}
                onBlur={() =>
                  setDraft((prev) => ({
                    ...prev,
                    accountHolder: prev.accountHolder.trim().toUpperCase(),
                  }))
                }
                placeholder="VD: CONG TY TNHH THU Y ANIMORA"
                className={`w-full h-10 rounded-xl bg-zinc-50 dark:bg-muted border px-3 font-bold uppercase ${
                  errors.accountHolder
                    ? "border-rose-500"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
              {errors.accountHolder && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                  {errors.accountHolder}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="font-semibold text-zinc-500 block mb-1">
                Mẫu nội dung chuyển khoản (dùng <code className="font-mono">{"{CODE}"}</code> cho mã lịch/đơn) *
              </label>
              <input
                ref={syntaxRef}
                type="text"
                value={draft.transferSyntax}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, transferSyntax: e.target.value }));
                  if (errors.transferSyntax) {
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.transferSyntax;
                      return next;
                    });
                  }
                }}
                placeholder="VD: ANIMORA {CODE}"
                className={`w-full h-10 rounded-xl bg-zinc-50 dark:bg-muted border px-3 font-bold font-mono ${
                  errors.transferSyntax
                    ? "border-rose-500"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
              {errors.transferSyntax && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                  {errors.transferSyntax}
                </p>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FBF6F7] dark:bg-muted/40 border border-[#EAD6DA] dark:border-border text-xs space-y-1.5">
            <div className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
              Xem trước hiển thị cho Khách hàng &amp; Lễ tân
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-zinc-500">Đặt lịch dịch vụ: </span>
                <code className="font-bold text-zinc-900 dark:text-foreground">
                  {previewBookingTransfer}
                </code>
              </div>
              <div>
                <span className="text-zinc-500">Đơn hàng Shop: </span>
                <code className="font-bold text-zinc-900 dark:text-foreground">
                  {previewShopTransfer}
                </code>
              </div>
            </div>
          </div>
        </section>

        {/* Cột phải (5/12): Trạng thái kết nối PayOS (Che mask an toàn) */}
        <section className="xl:col-span-5 p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Cổng PayOS &amp; Webhook</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-muted-foreground mt-0.5">
                Giám sát kết nối an toàn — không lưu khóa bí mật trên trình duyệt.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${
                lastHealthError
                  ? "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                  : draft.payosConnectionStatus === "connected"
                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              }`}
            >
              {lastHealthError ? (
                <AlertCircle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              {lastHealthError
                ? "Lỗi xác thực PayOS"
                : draft.payosConnectionStatus === "connected"
                ? "Kết nối ổn định"
                : "Đang tạm ngắt"}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-zinc-500 block mb-1">
                Môi trường vận hành PayOS
              </label>
              <Select
                value={draft.payosEnvironment}
                onValueChange={(val) => {
                  if (val === "sandbox" || val === "live") {
                    setDraft((prev) => ({ ...prev, payosEnvironment: val }));
                  }
                }}
                items={{
                  sandbox: "Sandbox (Kiểm thử & Demo)",
                  live: "Live (Thanh toán thực tế)",
                }}
              >
                <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sandbox" className="text-xs">
                    Sandbox (Kiểm thử &amp; Demo)
                  </SelectItem>
                  <SelectItem value="live" className="text-xs">
                    Live (Thanh toán thực tế)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/70 dark:border-border space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">Client ID (che mask):</span>
                <code className="font-mono font-bold text-zinc-900 dark:text-foreground">
                  {draft.payosClientIdMasked}
                </code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">Webhook Endpoint:</span>
                <code className="font-mono text-[11px] font-semibold text-zinc-700 dark:text-foreground truncate max-w-[200px]">
                  {draft.payosWebhookUrl}
                </code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">Kiểm tra gần nhất:</span>
                <span className="font-semibold text-zinc-700 dark:text-foreground tabular-nums">
                  {draft.payosLastLatencyMs > 0
                    ? `${draft.payosLastLatencyMs}ms`
                    : "Chưa đo"}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl border border-indigo-500/20 bg-indigo-500/5 text-[11px] text-zinc-600 dark:text-muted-foreground flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <span>
                <strong>Bảo mật:</strong> API Key &amp; Checksum Key được lưu độc lập tại máy chủ Backend (<code>.env</code>), tuyệt đối không hiển thị hoặc xuất ra Audit Log / CSV.
              </span>
            </div>

            {lastHealthError && (
              <div className="p-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-[11px] font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{lastHealthError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleTestPayosConnection}
              disabled={isTestingPayos}
              className="w-full h-10 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 hover:bg-zinc-100 dark:bg-muted dark:hover:bg-muted/80 font-bold text-xs text-zinc-800 dark:text-foreground inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${isTestingPayos ? "animate-spin" : ""}`}
              />
              <span>
                {isTestingPayos
                  ? "Đang kiểm tra kết nối PayOS..."
                  : "Kiểm tra kết nối PayOS & Checksum"}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Lý do bắt buộc & Lưu */}
      <div className="p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-3">
        <label
          htmlFor="payment-change-reason"
          className="text-xs font-bold text-zinc-700 dark:text-foreground block"
        >
          Lý do cập nhật cấu hình thanh toán (bắt buộc ≥ 5 ký tự để ghi Audit Log) *
        </label>

        <div className="flex flex-wrap gap-1.5">
          {PAYMENT_REASON_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setReason(preset);
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.reason;
                  return next;
                });
              }}
              className="px-2.5 py-1 rounded-full bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 text-[11px] font-medium text-zinc-700 dark:text-muted-foreground cursor-pointer transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            ref={reasonRef}
            id="payment-change-reason"
            type="text"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (errors.reason) {
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.reason;
                  return next;
                });
              }
            }}
            placeholder="Nhập lý do thay đổi thông tin thanh toán / PayOS..."
            className={`flex-1 h-10 rounded-xl bg-zinc-50 dark:bg-muted border px-3.5 text-xs ${
              errors.reason
                ? "border-rose-500"
                : "border-zinc-200 dark:border-border"
            }`}
          />
          <button
            type="submit"
            disabled={!hasChanges}
            className="h-10 px-5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>Lưu cấu hình Thanh toán</span>
          </button>
        </div>

        {errors.reason && (
          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {errors.reason}
          </p>
        )}
      </div>
    </form>
  );
}
