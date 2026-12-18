import {
  EXPERT_TYPE_PROTECTED_ROUTES,
  EXPERT_TYPES,
  ROLE_PROTECTED_ROUTES,
  ROLES,
  type ExpertType,
  type ExpertTypeRouteRule,
  type Role,
  type RoutePermissionRule,
} from "@/constants/roles.constant";
import type { User } from "@/types/auth.type";

const BE_ROLE_MAP: Record<string, Role> = {
  // 7 SQL Server Role Codes (Animora.sql dbo.users.role_code)
  kh: ROLES.USER,
  bs: ROLES.EXPERT,
  nvcs: ROLES.EXPERT,
  lt: ROLES.RECEPTIONIST,
  ql: ROLES.MANAGER,
  ad: ROLES.ADMIN,
  sup: ROLES.SUPPLIER,
  // Chuẩn tên đầy đủ / PascalCase đã lowercase
  customer: ROLES.USER,
  doctor: ROLES.EXPERT,
  vet: ROLES.EXPERT,
  carestaff: ROLES.EXPERT,
  care_staff: ROLES.EXPERT,
  groomer: ROLES.EXPERT,
  receptionist: ROLES.RECEPTIONIST,
  manager: ROLES.MANAGER,
  admin: ROLES.ADMIN,
  supplier: ROLES.SUPPLIER,
  // Aliases tương thích ngược
  owner: ROLES.USER,
  staff: ROLES.EXPERT,
  warehouse: ROLES.MANAGER,
  support: ROLES.MANAGER,
};

/**
 * Xác định loại chuyên viên (`vet` cho Bác sĩ `BS`, `groomer` cho NV Chăm sóc `NVCS`).
 */
export function resolveExpertType(
  user: User | null | undefined
): ExpertType | undefined {
  if (!user) return undefined;
  const direct = String(user.expertType ?? "").trim().toLowerCase();
  if (
    direct === EXPERT_TYPES.VET ||
    direct === EXPERT_TYPES.GROOMER ||
    direct === EXPERT_TYPES.TRAINER
  ) {
    return direct as ExpertType;
  }

  const staffRole = String(user.staff_role ?? "").trim().toLowerCase();
  const roleCode = String(user.role_code ?? "").trim().toLowerCase();
  const rawRole = String(user.role ?? "").trim().toLowerCase();
  const candidate = staffRole || roleCode || rawRole;

  if (candidate === "bs" || candidate === "doctor" || candidate === "vet") {
    return EXPERT_TYPES.VET;
  }
  if (
    candidate === "nvcs" ||
    candidate === "care_staff" ||
    candidate === "carestaff" ||
    candidate === "groomer"
  ) {
    return EXPERT_TYPES.GROOMER;
  }
  return undefined;
}

/**
 * Xác định Role chuẩn của người dùng:
 * 1. Ánh xạ chuẩn Role từ Backend (7 mã SQL KH/BS/NVCS/LT/QL/AD/SUP và aliases).
 * 2. Hỗ trợ biến `NEXT_PUBLIC_ADMIN_EMAILS` cho API chưa trả trường `role`.
 * 3. Mặc định an toàn là `ROLES.USER` ("user").
 */
export function resolveUserRole(user: User | null | undefined): Role {
  if (!user) return ROLES.USER;

  const candidates = [
    String(user.role_code ?? "").trim().toLowerCase(),
    String(user.role ?? "").trim().toLowerCase(),
  ].filter(Boolean);

  const validRoles = Object.values(ROLES) as string[];
  for (const rawRole of candidates) {
    if (validRoles.includes(rawRole)) {
      return rawRole as Role;
    }
    if (rawRole in BE_ROLE_MAP) {
      return BE_ROLE_MAP[rawRole];
    }
  }

  const adminEmailsRaw = process.env.NEXT_PUBLIC_ADMIN_EMAILS || "";
  if (adminEmailsRaw && user.email) {
    const adminEmails = adminEmailsRaw
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    if (adminEmails.includes(user.email.toLowerCase())) {
      return ROLES.ADMIN;
    }
  }

  return ROLES.USER;
}

/**
 * Kiểm tra người dùng có thuộc danh sách các Role được phép hay không.
 */
export function hasRole(
  user: User | null | undefined,
  allowedRoles: readonly Role[]
): boolean {
  if (!user) return false;
  if (allowedRoles.length === 0) return true;
  const userRole = resolveUserRole(user);
  return allowedRoles.includes(userRole);
}

/**
 * Người dùng có phải Bác sĩ thú y (expert + expertType "vet") hay không.
 */
export function isVetUser(user: User | null | undefined): boolean {
  return (
    !!user &&
    resolveUserRole(user) === ROLES.EXPERT &&
    user.expertType === EXPERT_TYPES.VET
  );
}

/**
 * Tìm quy tắc giới hạn theo loại chuyên viên (ví dụ `/expert/prescriptions` chỉ dành cho bác sĩ).
 */
export function findExpertTypeRouteRule(
  pathname: string
): ExpertTypeRouteRule | undefined {
  return EXPERT_TYPE_PROTECTED_ROUTES.find(
    (rule) =>
      pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)
  );
}

/**
 * Tìm quy tắc phân quyền khớp với đường dẫn hiện tại (khớp chính xác hoặc theo prefix `/admin/...`).
 */
export function findMatchedRouteRule(
  pathname: string
): RoutePermissionRule | undefined {
  return ROLE_PROTECTED_ROUTES.find(
    (rule) =>
      pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)
  );
}

