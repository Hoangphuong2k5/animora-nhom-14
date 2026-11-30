"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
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
import type { CustomerLockMetadata } from "@/utils/customerPolicy";
import {
  ALLOWED_V14_SPECIES,
  type AllowedV14Species,
  type CustomerViolationAssessment,
  getPetWeightBounds,
  isValidVietnamPhone,
  validatePetWeightForSpecies,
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
  onCreateWalkInCustomer: () => boolean;
  onSelectCustomer: (customer: WalkInCustomerRecord) => void;
  onSelectPetId: (petId: string) => void;
  onToggleQuickPetForm: () => void;
  onChangeQuickPetName: (value: string) => void;
  onChangeQuickPetSpecies: (value: AllowedV14Species) => void;
  onChangeQuickPetWeight: (value: string) => void;
  onChangeQuickPetAllergies: (value: string) => void;
  onCreateQuickPet: () => void;
}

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

  const quickWeightBounds = useMemo(
    () => getPetWeightBounds(quickPetSpecies),
    [quickPetSpecies]
  );
  const quickWeightValidation = useMemo(
    () => validatePetWeightForSpecies(quickPetSpecies, quickPetWeight),
    [quickPetSpecies, quickPetWeight]
  );

  const visibleCustomers = useMemo(() => {
    const q = phoneSearch.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    if (!q) return customers.slice(0, 6);
    const matched = customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        (digits ? c.phone.includes(digits) : c.phone.includes(q))
    );
    return (matched.length > 0 ? matched : customers).slice(0, 6);
  }, [customers, phoneSearch]);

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
                {selectedCustomer.fullName} • {selectedCustomer.phone}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowWalkInForm((prev) => !prev)}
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

        {/* Thanh tra cứu SĐT / tên khách rộng rãi */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={phoneSearch}
              onChange={(e) => onChangePhoneSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const found = onLookupPhone();
                  if (!found && isValidVietnamPhone(phoneSearch)) {
                    setShowWalkInForm(true);
                  }
                }
              }}
              placeholder="Gõ SĐT hoặc tên khách để tra cứu nhanh (VD: 0915 888 999)..."
              className="w-full h-10 pl-9 pr-8 rounded-xl text-xs sm:text-sm border border-zinc-200 dark:border-border bg-zinc-50/80 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-[#6B1F2E]/25 dark:focus:ring-[#FF7F6B]/35 focus:border-[#6B1F2E]"
            />
            {phoneSearch && (
              <button
                type="button"
                onClick={() => onChangePhoneSearch("")}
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
                setShowWalkInForm(true);
              }
            }}
            className="px-4 h-10 rounded-xl bg-zinc-900 dark:bg-primary text-white dark:text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 hover:opacity-90 transition-opacity"
          >
            <Search className="w-3.5 h-3.5" />
            Tìm khách
          </button>
        </div>

        {/* Form tạo nhanh khách vãng lai (ẩn gọn, bật khi cần) */}
        {showWalkInForm && (
          <div className="p-3.5 rounded-xl bg-[#FBF6F7] dark:bg-muted/50 border border-[#6B1F2E]/20 dark:border-border space-y-2.5 text-xs">
            <div className="font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
              Tạo hồ sơ khách vãng lai mới (không cần mật khẩu)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={phoneSearch}
                onChange={(e) => onChangePhoneSearch(e.target.value)}
                placeholder="SĐT 10 số *"
                className="sm:col-span-4 h-9 px-3 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card"
              />
              <input
                type="text"
                value={newCustomerName}
                onChange={(e) => onChangeNewCustomerName(e.target.value)}
                placeholder="Họ và tên khách hàng *"
                className="sm:col-span-5 h-9 px-3 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card"
              />
              <button
                type="button"
                onClick={() => {
                  const ok = onCreateWalkInCustomer();
                  if (ok) {
                    setShowWalkInForm(false);
                  }
                }}
                className="sm:col-span-3 h-9 px-3 rounded-lg bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Lưu &amp; Chọn
              </button>
            </div>
          </div>
        )}

        {/* Lưới thẻ chọn nhanh khách hàng đều, gọn, dễ quét */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide">
            Chọn nhanh khách gần đây
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {visibleCustomers.map((c) => {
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
                      className={`text-[11px] font-mono mt-0.5 ${
                        active ? "opacity-85" : "text-zinc-500 dark:text-zinc-400"
                      }`}
                    >
                      {c.phone}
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
            })}
          </div>
        </div>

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
              Chọn Thú Cưng (4 loài: Chó, Mèo, Chuột, Thỏ)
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
                type="text"
                value={quickPetName}
                onChange={(e) => onChangeQuickPetName(e.target.value)}
                placeholder="Tên thú cưng *"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card"
              />
              <select
                value={quickPetSpecies}
                onChange={(e) =>
                  onChangeQuickPetSpecies(e.target.value as AllowedV14Species)
                }
                className="h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-border bg-white dark:bg-card font-semibold"
              >
                {ALLOWED_V14_SPECIES.map((sp) => (
                  <option key={sp} value={sp}>
                    Loài: {sp}
                  </option>
                ))}
              </select>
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
        ) : customerPets.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-zinc-300 dark:border-border text-center text-xs text-zinc-500">
            Khách hàng này chưa có hồ sơ thú cưng hoạt động. Hãy bấm{" "}
            <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">
              + Thêm bé nhanh
            </strong>{" "}
            ở góc trên để tạo ngay.
          </div>
        ) : (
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
        )}
      </section>
    </div>
  );
}
