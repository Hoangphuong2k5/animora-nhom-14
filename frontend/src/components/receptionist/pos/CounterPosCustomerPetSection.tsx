"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  PawPrint,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import type { CustomerLockMetadata } from "@/policies/customerPolicy";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ALLOWED_V14_SPECIES,
  type AllowedV14Species,
  type CustomerViolationAssessment,
  getPetWeightBounds,
  isValidVietnamPhone,
  validatePetWeightForSpecies,
  validateWalkInCustomerName,
  validateWalkInCustomerPhone,
  type WalkInCustomerRecord,
  type WalkInPetRecord,
} from "@/data/receptionistOpsData";

interface CounterPosCustomerPetSectionProps {
  customers: WalkInCustomerRecord[];
  selectedCustomer: WalkInCustomerRecord | null;
  customerPets: WalkInPetRecord[];
  selectedPetId: string;
  violationAssessment: CustomerViolationAssessment | null;
  accountLockMeta?: CustomerLockMetadata | null;
  phoneSearch: string;
  newCustomerName: string;
  showQuickPetForm: boolean;
  quickPetName: string;
  quickPetSpecies: AllowedV14Species;
  quickPetWeight: string;
  quickPetAllergies: string;
  onChangePhoneSearch: (value: string) => void;
  onChangeNewCustomerName: (value: string) => void;
  onLookupPhone: () => boolean;
  onCreateWalkInCustomer: () => boolean | Promise<boolean>;
  onSelectCustomer: (customer: WalkInCustomerRecord) => void;
  onSelectPetId: (petId: string) => void;
  onToggleQuickPetForm: () => void;
  onChangeQuickPetName: (value: string) => void;
  onChangeQuickPetSpecies: (value: AllowedV14Species) => void;
  onChangeQuickPetWeight: (value: string) => void;
  onChangeQuickPetAllergies: (value: string) => void;
  onCreateQuickPet: () => void;
}

const CUSTOMERS_PER_PAGE = 6;

