"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarPlus,
  Dog,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { ROUTES } from "@/constants/config.constant";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import { formatBookingPhoneOnBlur } from "@/data/serviceBookingData";
import {
  type AllowedV14Species,
  normalizeVietnamPhone,
  type WalkInCustomerRecord,
  type WalkInPetRecord,
} from "@/data/receptionistOpsData";
import {
  createWalkInCustomerApi,
  fetchCounterCustomersApi,
  quickCreatePetApi,
  upgradeWalkInToWebApi,
  type CounterCustomerRow,
} from "@/services/animora/receptionistApi";
import { CustomerActionModals } from "@/components/receptionist/modals/CustomerActionModals";

function mapSpeciesToCode(sp: AllowedV14Species): "DOG" | "CAT" | "RODENT" | "RABBIT" {
  if (sp === "Mèo") return "CAT";
  if (sp === "Thỏ") return "RABBIT";
  if (sp === "Chuột") return "RODENT";
  return "DOG";
}

function mapSpeciesCodeToVi(code?: string): AllowedV14Species {
  const c = String(code || "").toUpperCase();
  if (c === "CAT") return "Mèo";
  if (c === "RABBIT") return "Thỏ";
  if (c === "RODENT") return "Chuột";
  return "Chó";
}

function mapCounterCustomerToUi(row: CounterCustomerRow): WalkInCustomerRecord {
  const isWalkIn = Boolean(row.is_walk_in);
  return {
    id: String(row.customer_id),
    fullName: row.full_name,
    phone: row.phone_number || "",
    email: row.email || undefined,
    isWalkInGuest: isWalkIn,
    hasWebAccount: !isWalkIn && Boolean(row.email),
    webAccountMethod: !isWalkIn ? "password" : undefined,
    createdAt: row.created_at || new Date().toISOString(),
    createdBy: isWalkIn ? "Quầy Lễ tân" : "Đăng ký Web",
  };
}

function mapCustomerPetsFromRow(row: CounterCustomerRow): WalkInPetRecord[] {
  return (row.pets || []).map((p) => ({
    id: String(p.pet_id),
    customerId: String(row.customer_id),
    ownerName: row.full_name,
    ownerPhone: row.phone_number || "",
    name: p.pet_name,
    species: mapSpeciesCodeToVi(p.species_code),
    breed: p.breed_name || p.custom_breed_name || "Chưa rõ giống",
    gender: p.gender === "FEMALE" || p.gender === "Cái" ? "Cái" : "Đực",
    age: "Đang theo dõi",
    weightKg: Number(p.weight_kg ?? 0),
    allergies: p.allergies || "Chưa ghi nhận",
    declarationSource: p.medical_locked ? "vet_locked" : "customer_declared",
    lockedByVet: Boolean(p.medical_locked),
    createdAt: p.created_at || row.created_at || new Date().toISOString(),
    createdBy: "AnimoraDB",
  }));
}

