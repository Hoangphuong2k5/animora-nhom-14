"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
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
  generateRandomTempPassword,
  type NewAccountFormInput,
  type NewAccountValidationResult,
  type SystemRole,
} from "@/policies/userAccountPolicy";

interface CreateAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitAccount: (
    input: NewAccountFormInput
  ) =>
    | Promise<{ ok: boolean; error?: string; field?: NewAccountValidationResult["field"] }>
    | { ok: boolean; error?: string; field?: NewAccountValidationResult["field"] };
}

type ProvisionRole = Exclude<SystemRole, "admin" | "user">;

const DEFAULT_SALARY_BY_ROLE: Record<string, string> = {
  vet: "16500000",
  care_staff: "9500000",
  receptionist: "9000000",
};

const SPECIALTY_PLACEHOLDER_BY_ROLE: Record<string, string> = {
  vet: "VD: Nội khoa, Ngoại khoa & Tiêm phòng",
  care_staff: "VD: Grooming, Cắt tỉa & Tắm trị liệu",
  receptionist: "VD: Tiếp đón, Điều phối & Thu ngân tại quầy",
};

/**
 * BR-USR-02 & BR-USR-03:
 * Modal Cấp tài khoản Đa vai trò (Nhân sự nội bộ BS/NVCS/LT/QL + Đối tác Nhà cung cấp).
 * Riêng BS bắt buộc nhập Số CCHN & xác nhận đã xác minh thủ công ngoài hệ thống.
 */
