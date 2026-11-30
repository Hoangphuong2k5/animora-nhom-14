"use client";

import React, { useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Copy,
  RefreshCw,
  ShieldCheck,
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
} from "@/utils/userAccountPolicy";

interface CreateAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitAccount: (
    input: NewAccountFormInput
  ) => { ok: boolean; error?: string; field?: NewAccountValidationResult["field"] };
}

type ProvisionRole = Exclude<SystemRole, "admin" | "user">;

const DEFAULT_SALARY_BY_ROLE: Record<string, string> = {
  vet: "16500000",
  care_staff: "9500000",
  receptionist: "9000000",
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveRole: ProvisionRole =
      accountGroup === "supplier" ? "supplier" : role === "supplier" ? "vet" : role;

    const result = onSubmitAccount({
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
  };

  const fieldCls = (key: NewAccountValidationResult["field"]) =>
    `w-full px-3 py-2 rounded-xl text-xs border bg-zinc-50 dark:bg-muted text-zinc-900 dark:text-foreground focus:outline-none focus:ring-2 ${
      errorField === key
        ? "border-rose-500 ring-2 ring-rose-500/20"
        : "border-zinc-200 dark:border-border focus:ring-[#FF7F6B]"
    }`;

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
      <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto p-6 bg-white dark:bg-card border-border rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2">
            {accountGroup === "supplier" ? (
              <Building2 className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            ) : (
              <UserPlus className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            )}
            <span>Cấp Tài Khoản Hệ Thống (7 Vai Trò)</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-500">
            Cấp tài khoản nội bộ (tự khởi tạo lịch Full-time T2–T7 &amp; lương cơ bản cho BS/NVCS/LT) hoặc tài khoản Nhà cung cấp (tự đồng bộ Cổng NCC).
          </DialogDescription>
        </DialogHeader>

        {/* Toggle nhóm tài khoản */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-zinc-100 dark:bg-muted text-xs font-bold">
          <button
            type="button"
            onClick={() => handleGroupSwitch("staff")}
            className={`py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              accountGroup === "staff"
                ? "bg-white dark:bg-card text-[#6B1F2E] dark:text-[#FF7F6B] shadow-xs"
                : "text-zinc-500 dark:text-muted-foreground"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Nhân sự Nội bộ</span>
          </button>
          <button
            type="button"
            onClick={() => handleGroupSwitch("supplier")}
            className={`py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              accountGroup === "supplier"
                ? "bg-white dark:bg-card text-purple-700 dark:text-purple-400 shadow-xs"
                : "text-zinc-500 dark:text-muted-foreground"
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Nhà cung cấp (SUP)</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          {accountGroup === "staff" && (
            <div>
              <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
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
                  receptionist: "Lễ tân Quầy POS (LT · Full-time T2–T7)",
                  manager: "Quản lý Vận hành (QL)",
                }}
              >
                <SelectTrigger className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="vet">Bác sĩ thú y (BS · Full-time T2–T7)</SelectItem>
                  <SelectItem value="care_staff">NV Chăm sóc / Groomer (NVCS · Full-time T2–T7)</SelectItem>
                  <SelectItem value="receptionist">Lễ tân Quầy POS (LT · Full-time T2–T7)</SelectItem>
                  <SelectItem value="manager">Quản lý Vận hành (QL)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
              {accountGroup === "supplier"
                ? "Tên doanh nghiệp đối tác"
                : "Họ và tên nhân sự"}{" "}
              <span className="text-rose-500">*</span>
            </label>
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
                  : "VD: Nguyễn Hải Yến"
              }
              className={fieldCls("fullName")}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                Email đăng nhập <span className="text-rose-500">*</span>
              </label>
              <input
                ref={emailRef}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="VD: staff@animora.vn"
                className={fieldCls("email")}
              />
            </div>

            <div>
              <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                Số điện thoại {accountGroup === "staff" && <span className="text-rose-500">*</span>}
              </label>
              <input
                ref={phoneRef}
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="VD: 0912345678"
                className={fieldCls("phone")}
              />
            </div>
          </div>

          {/* Riêng Bác sĩ: Số CCHN & Xác minh bằng cấp thủ công ngoài hệ thống */}
          {accountGroup === "staff" && role === "vet" && (
            <div className="p-3.5 rounded-2xl border border-sky-500/25 bg-sky-500/5 space-y-2.5">
              <div>
                <label className="text-xs font-bold text-zinc-800 dark:text-foreground block mb-1">
                  Số Chứng chỉ hành nghề Thú y (CCHN){" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  ref={licenseRef}
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                  placeholder="VD: CCHN-TY-79-005892"
                  className={`${fieldCls("licenseNumber")} font-mono`}
                />
              </div>

              <label
                className={`flex items-start gap-2 text-[11px] cursor-pointer p-2 rounded-xl border ${
                  errorField === "licenseVerifiedExternally"
                    ? "border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : "border-transparent text-zinc-600 dark:text-muted-foreground"
                }`}
              >
                <input
                  type="checkbox"
                  checked={licenseVerified}
                  onChange={(e) => setLicenseVerified(e.target.checked)}
                  className="mt-0.5 rounded accent-[#6B1F2E]"
                />
                <span>
                  <strong className="text-zinc-900 dark:text-foreground">
                    Xác nhận xác minh thủ công:
                  </strong>{" "}
                  AD/QL đã kiểm tra bản gốc bằng Bác sĩ Thú y &amp; CCHN thủ công ngoài hệ thống trước khi cấp tài khoản.
                </span>
              </label>
            </div>
          )}

          {/* Chuyên môn & Lương khởi điểm (BS / NVCS / LT) */}
          {accountGroup === "staff" && role !== "manager" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                  Chuyên môn chính
                </label>
                <input
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder="VD: Nội khoa & Tiêm phòng"
                  className={fieldCls(undefined)}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                  Lương cơ bản khởi điểm (VNĐ)
                </label>
                <input
                  type="number"
                  min={1000000}
                  step={500000}
                  value={baseSalary}
                  onChange={(e) => setBaseSalary(e.target.value)}
                  className={`${fieldCls(undefined)} font-mono`}
                />
                <span className="text-[10px] text-zinc-400">
                  Khởi tạo tham chiếu cho Quản lý (không tự tính lương)
                </span>
              </div>
            </div>
          )}

          {/* Trường riêng Nhà cung cấp */}
          {accountGroup === "supplier" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                    Mã NCC (Code)
                  </label>
                  <input
                    ref={supCodeRef}
                    type="text"
                    value={supplierCode}
                    onChange={(e) => setSupplierCode(e.target.value.toUpperCase())}
                    placeholder="VD: SUP-PETPRO"
                    className={`${fieldCls("supplierCode")} font-mono`}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
                    Ngày giao dự kiến (Lead time)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={leadTimeDays}
                    onChange={(e) => setLeadTimeDays(e.target.value)}
                    className={`${fieldCls(undefined)} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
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
                  <SelectTrigger className="w-full text-xs">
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
            </>
          )}

          {/* Mật khẩu khởi tạo + Tạo ngẫu nhiên + Copy */}
          <div>
            <label className="text-xs font-bold text-zinc-700 dark:text-foreground block mb-1">
              Mật khẩu khởi tạo ban đầu <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={pwdRef}
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${fieldCls("password")} font-mono`}
              />
              <button
                type="button"
                title="Tạo mật khẩu ngẫu nhiên 8 ký tự"
                onClick={() => setPassword(generateRandomTempPassword(8))}
                className="p-2 rounded-xl border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted text-zinc-600 dark:text-foreground cursor-pointer shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Sao chép mật khẩu"
                onClick={() => {
                  navigator.clipboard?.writeText(password);
                  toast.success("Đã sao chép mật khẩu khởi tạo!");
                }}
                className="p-2 rounded-xl border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted text-zinc-600 dark:text-foreground cursor-pointer shrink-0"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100 dark:border-border">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-border text-xs font-bold text-zinc-600 dark:text-foreground hover:bg-zinc-50 dark:hover:bg-muted cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white text-xs font-bold shadow-md inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {accountGroup === "supplier"
                  ? "Cấp tài khoản NCC"
                  : "Cấp tài khoản & Khởi tạo"}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