export default function ReceptionistCustomersPage() {
  const [rawRows, setRawRows] = useState<CounterCustomerRow[]>([]);
  const [petsByCustomerId, setPetsByCustomerId] = useState<
    Record<string, WalkInPetRecord[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [phoneInput, setPhoneInput] = useState("");
  const [fullNameInput, setFullNameInput] = useState("");

  const [petModalCustomer, setPetModalCustomer] =
    useState<WalkInCustomerRecord | null>(null);
  const [petName, setPetName] = useState("");
  const [petSpecies, setPetSpecies] = useState<AllowedV14Species>("Chó");
  const [petBreed, setPetBreed] = useState("Poodle");
  const [petGender, setPetGender] = useState<"Đực" | "Cái">("Đực");
  const [petWeightKg, setPetWeightKg] = useState("4.2");
  const [petAllergies, setPetAllergies] = useState("");
  const [petBehavior, setPetBehavior] = useState("");

  const [webAccountTarget, setWebAccountTarget] =
    useState<WalkInCustomerRecord | null>(null);
  const [webEmail, setWebEmail] = useState("");
  const [webAuthMethod, setWebAuthMethod] = useState<"otp" | "password">("password");
  const [webOtpCode, setWebOtpCode] = useState("123456");
  const [webPassword, setWebPassword] = useState("");

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchCounterCustomersApi();
      setRawRows(list);
      const nextPetsMap: Record<string, WalkInPetRecord[]> = {};
      for (const row of list) {
        nextPetsMap[String(row.customer_id)] = mapCustomerPetsFromRow(row);
      }
      setPetsByCustomerId(nextPetsMap);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách khách hàng từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadCustomers();
    });
    return () => {
      cancelled = true;
    };
  }, [loadCustomers]);

  const customers = useMemo(
    () => rawRows.map(mapCounterCustomerToUi),
    [rawRows]
  );

  const rowById = useMemo(() => {
    const map = new Map<string, CounterCustomerRow>();
    for (const r of rawRows) map.set(String(r.customer_id), r);
    return map;
  }, [rawRows]);

  const normalizedPhone = useMemo(
    () => normalizeVietnamPhone(phoneInput),
    [phoneInput]
  );

  const duplicateCustomer = useMemo(() => {
    if (!normalizedPhone || normalizedPhone.length < 9) return undefined;
    return customers.find(
      (c) => normalizeVietnamPhone(c.phone) === normalizedPhone
    );
  }, [normalizedPhone, customers]);

  const filteredCustomers = useMemo(() => {
    const q = phoneInput.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        normalizeVietnamPhone(c.phone).includes(normalizedPhone || q) ||
        (c.email && c.email.toLowerCase().includes(q))
    );
  }, [customers, phoneInput, normalizedPhone]);

  const handleCreateWalkInCustomer = async () => {
    const cleanPhone = normalizeVietnamPhone(phoneInput);
    const cleanName = fullNameInput.trim();
    if (!cleanPhone || cleanPhone.length < 10) {
      toast.error("Vui lòng nhập SĐT Việt Nam hợp lệ (10 chữ số).");
      return;
    }
    if (cleanName.length < 2) {
      toast.error("Vui lòng nhập họ và tên khách hàng.");
      return;
    }
    setBusy(true);
    try {
      const created = await createWalkInCustomerApi({
        fullName: cleanName,
        phoneNumber: cleanPhone,
      });
      setFullNameInput("");
      toast.success(
        `Đã tạo khách vãng lai: ${created.full_name} (${created.phone_number})!`
      );
      await loadCustomers();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tạo khách vãng lai."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewPet = async () => {
    if (!petModalCustomer) return;
    if (!petName.trim()) {
      toast.error("Vui lòng nhập tên thú cưng.");
      return;
    }
    setBusy(true);
    try {
      const created = await quickCreatePetApi({
        customerId: Number(petModalCustomer.id),
        petName: petName.trim(),
        speciesCode: mapSpeciesToCode(petSpecies),
        customBreedName: petBreed.trim() || undefined,
        gender: petGender === "Cái" ? "FEMALE" : "MALE",
        weightKg: Math.max(0.1, parseFloat(petWeightKg) || 4.0),
        allergies: petAllergies.trim() || undefined,
        specialBehaviors: petBehavior.trim() || undefined,
      });
      setPetModalCustomer(null);
      setPetName("");
      setPetAllergies("");
      setPetBehavior("");
      toast.success(
        `Đã thêm thú cưng ${created.pet_name} cho khách ${petModalCustomer.fullName}!`
      );
      await loadCustomers();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể tạo hồ sơ thú cưng."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleActivateWebAccount = async () => {
    if (!webAccountTarget) return;
    const cleanEmail = webEmail.trim();
    const effectivePassword =
      webAuthMethod === "password"
        ? webPassword.trim()
        : webPassword.trim() || "Customer@123";
    if (!cleanEmail || !cleanEmail.includes("@")) {
      toast.error("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    if (effectivePassword.length < 6) {
      toast.error("Mật khẩu phải từ 6 ký tự trở lên.");
      return;
    }
    setBusy(true);
    try {
      await upgradeWalkInToWebApi(webAccountTarget.id, {
        email: cleanEmail,
        password: effectivePassword,
      });
      setWebAccountTarget(null);
      setWebEmail("");
      setWebPassword("");
      toast.success(
        `Đã nâng cấp tài khoản Web (${cleanEmail}) cho khách ${webAccountTarget.fullName}!`
      );
      await loadCustomers();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể kích hoạt tài khoản Web."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
            <Users className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Khách Vãng Lai, Hồ Sơ Thú Cưng &amp; Tạo Tài Khoản Web</span>
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Đồng bộ trực tiếp với SQL Server (AnimoraDB): tra cứu SĐT chống trùng, tạo khách vãng lai, tạo hồ sơ thú cưng 4 loài và nâng cấp tài khoản Web.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadCustomers()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadCustomers()}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Box Tra cứu SĐT chuẩn hóa & Tạo khách vãng lai */}
      <div className="p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="text-xs font-bold block mb-1">
              1. Gõ SĐT khách (Tự động chuẩn hóa 10 số &amp; kiểm tra trùng):
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="Nhập SĐT (VD: 0915 888 999) hoặc tên khách..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-xs font-semibold"
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <label className="text-xs font-bold block mb-1">
              2. Họ và tên khách mới (Không cần mật khẩu):
            </label>
            <input
              type="text"
              value={fullNameInput}
              onChange={(e) => setFullNameInput(e.target.value)}
              placeholder="Nhập họ tên khách vãng lai..."
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-xs"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              disabled={Boolean(duplicateCustomer) || busy}
              onClick={() => void handleCreateWalkInCustomer()}
              className="w-full h-10 px-4 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{duplicateCustomer ? "SĐT đã tồn tại" : "Tạo khách vãng lai"}</span>
            </button>
          </div>
        </div>

        {duplicateCustomer && (
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-800 dark:text-emerald-300 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong>Đã tìm thấy SĐT chuẩn hóa ({duplicateCustomer.phone}):</strong>{" "}
              Khách hàng <strong>{duplicateCustomer.fullName}</strong> đã có trong hệ thống — Hệ
              thống chặn tạo trùng và hiển thị hồ sơ ngay bên dưới.
            </div>
            <Link
              href={`${ROUTES.RECEPTIONIST_BOOKING}?customerId=${encodeURIComponent(duplicateCustomer.id)}${duplicateCustomer.phone ? `&phone=${encodeURIComponent(duplicateCustomer.phone)}` : ""}`}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-xs inline-flex items-center gap-1"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Đặt lịch ngay cho khách này</span>
            </Link>
          </div>
        )}
      </div>

      {/* Danh sách khách hàng & thú cưng */}
      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
          <span>Đang tải danh sách khách hàng từ hệ thống...</span>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="p-10 rounded-3xl border border-dashed border-zinc-200 dark:border-border text-center text-xs text-zinc-400">
          Không tìm thấy khách hàng nào phù hợp.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCustomers.map((cus) => {
            const raw = rowById.get(cus.id);
            const customerPets = petsByCustomerId[cus.id] || [];
            const isWebAccountLocked =
              String(raw?.account_status || "").toUpperCase() === "LOCKED";
            const isPostpaidLocked = Boolean(raw?.is_postpaid_locked);

            return (
              <div
                key={cus.id}
                className="p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
                          {cus.fullName}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            cus.hasWebAccount
                              ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                          }`}
                        >
                          {cus.hasWebAccount
                            ? "Đã có tài khoản Web"
                            : "Khách vãng lai (Chưa tạo TK Web)"}
                        </span>
                        {isPostpaidLocked && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
                            Khóa Trả sau
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-3 mt-1">
                        <span className="inline-flex items-center gap-1 font-semibold text-zinc-800 dark:text-foreground">
                          <Phone className="w-3.5 h-3.5 text-[#FF7F6B]" />
                          {cus.phone
                            ? formatBookingPhoneOnBlur(cus.phone)
                            : "Chưa cập nhật SĐT"}
                        </span>
                        {cus.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-zinc-400" />
                            {cus.email}
                          </span>
                        )}
                      </div>
                    </div>

                    <Link
                      href={`${ROUTES.RECEPTIONIST_BOOKING}?customerId=${encodeURIComponent(cus.id)}${cus.phone ? `&phone=${encodeURIComponent(cus.phone)}` : ""}`}
                      className="px-3 py-1.5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Đặt lịch giúp</span>
                    </Link>
                  </div>

                  {/* Danh sách thú cưng */}
                  <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-border">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-zinc-700 dark:text-foreground flex items-center gap-1.5">
                        <Dog className="w-3.5 h-3.5 text-[#FF7F6B]" />
                        <span>
                          Hồ sơ thú cưng ({customerPets.length || Number(raw?.active_pet_count ?? 0)}):
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPetModalCustomer(cus);
                          setPetName("");
                          setPetSpecies("Chó");
                          setPetWeightKg("4.0");
                          setPetAllergies("");
                        }}
                        className="text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm thú cưng (4 loài)</span>
                      </button>
                    </div>

                    {customerPets.length === 0 ? (
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/40 text-[11px] text-zinc-400 italic">
                        {Number(raw?.active_pet_count ?? 0) > 0
                          ? `Khách có ${raw?.active_pet_count} thú cưng trên hệ thống.`
                          : 'Chưa có hồ sơ thú cưng. Bấm "Thêm thú cưng" để tạo nhanh.'}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {customerPets.map((p) => (
                          <div
                            key={p.id}
                            className="p-2.5 rounded-xl bg-zinc-50 dark:bg-muted/60 border border-zinc-100 dark:border-border text-xs flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-bold text-zinc-900 dark:text-foreground">
                                {p.name} ({p.species} • {p.breed})
                              </div>
                              <div className="text-[11px] text-zinc-500">
                                Cân nặng: <strong>{p.weightKg}kg</strong>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 shrink-0">
                              {p.lockedByVet ? "BS đã khóa" : "Do khách khai"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isWebAccountLocked && (
                    <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                      <span className="font-bold">
                        Tài khoản Web đang bị Admin khóa
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-zinc-100 dark:border-border flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-400">
                    {cus.createdBy} • {formatDateTimeDdMmYyyy(cus.createdAt)}
                  </span>

                  {!cus.hasWebAccount ? (
                    isWebAccountLocked ? (
                      <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Bị Admin khóa</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setWebAccountTarget(cus);
                          setWebEmail(`${cus.phone}@animora.vn`);
                          setWebAuthMethod("password");
                          setWebOtpCode("123456");
                          setWebPassword("Customer@123");
                        }}
                        className="px-3 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/25 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Tạo TK Web giúp khách</span>
                      </button>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Đã liên kết Web</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CustomerActionModals
        petModalCustomer={petModalCustomer}
        petName={petName}
        petSpecies={petSpecies}
        petBreed={petBreed}
        petGender={petGender}
        petWeightKg={petWeightKg}
        petAllergies={petAllergies}
        petBehavior={petBehavior}
        onChangePetName={setPetName}
        onChangePetSpecies={setPetSpecies}
        onChangePetBreed={setPetBreed}
        onChangePetGender={setPetGender}
        onChangePetWeightKg={setPetWeightKg}
        onChangePetAllergies={setPetAllergies}
        onChangePetBehavior={setPetBehavior}
        onClosePetModal={() => setPetModalCustomer(null)}
        onSaveNewPet={() => void handleSaveNewPet()}
        webAccountTarget={webAccountTarget}
        webEmail={webEmail}
        webAuthMethod={webAuthMethod}
        webOtpCode={webOtpCode}
        webPassword={webPassword}
        onChangeWebEmail={setWebEmail}
        onChangeWebAuthMethod={setWebAuthMethod}
        onChangeWebOtpCode={setWebOtpCode}
        onChangeWebPassword={setWebPassword}
        onCloseWebModal={() => setWebAccountTarget(null)}
        onActivateWebAccount={() => void handleActivateWebAccount()}
      />
    </div>
  );
}