export function CreateAccountDialog({
  open,
  onOpenChange,
  onSubmitAccount,
}: CreateAccountDialogProps) {
  const [accountGroup, setAccountGroup] = useState<"staff" | "supplier">("staff");
  const [role, setRole] = useState<ProvisionRole>("vet");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("animora123");
  const [showPassword, setShowPassword] = useState(true);
  const [licenseNumber, setLicenseNumber] = useState("");
  const [licenseVerified, setLicenseVerified] = useState(false);
  const [specialty, setSpecialty] = useState("");
  const [baseSalary, setBaseSalary] = useState("16500000");

  // Supplier fields
  const [supplierCode, setSupplierCode] = useState("");
  const [supplyCategory, setSupplyCategory] = useState("Thức ăn dinh dưỡng");
  const [leadTimeDays, setLeadTimeDays] = useState("3");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorField, setErrorField] =
    useState<NewAccountValidationResult["field"]>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const pwdRef = useRef<HTMLInputElement>(null);
  const licenseRef = useRef<HTMLInputElement>(null);
  const supCodeRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setFullName("");
    setEmail("");
    setPhone("");
    setPassword("animora123");
    setShowPassword(true);
    setLicenseNumber("");
    setLicenseVerified(false);
    setSpecialty("");
    setBaseSalary(DEFAULT_SALARY_BY_ROLE[role] || "9500000");
    setSupplierCode("");
    setSupplyCategory("Thức ăn dinh dưỡng");
    setLeadTimeDays("3");
    setErrorMsg(null);
    setErrorField(undefined);
  };

  const handleGroupSwitch = (nextGroup: "staff" | "supplier") => {
    setAccountGroup(nextGroup);
    setErrorMsg(null);
    setErrorField(undefined);
    if (nextGroup === "supplier") {
      setRole("supplier");
      setPassword("supplier123");
    } else {
      setRole("vet");
      setBaseSalary(DEFAULT_SALARY_BY_ROLE.vet);
      setPassword("animora123");
    }
  };

  const handleRoleChange = (nextRole: ProvisionRole) => {
    setRole(nextRole);
    setErrorMsg(null);
    setErrorField(undefined);
    if (DEFAULT_SALARY_BY_ROLE[nextRole]) {
      setBaseSalary(DEFAULT_SALARY_BY_ROLE[nextRole]);
    }
  };

  const focusField = (field?: NewAccountValidationResult["field"]) => {
    if (field === "fullName") nameRef.current?.focus();
    else if (field === "email") emailRef.current?.focus();
    else if (field === "phone") phoneRef.current?.focus();
    else if (field === "password") pwdRef.current?.focus();
    else if (field === "licenseNumber") licenseRef.current?.focus();
    else if (field === "supplierCode") supCodeRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const effectiveRole: ProvisionRole =
      accountGroup === "supplier" ? "supplier" : role === "supplier" ? "vet" : role;

    setSubmitting(true);
    try {
      const result = await onSubmitAccount({
        fullName,
        email,
        phone,
        role: effectiveRole,
        password,
        supplierCode: effectiveRole === "supplier" ? supplierCode : undefined,
        supplyCategory: effectiveRole === "supplier" ? supplyCategory : undefined,
        leadTimeDays: effectiveRole === "supplier" ? Number(leadTimeDays) || 3 : undefined,
        licenseNumber: effectiveRole === "vet" ? licenseNumber : undefined,
        licenseVerifiedExternally:
          effectiveRole === "vet" ? licenseVerified : undefined,
        specialty: effectiveRole !== "supplier" ? specialty : undefined,
        baseSalary:
          effectiveRole === "vet" ||
          effectiveRole === "care_staff" ||
          effectiveRole === "receptionist"
            ? Number(baseSalary) || undefined
            : undefined,
      });

      if (!result.ok) {
        setErrorMsg(result.error || "Thông tin chưa hợp lệ.");
        setErrorField(result.field);
        focusField(result.field);
        return;
      }

      resetForm();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  const fieldCls = (key?: NewAccountValidationResult["field"], withLeftIcon = false) => {
    const hasErr = Boolean(key && errorField === key);
    return `w-full h-10 ${withLeftIcon ? "pl-9 pr-3" : "px-3.5"} rounded-xl text-[13px] border bg-zinc-50/80 dark:bg-muted/60 text-zinc-900 dark:text-foreground placeholder:text-zinc-400 dark:placeholder:text-muted-foreground/70 transition-colors focus:bg-white dark:focus:bg-card focus:outline-none ${
      hasErr
        ? "border-rose-500 ring-2 ring-rose-500/15"
        : "border-zinc-200 dark:border-border hover:border-zinc-300 dark:hover:border-zinc-600 focus:border-[#6B1F2E] focus:ring-2 focus:ring-[#6B1F2E]/15 dark:focus:border-[#FF7F6B] dark:focus:ring-[#FF7F6B]/20"
    }`;
  };

  const parsedSalary = Number(baseSalary);
  const formattedSalaryPreview =
    Number.isFinite(parsedSalary) && parsedSalary > 0
      ? `${parsedSalary.toLocaleString("vi-VN")} ₫/tháng`
      : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setErrorMsg(null);
          setErrorField(undefined);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-[620px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-card border-border rounded-2xl shadow-2xl">
        {/* Header cố định */}
        <div className="px-6 pt-5 pb-4 border-b border-zinc-100 dark:border-border bg-gradient-to-b from-zinc-50/80 to-white dark:from-muted/30 dark:to-card shrink-0">
          <DialogHeader className="space-y-1.5 text-left pr-6">
            <DialogTitle className="text-lg font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] inline-flex items-center justify-center shrink-0">
                {accountGroup === "supplier" ? (
                  <Building2 className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
              </span>
              <span>Cấp Tài Khoản Hệ Thống</span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-muted-foreground">
                7 Vai Trò
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500 dark:text-muted-foreground leading-relaxed">
              {accountGroup === "supplier"
                ? "Khởi tạo tài khoản đối tác Nhà cung cấp và tự động đồng bộ hồ sơ sang Cổng NCC."
                : "Khởi tạo tài khoản nhân sự nội bộ (tự động tạo lịch Full-time T2–T7 & mức lương tham chiếu cho BS/NVCS/LT)."}
            </DialogDescription>
          </DialogHeader>

          {/* Toggle nhóm tài khoản */}
          <div className="grid grid-cols-2 gap-1.5 p-1 mt-4 rounded-xl bg-zinc-100/90 dark:bg-muted/80 text-xs font-bold">
            <button
              type="button"
              onClick={() => handleGroupSwitch("staff")}
              className={`h-9 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-2 ${
                accountGroup === "staff"
                  ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-sm ring-1 ring-zinc-200/80 dark:ring-border"
                  : "text-zinc-500 dark:text-muted-foreground hover:text-zinc-800 dark:hover:text-foreground"
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Nhân sự Nội bộ</span>
            </button>
            <button
              type="button"
              onClick={() => handleGroupSwitch("supplier")}
              className={`h-9 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-2 ${
                accountGroup === "supplier"
                  ? "bg-white dark:bg-card text-purple-700 dark:text-purple-400 shadow-sm ring-1 ring-zinc-200/80 dark:ring-border"
                  : "text-zinc-500 dark:text-muted-foreground hover:text-zinc-800 dark:hover:text-foreground"
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Nhà cung cấp (SUP)</span>
            </button>
          </div>
        </div>

        {/* Form body cuộn mượt */}
        <form
          id="create-account-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-6 py-4 space-y-4"
        >
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Nhóm 1: Phân quyền & Định danh */}
          <div className="space-y-3.5">
            {accountGroup === "staff" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block">
                  Vai trò phân quyền <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={role}
                  onValueChange={(val) => {
                    if (val) handleRoleChange(val as ProvisionRole);
                  }}
                  items={{
                    vet: "Bác sĩ thú y (BS · Full-time T2–T7)",
                    care_staff: "NV Chăm sóc / Groomer (NVCS · Full-time T2–T7)",
                    receptionist: "Lễ tân Tại Quầy (LT · Full-time T2–T7)",
                    manager: "Quản lý Vận hành (QL)",
                  }}
                >
                  <SelectTrigger className="w-full h-10 rounded-xl text-[13px] bg-zinc-50/80 dark:bg-muted/60 border-zinc-200 dark:border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vet">Bác sĩ thú y (BS · Full-time T2–T7)</SelectItem>
                    <SelectItem value="care_staff">NV Chăm sóc / Groomer (NVCS · Full-time T2–T7)</SelectItem>
                    <SelectItem value="receptionist">Lễ tân Tại Quầy (LT · Full-time T2–T7)</SelectItem>
                    <SelectItem value="manager">Quản lý Vận hành (QL)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block">
                {accountGroup === "supplier"
                  ? "Tên doanh nghiệp đối tác"
                  : "Họ và tên nhân sự"}{" "}
                <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                {accountGroup === "supplier" ? (
                  <Building2 className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                ) : (
                  <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
                <input
                  ref={nameRef}
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={
                    accountGroup === "supplier"
                      ? "VD: Công ty TNHH Dinh Dưỡng PetPro"
                      : role === "vet"
                        ? "VD: BS. Trần Minh Quang"
                        : "VD: Nguyễn Tuấn Anh"
                  }
                  className={fieldCls("fullName", true)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block whitespace-nowrap">
                  Email đăng nhập <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={emailRef}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="VD: staff@animora.vn"
                    className={fieldCls("email", true)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block whitespace-nowrap">
                  Số điện thoại{" "}
                  {accountGroup === "staff" && <span className="text-rose-500">*</span>}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={phoneRef}
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="VD: 0912345678"
                    className={fieldCls("phone", true)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Riêng Bác sĩ: Số CCHN & Xác minh bằng cấp thủ công ngoài hệ thống */}
          {accountGroup === "staff" && role === "vet" && (
            <div className="p-3.5 rounded-xl border border-sky-500/25 bg-sky-50/70 dark:bg-sky-500/10 space-y-2.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-800 dark:text-foreground block">
                  Số Chứng chỉ hành nghề Thú y (CCHN){" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  ref={licenseRef}
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                  placeholder="VD: CCHN-TY-79-005892"
                  className={`${fieldCls("licenseNumber")} font-mono tracking-wide`}
                />
              </div>

              <label
                className={`flex items-start gap-2.5 text-xs cursor-pointer p-2.5 rounded-lg border transition-colors ${
                  errorField === "licenseVerifiedExternally"
                    ? "border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    : "border-sky-500/15 bg-white/70 dark:bg-card/60 text-zinc-600 dark:text-muted-foreground hover:border-sky-500/30"
                }`}
              >
                <input
                  type="checkbox"
                  checked={licenseVerified}
                  onChange={(e) => setLicenseVerified(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#6B1F2E] shrink-0"
                />
                <span className="leading-relaxed">
                  <strong className="text-zinc-900 dark:text-foreground">
                    Xác nhận xác minh thủ công:
                  </strong>{" "}
                  AD/QL đã kiểm tra bản gốc bằng Bác sĩ Thú y &amp; CCHN ngoài hệ thống trước khi cấp tài khoản.
                </span>
              </label>
            </div>
          )}

          {/* Chuyên môn & Lương khởi điểm (BS / NVCS / LT) */}
          {accountGroup === "staff" && role !== "manager" && (
            <div className="pt-1 border-t border-zinc-100 dark:border-border/60">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block whitespace-nowrap">
                    Chuyên môn chính
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      placeholder={
                        SPECIALTY_PLACEHOLDER_BY_ROLE[role] || "VD: Nội khoa & Tiêm phòng"
                      }
                      className={fieldCls(undefined, true)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block whitespace-nowrap">
                    Lương cơ bản khởi điểm
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={1000000}
                      step={500000}
                      value={baseSalary}
                      onChange={(e) => setBaseSalary(e.target.value)}
                      className={`${fieldCls(undefined)} pr-14 font-mono`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-zinc-400 pointer-events-none">
                      VNĐ
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-muted-foreground flex items-center justify-between gap-2">
                    <span>Tham chiếu cho Quản lý</span>
                    {formattedSalaryPreview && (
                      <span className="font-semibold text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums">
                        {formattedSalaryPreview}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Trường riêng Nhà cung cấp */}
          {accountGroup === "supplier" && (
            <div className="pt-1 border-t border-zinc-100 dark:border-border/60 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block whitespace-nowrap">
                    Mã NCC (Code)
                  </label>
                  <input
                    ref={supCodeRef}
                    type="text"
                    value={supplierCode}
                    onChange={(e) => setSupplierCode(e.target.value.toUpperCase())}
                    placeholder="VD: SUP-PETPRO"
                    className={`${fieldCls("supplierCode")} font-mono uppercase`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block whitespace-nowrap">
                    Thời gian giao dự kiến
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={leadTimeDays}
                      onChange={(e) => setLeadTimeDays(e.target.value)}
                      className={`${fieldCls(undefined)} pr-14 font-mono`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-zinc-400 pointer-events-none">
                      ngày
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block">
                  Nhóm hàng cung ứng chính
                </label>
                <Select
                  value={supplyCategory}
                  onValueChange={(val) => {
                    if (val) setSupplyCategory(val);
                  }}
                  items={{
                    "Thức ăn dinh dưỡng": "Thức ăn dinh dưỡng & Hạt thú cưng",
                    "Thuốc thú y & Vaccine": "Thuốc kê đơn, Kháng sinh & Vắc-xin",
                    "Phụ kiện & Đồ chơi": "Phụ kiện dắt, lồng chuồng & Đồ chơi",
                    "Dụng cụ y tế & Spa": "Dụng cụ y tế thú y & Hóa mỹ phẩm Spa",
                  }}
                >
                  <SelectTrigger className="w-full h-10 rounded-xl text-[13px] bg-zinc-50/80 dark:bg-muted/60 border-zinc-200 dark:border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Thức ăn dinh dưỡng">
                      Thức ăn dinh dưỡng &amp; Hạt thú cưng
                    </SelectItem>
                    <SelectItem value="Thuốc thú y & Vaccine">
                      Thuốc kê đơn, Kháng sinh &amp; Vắc-xin
                    </SelectItem>
                    <SelectItem value="Phụ kiện & Đồ chơi">
                      Phụ kiện dắt, lồng chuồng &amp; Đồ chơi
                    </SelectItem>
                    <SelectItem value="Dụng cụ y tế & Spa">
                      Dụng cụ y tế thú y &amp; Hóa mỹ phẩm Spa
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Mật khẩu khởi tạo + Ẩn/hiện + Tạo ngẫu nhiên + Copy */}
          <div className="pt-1 border-t border-zinc-100 dark:border-border/60 space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-foreground block">
              Mật khẩu khởi tạo ban đầu <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={pwdRef}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${fieldCls("password", true)} pr-10 font-mono`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-foreground cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <button
                type="button"
                title="Tạo mật khẩu ngẫu nhiên 8 ký tự"
                onClick={() => setPassword(generateRandomTempPassword(8))}
                className="h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tạo mới</span>
              </button>
              <button
                type="button"
                title="Sao chép mật khẩu"
                onClick={() => {
                  navigator.clipboard?.writeText(password);
                  toast.success("Đã sao chép mật khẩu khởi tạo!");
                }}
                className="h-10 px-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sao chép</span>
              </button>
            </div>
          </div>
        </form>

        {/* Footer cố định */}
        <div className="px-6 py-3.5 border-t border-zinc-100 dark:border-border bg-zinc-50/80 dark:bg-muted/20 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
            className="h-10 px-4 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-bold text-zinc-600 dark:text-foreground hover:bg-zinc-50 dark:hover:bg-muted cursor-pointer disabled:opacity-50 transition-colors"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="create-account-form"
            disabled={submitting}
            className="h-10 px-5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold shadow-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? "Đang khởi tạo..."
                : accountGroup === "supplier"
                  ? "Cấp tài khoản NCC"
                  : "Cấp tài khoản & Khởi tạo"}
            </span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