export function CounterPosCustomerPetSection({
  customers,
  selectedCustomer,
  customerPets,
  selectedPetId,
  violationAssessment,
  accountLockMeta = null,
  phoneSearch,
  newCustomerName,
  showQuickPetForm,
  quickPetName,
  quickPetSpecies,
  quickPetWeight,
  quickPetAllergies,
  onChangePhoneSearch,
  onChangeNewCustomerName,
  onLookupPhone,
  onCreateWalkInCustomer,
  onSelectCustomer,
  onSelectPetId,
  onToggleQuickPetForm,
  onChangeQuickPetName,
  onChangeQuickPetSpecies,
  onChangeQuickPetWeight,
  onChangeQuickPetAllergies,
  onCreateQuickPet,
}: CounterPosCustomerPetSectionProps) {
  const [showWalkInForm, setShowWalkInForm] = useState(false);
  const [walkInTouched, setWalkInTouched] = useState({
    phone: false,
    name: false,
  });
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);
  const [customerPage, setCustomerPage] = useState(1);
  const walkInPhoneInputRef = useRef<HTMLInputElement>(null);
  const walkInNameInputRef = useRef<HTMLInputElement>(null);
  const quickPetNameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showWalkInForm) {
      walkInPhoneInputRef.current?.focus();
    }
  }, [showWalkInForm]);

  useEffect(() => {
    if (showQuickPetForm) {
      quickPetNameInputRef.current?.focus();
    }
  }, [showQuickPetForm]);

  const walkInPhoneError = useMemo(
    () => validateWalkInCustomerPhone(phoneSearch),
    [phoneSearch]
  );
  const walkInNameError = useMemo(
    () => validateWalkInCustomerName(newCustomerName),
    [newCustomerName]
  );

  // Show error on blur/submit, or immediately when typing out-of-range (>10 digits / non-digits / numbers in name)
  const hasImmediatePhoneViolation =
    Boolean(phoneSearch.trim()) &&
    (/[^\d+\s.\-()]/.test(phoneSearch.trim()) ||
      phoneSearch.replace(/\D/g, "").length > 10);
  const hasImmediateNameViolation =
    Boolean(newCustomerName.trim()) &&
    (/\d/.test(newCustomerName) ||
      !/^[\p{L}\s'.-]+$/u.test(newCustomerName.trim()));

  const visiblePhoneError =
    walkInTouched.phone || hasImmediatePhoneViolation ? walkInPhoneError : null;
  const visibleNameError =
    walkInTouched.name || hasImmediateNameViolation ? walkInNameError : null;

  const openWalkInForm = () => {
    setWalkInTouched({ phone: false, name: false });
    setShowWalkInForm(true);
  };

  const toggleWalkInForm = () => {
    if (showWalkInForm) {
      setShowWalkInForm(false);
      setWalkInTouched({ phone: false, name: false });
    } else {
      openWalkInForm();
    }
  };

  const submitWalkInForm = async () => {
    setWalkInTouched({ phone: true, name: true });
    if (walkInPhoneError) {
      walkInPhoneInputRef.current?.focus();
      return;
    }
    if (walkInNameError) {
      walkInNameInputRef.current?.focus();
      return;
    }
    if (walkInSubmitting) return;
    setWalkInSubmitting(true);
    try {
      const ok = await onCreateWalkInCustomer();
      if (ok) {
        setShowWalkInForm(false);
        setWalkInTouched({ phone: false, name: false });
      }
    } finally {
      setWalkInSubmitting(false);
    }
  };

  const handlePhoneSearchChange = (value: string) => {
    setCustomerPage(1);
    onChangePhoneSearch(value);
  };

  const quickWeightBounds = useMemo(
    () => getPetWeightBounds(quickPetSpecies),
    [quickPetSpecies]
  );
  const quickWeightValidation = useMemo(
    () => validatePetWeightForSpecies(quickPetSpecies, quickPetWeight),
    [quickPetSpecies, quickPetWeight]
  );

  const filteredCustomers = useMemo(() => {
    const q = phoneSearch.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (digits ? c.phone.includes(digits) : c.phone.includes(q))
    );
  }, [customers, phoneSearch]);

  const totalCustomerPages = Math.max(
    1,
    Math.ceil(filteredCustomers.length / CUSTOMERS_PER_PAGE)
  );
  const safeCustomerPage = Math.min(customerPage, totalCustomerPages);

  const visibleCustomers = useMemo(() => {
    const start = (safeCustomerPage - 1) * CUSTOMERS_PER_PAGE;
    return filteredCustomers.slice(start, start + CUSTOMERS_PER_PAGE);
  }, [filteredCustomers, safeCustomerPage]);

  return (
    <div className="space-y-4">
      {/* KHỐI 1: KHÁCH HÀNG TẠI QUẦY */}
      <section className="p-4 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 text-xs font-extrabold inline-flex items-center justify-center">
              1
            </span>
            <h2 className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-foreground">
              Khách Hàng Tại Quầy
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {selectedCustomer && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                <UserCheck className="w-3.5 h-3.5" />
                {selectedCustomer.fullName} •{" "}
                {selectedCustomer.phone ||
                  selectedCustomer.email ||
                  "Chưa cập nhật SĐT"}
              </span>
            )}
            <button
              type="button"
              onClick={toggleWalkInForm}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] hover:bg-[#6B1F2E]/15 inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {showWalkInForm ? (
                <>
                  <X className="w-3.5 h-3.5" /> Đóng form
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" /> Khách vãng lai mới
                </>
              )}
            </button>
          </div>
        </div>

        {showWalkInForm ? (
          /* Form tạo nhanh khách vãng lai (ẩn thanh tìm kiếm & khách gần đây khi đang mở) */
          <div className="p-3.5 rounded-xl bg-[#FBF6F7] dark:bg-muted/50 border border-[#6B1F2E]/20 dark:border-border space-y-2.5 text-xs">
            <div className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
              Tạo hồ sơ khách vãng lai mới (không cần mật khẩu)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
              <div className="sm:col-span-4 space-y-1">
                <input
                  ref={walkInPhoneInputRef}
                  type="tel"
                  inputMode="numeric"
                  value={phoneSearch}
                  onChange={(e) => handlePhoneSearchChange(e.target.value)}
                  onBlur={() =>
                    setWalkInTouched((prev) => ({ ...prev, phone: true }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void submitWalkInForm();
                    }
                  }}
                  aria-invalid={Boolean(visiblePhoneError)}
                  placeholder="SĐT 10 số *"
                  className={`w-full h-9 px-3 rounded-lg border bg-white dark:bg-card outline-none transition-colors ${
                    visiblePhoneError
                      ? "border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
                      : "border-zinc-200 dark:border-border focus:ring-2 focus:ring-[#6B1F2E]/20 dark:focus:ring-[#FF7F6B]/30 focus:border-[#6B1F2E]"
                  }`}
                />
                {visiblePhoneError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 px-1">
                    {visiblePhoneError}
                  </p>
                )}
              </div>
              <div className="sm:col-span-5 space-y-1">
                <input
                  ref={walkInNameInputRef}
                  type="text"
                  maxLength={80}
                  value={newCustomerName}
                  onChange={(e) => onChangeNewCustomerName(e.target.value)}
                  onBlur={() =>
                    setWalkInTouched((prev) => ({ ...prev, name: true }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void submitWalkInForm();
                    }
                  }}
                  aria-invalid={Boolean(visibleNameError)}
                  placeholder="Họ và tên khách hàng *"
                  className={`w-full h-9 px-3 rounded-lg border bg-white dark:bg-card outline-none transition-colors ${
                    visibleNameError
                      ? "border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
                      : "border-zinc-200 dark:border-border focus:ring-2 focus:ring-[#6B1F2E]/20 dark:focus:ring-[#FF7F6B]/30 focus:border-[#6B1F2E]"
                  }`}
                />
                {visibleNameError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 px-1">
                    {visibleNameError}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={walkInSubmitting}
                onClick={() => void submitWalkInForm()}
                className="sm:col-span-3 h-9 px-3 rounded-lg bg-[#6B1F2E] hover:bg-[#8C2B3E] disabled:opacity-60 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {walkInSubmitting ? "Đang lưu..." : "Lưu & Chọn"}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Thanh tra cứu SĐT / tên khách rộng rãi */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={phoneSearch}
                  onChange={(e) => handlePhoneSearchChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const found = onLookupPhone();
                      if (!found && isValidVietnamPhone(phoneSearch)) {
                        openWalkInForm();
                      }
                    }
                  }}
                  placeholder="Gõ SĐT, tên hoặc email khách để tra cứu nhanh (VD: 0915 888 999)..."
                  className="w-full h-10 pl-9 pr-8 rounded-xl text-xs sm:text-sm border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/25 dark:focus:ring-[#FF7F6B]/35 focus:border-[#6B1F2E]"
                />
                {phoneSearch && (
                  <button
                    type="button"
                    onClick={() => handlePhoneSearchChange("")}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  const found = onLookupPhone();
                  if (!found && isValidVietnamPhone(phoneSearch)) {
                    openWalkInForm();
                  }
                }}
                className="px-4 h-10 rounded-xl bg-zinc-900 dark:bg-primary text-white dark:text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 hover:opacity-90 transition-opacity"
              >
                <Search className="w-3.5 h-3.5" />
                Tìm khách
              </button>
            </div>

            {/* Lưới thẻ chọn nhanh khách hàng đều, gọn, dễ quét */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide">
                  Chọn nhanh khách gần đây ({filteredCustomers.length})
                </div>
                {filteredCustomers.length > CUSTOMERS_PER_PAGE && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums mr-0.5">
                      Trang {safeCustomerPage}/{totalCustomerPages}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomerPage(Math.max(1, safeCustomerPage - 1))
                      }
                      disabled={safeCustomerPage <= 1}
                      aria-label="Trang khách hàng trước"
                      className="w-7 h-7 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card text-zinc-700 dark:text-foreground inline-flex items-center justify-center hover:border-[#6B1F2E]/50 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomerPage(
                          Math.min(totalCustomerPages, safeCustomerPage + 1)
                        )
                      }
                      disabled={safeCustomerPage >= totalCustomerPages}
                      aria-label="Trang khách hàng sau"
                      className="w-7 h-7 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card text-zinc-700 dark:text-foreground inline-flex items-center justify-center hover:border-[#6B1F2E]/50 hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {visibleCustomers.length === 0 ? (
                  <div className="sm:col-span-2 lg:col-span-3 p-3 rounded-xl border border-dashed border-zinc-200 dark:border-border text-xs text-zinc-500 text-center">
                    Không tìm thấy khách hàng phù hợp. Bạn có thể bấm{" "}
                    <strong>Khách vãng lai mới</strong> để tạo nhanh hồ sơ.
                  </div>
                ) : (
                  visibleCustomers.map((c) => {
                    const active = selectedCustomer?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectCustomer(c)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          active
                            ? "bg-[#6B1F2E] text-white border-[#6B1F2E] dark:bg-[#FF7F6B] dark:text-zinc-950 dark:border-[#FF7F6B] shadow-xs"
                            : "bg-zinc-50/70 dark:bg-muted/40 text-zinc-800 dark:text-foreground border-zinc-200/80 dark:border-border hover:border-[#6B1F2E]/40 hover:bg-white dark:hover:bg-muted"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">
                            {c.fullName}
                          </div>
                          <div
                            className={`text-[11px] font-mono mt-0.5 truncate ${
                              active
                                ? "opacity-85"
                                : "text-zinc-500 dark:text-zinc-400"
                            }`}
                          >
                            {c.phone || c.email || "Chưa cập nhật SĐT"}
                          </div>
                        </div>
                        {active ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-zinc-200/70 dark:bg-background text-zinc-500 shrink-0">
                            {c.hasWebAccount ? "Web" : "Vãng lai"}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}

        {/* Cảnh báo vi phạm / khóa trả sau */}
        {violationAssessment &&
          (violationAssessment.isPostpaidLocked ||
            violationAssessment.violationCount > 0) && (
            <div
              className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                violationAssessment.isPostpaidLocked
                  ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300"
                  : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300"
              }`}
            >
              {violationAssessment.isPostpaidLocked ? (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>
                {violationAssessment.lockReasonMessage ||
                  violationAssessment.warningMessage}
              </span>
            </div>
          )}

        {/* Cảnh báo tài khoản Web bị Admin khóa */}
        {accountLockMeta?.status === "locked" && (
          <div className="p-2.5 rounded-xl border bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div>
              <span className="font-extrabold">
                Tài khoản Web của khách đang bị Admin khóa
              </span>
              {accountLockMeta.reason && (
                <span> — Lý do: {accountLockMeta.reason}</span>
              )}
              <span className="block text-[11px] opacity-85 mt-0.5">
                Lễ tân không tự kích hoạt lại tài khoản Web; vẫn có thể hỗ trợ
                đặt dịch vụ tại quầy theo quy định.
              </span>
            </div>
          </div>
        )}
      </section>

      {/* KHỐI 2: THÚ CƯNG CỦA KHÁCH */}
      <section className="p-4 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#6B1F2E] text-white dark:bg-[#FF7F6B] dark:text-zinc-950 text-xs font-extrabold inline-flex items-center justify-center">
              2
            </span>
            <h2 className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-foreground">
              Chọn Thú Cưng
            </h2>
          </div>

          <button
            type="button"
            disabled={!selectedCustomer}
            onClick={onToggleQuickPetForm}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B] hover:bg-[#6B1F2E]/15 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
          >
            {showQuickPetForm ? (
              <>
                <X className="w-3.5 h-3.5" /> Đóng form
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" /> Thêm bé nhanh
              </>
            )}
          </button>
        </div>

        {/* Form tạo nhanh thú cưng vãng lai */}
        {showQuickPetForm && (
          <div className="p-3.5 rounded-xl bg-[#FBF6F7] dark:bg-muted/50 border border-[#6B1F2E]/20 dark:border-border space-y-2.5 text-xs">
            <div className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
              Tạo hồ sơ thú cưng nhanh cho{" "}
              {selectedCustomer?.fullName || "khách hàng"} (Cân nặng &amp; dị
              ứng ghi nhận &quot;Do khách khai&quot;):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                ref={quickPetNameInputRef}
                type="text"
                value={quickPetName}
                onChange={(e) => onChangeQuickPetName(e.target.value)}
                placeholder="Tên thú cưng *"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card outline-none focus:ring-2 focus:ring-[#6B1F2E]/20 dark:focus:ring-[#FF7F6B]/30 focus:border-[#6B1F2E]"
              />
              <Select
                value={quickPetSpecies}
                items={ALLOWED_V14_SPECIES.map((sp) => ({
                  value: sp,
                  label: sp,
                }))}
                onValueChange={(val) => {
                  if (val) onChangeQuickPetSpecies(val as AllowedV14Species);
                }}
              >
                <SelectTrigger className="w-full h-9! px-3 rounded-lg border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-semibold text-zinc-900 dark:text-foreground cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-70">
                  {ALLOWED_V14_SPECIES.map((sp) => (
                    <SelectItem key={sp} value={sp} className="text-xs font-medium">
                      {sp}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input
                type="number"
                step={quickWeightBounds.stepKg}
                min={quickWeightBounds.minKg}
                max={quickWeightBounds.maxKg}
                value={quickPetWeight}
                onChange={(e) => onChangeQuickPetWeight(e.target.value)}
                placeholder={`Cân (${quickWeightBounds.minKg}–${quickWeightBounds.maxKg} kg)`}
                className={`h-9 px-3 rounded-lg border bg-white dark:bg-card font-semibold ${
                  quickPetWeight && !quickWeightValidation.valid
                    ? "border-rose-500 text-rose-700 dark:text-rose-300"
                    : "border-zinc-200 dark:border-border"
                }`}
              />
              <input
                type="text"
                value={quickPetAllergies}
                onChange={(e) => onChangeQuickPetAllergies(e.target.value)}
                placeholder="Dị ứng (nếu có)..."
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-[11px]">
                {quickPetWeight && !quickWeightValidation.valid ? (
                  <span className="font-bold text-rose-600 dark:text-rose-400">
                    {quickWeightValidation.error}
                  </span>
                ) : (
                  <span className="text-zinc-500">
                    Ngưỡng hợp lệ loài <strong>{quickWeightBounds.species}</strong>:{" "}
                    <strong>
                      {quickWeightBounds.minKg} – {quickWeightBounds.maxKg} kg
                    </strong>{" "}
                    ({quickWeightBounds.tiersLabel})
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={!quickPetName.trim() || !quickWeightValidation.valid}
                onClick={onCreateQuickPet}
                className="px-3.5 py-1.5 rounded-lg bg-[#6B1F2E] text-white font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-[#8C2B3E] disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Lưu &amp; Chọn bé này
              </button>
            </div>
          </div>
        )}

        {/* Lưới thẻ thú cưng của khách */}
        {!selectedCustomer ? (
          <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-border text-center text-xs text-zinc-500">
            Vui lòng chọn hoặc tạo khách hàng ở{" "}
            <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">
              Bước 1
            </strong>{" "}
            để hiển thị hoặc thêm thú cưng.
          </div>
        ) : customerPets.length === 0 && !showQuickPetForm ? (
          <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-border text-center text-xs text-zinc-500">
            Khách hàng này chưa có hồ sơ thú cưng hoạt động. Hãy bấm{" "}
            <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">
              + Thêm bé nhanh
            </strong>{" "}
            ở góc trên để tạo ngay.
          </div>
        ) : customerPets.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {customerPets.map((pet) => {
              const isSelected = pet.id === selectedPetId;
              return (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => onSelectPetId(pet.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-2 ${
                    isSelected
                      ? "border-[#6B1F2E] bg-[#6B1F2E]/5 dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/10 ring-1 ring-[#6B1F2E]/30 dark:ring-[#FF7F6B]/30"
                      : "border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/30 hover:border-[#6B1F2E]/40"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <PawPrint className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
                      <span className="font-extrabold text-xs text-zinc-900 dark:text-foreground truncate">
                        {pet.name}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
                      {pet.species} • <strong>{pet.weightKg}kg</strong>
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {pet.lockedByVet ? "BS đã khóa cân" : "Do khách khai"}
                      {pet.allergies ? ` • ${pet.allergies}` : ""}
                    </div>
                  </div>
                  {isSelected && (
                    <CheckCircle2 className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>
    </div>
  );
}
