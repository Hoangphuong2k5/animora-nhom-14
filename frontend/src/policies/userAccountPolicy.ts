import type { PurchaseOrder, PurchaseOrderStatus } from "@/data/managerOpsData";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import { getDisplayBookingStatus } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";

export type SystemRole =
  | "admin"
  | "manager"
  | "vet"
  | "care_staff"
  | "receptionist"
  | "user"
  | "supplier";

export const VALID_V15_SYSTEM_ROLES: readonly SystemRole[] = [
  "admin",
  "manager",
  "vet",
  "care_staff",
  "receptionist",
  "user",
  "supplier",
] as const;

export const INTERNAL_STAFF_ROLES: readonly SystemRole[] = [
  "admin",
  "manager",
  "vet",
  "care_staff",
  "receptionist",
] as const;

export interface SystemUserAccount {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: SystemRole;
  status: "active" | "locked";
  createdAt: string;
  source?: "system" | "web_registered" | "walk_in_upgraded";
  supplierCode?: string;
  supplyCategory?: string;
  leadTimeDays?: number;
  /** Số Chứng chỉ hành nghề (bắt buộc cho Bác sĩ thú y, đã xác minh thủ công ngoài hệ thống) */
  licenseNumber?: string;
  licenseVerifiedExternally?: boolean;
  specialty?: string;
  linkedStaffId?: string;
  baseSalary?: number;
  lockedReason?: string;
  lockedBy?: string;
  lockedAt?: string;
}

export type UserAuditCategory =
  | "create_account"
  | "role_change"
  | "account_lock"
  | "reset_password"
  | "profile_sync";

export interface UserAccountAuditLogEntry {
  id: string;
  category: UserAuditCategory;
  actionLabel: string;
  actorId: string;
  actorName: string;
  targetUserId: string;
  targetUserName: string;
  targetEmail: string;
  beforeState: string;
  afterState: string;
  reason?: string;
  createdAt: string;
}

export interface RoleRbacPermissionItem {
  module: string;
  capability: string;
  level: "allow" | "readonly" | "conditional" | "deny";
  note?: string;
}

export interface RoleMetaInfo {
  role: SystemRole;
  shortCode: string;
  label: string;
  desc: string;
  boundarySummary: string;
  permissions: RoleRbacPermissionItem[];
}

export const ROLE_META_V15: Record<SystemRole, RoleMetaInfo> = {
  admin: {
    role: "admin",
    shortCode: "AD",
    label: "Quản trị viên (Admin)",
    desc: "Quản lý tài khoản 7 vai trò, phân quyền, cấu hình hệ thống & bảng giá dịch vụ, xem dữ liệu & Audit Log",
    boundarySummary:
      "Độc quyền quản trị tài khoản, khóa/mở tài khoản Web, cấu hình bảng giá dịch vụ (/admin/settings) và kiểm toán Audit Log. Các phân hệ vận hành (Lịch hẹn, Nhân sự, Kho, Tài chính, Voucher) chỉ xem.",
    permissions: [
      { module: "Hệ thống", capability: "Quản lý tài khoản & phân quyền 7 Role", level: "allow" },
      { module: "Khách hàng", capability: "Khóa / Mở khóa tài khoản Web có lý do & Audit Log", level: "allow" },
      { module: "Dịch vụ", capability: "Cấu hình bảng giá 4 loài × hạng cân (/admin/settings)", level: "allow" },
      { module: "Vận hành", capability: "Lịch hẹn, Thú cưng, Nhân sự, Kho/Shop, Tài chính, Voucher", level: "readonly" },
      { module: "Quầy / Lương", capability: "Check-in, thu tiền quầy, duyệt nghỉ phép, sửa lương", level: "deny" },
    ],
  },
  manager: {
    role: "manager",
    shortCode: "QL",
    label: "Quản lý (Manager)",
    desc: "Điều phối nhân sự, duyệt nghỉ phép & tạo nghỉ đột xuất, khôi phục thú cưng ẩn, Shop/Kho/PO, sửa lương cấp dưới",
    boundarySummary:
      "Điều hành toàn bộ vận hành hằng ngày. Tuyệt đối KHÔNG thao tác quầy thay Lễ tân, KHÔNG thêm/sửa/xóa bảng giá dịch vụ, KHÔNG tự sửa lương chính mình và KHÔNG khóa tài khoản Web.",
    permissions: [
      { module: "Nhân sự", capability: "Duyệt nghỉ phép thường & Tạo nghỉ đột xuất / Nghỉ gấp LT", level: "allow" },
      { module: "Điều phối", capability: "Đổi nhân sự khi nghỉ đột xuất (PA1/PA2), tạo Ca bổ sung & Khóa slot tạm", level: "allow" },
      { module: "Kho & Shop", capability: "Đóng gói đơn Shop, duyệt đổi trả, nhận & nhập kho PO, duyệt đề xuất BS", level: "allow" },
      { module: "Thú cưng & Voucher", capability: "Khôi phục thú cưng đã ẩn; Tạo/Sửa/Bật-Tắt Voucher 3 phạm vi", level: "allow" },
      { module: "Lương", capability: "Xem/sửa lương cấp dưới (BS, NVCS, LT) có Audit Log", level: "conditional", note: "Chặn cứng tự sửa lương chính mình; không tự tính lương" },
      { module: "Bảng giá & Quầy", capability: "Cấu hình bảng giá dịch vụ; Check-in / Thu tiền quầy; Khóa TK Web", level: "deny" },
    ],
  },
  vet: {
    role: "vet",
    shortCode: "BS",
    label: "Bác sĩ thú y (BS)",
    desc: "Khám lâm sàng (SOAP), kê đơn thuốc điện tử, làm chủ & khóa 4 trường y tế thú cưng, ghi xuất dùng thuốc",
    boundarySummary:
      "Full-time T2–T7 (08:00–17:00). Làm chủ 4 trường y tế & khóa medicalLocked. KHÔNG tạo/xóa thú cưng, KHÔNG tự dời giờ hẹn, KHÔNG thu tiền; sự cố chỉ báo QL nghỉ đột xuất.",
    permissions: [
      { module: "Y khoa", capability: "Phiếu khám SOAP, Sổ sức khỏe & Kê đơn thuốc điện tử", level: "allow" },
      { module: "Thú cưng", capability: "Cập nhật & khóa 4 trường y tế + Xác nhận ghi chú KH 1-click", level: "allow" },
      { module: "Kho thuốc chung", capability: "Xem tồn kho thuốc, ghi xuất dùng lâm sàng & gửi đề xuất kho lên QL", level: "conditional", note: "Không tự xóa sản phẩm" },
      { module: "Nghỉ phép", capability: "Gửi đơn xin nghỉ nguyên ngày trước ≥ 2 ngày (quỹ 4N/tháng)", level: "conditional", note: "Chặn nếu có lịch chọn đích danh" },
      { module: "Quầy / Quản trị", capability: "Tạo/ẩn thú cưng, tự dời lịch, thu tiền, áp voucher", level: "deny" },
    ],
  },
  care_staff: {
    role: "care_staff",
    shortCode: "NVCS",
    label: "NV Chăm sóc (NVCS)",
    desc: "Thực hiện mọi dịch vụ chăm sóc (tiến trình 4 bước), xem hồ sơ & lưu ý y khoa BS, xin nghỉ phép",
    boundarySummary:
      "Full-time T2–T7 (08:00–17:00), làm mọi dịch vụ chăm sóc (không bảng kỹ năng, không lưu trú qua đêm). Bị chặn tuyệt đối Sổ sức khỏe, Kê đơn thuốc và Kho thuốc.",
    permissions: [
      { module: "Chăm sóc & Spa", capability: "Cập nhật tiến trình 4 bước (Tiếp nhận → Đang làm → Hoàn thiện → Xong)", level: "allow" },
      { module: "Thú cưng", capability: "Xem hồ sơ thú cưng & khung Lưu ý Y khoa từ BS", level: "readonly" },
      { module: "Nghỉ phép", capability: "Gửi đơn xin nghỉ nguyên ngày trước ≥ 2 ngày (quỹ 4N/tháng)", level: "conditional", note: "Chặn nếu có lịch chọn đích danh" },
      { module: "Y khoa & Kho", capability: "Sổ sức khỏe, Kê đơn thuốc, Kho thuốc, Thu tiền, Tự dời lịch", level: "deny" },
    ],
  },
  receptionist: {
    role: "receptionist",
    shortCode: "LT",
    label: "Lễ tân (LT)",
    desc: "Tiếp nhận khách vãng lai, đặt lịch tại quầy, check-in, dời 30p, cân thực tế, thu tiền dịch vụ & đơn thuốc theo ca",
    boundarySummary:
      "Độc quyền thao tác quầy & dùng tài khoản riêng (không đăng nhập TK khách). KHÔNG bán lẻ phụ kiện Shop tại quầy, KHÔNG kê đơn, KHÔNG quản lý kho, KHÔNG gỡ khóa Trả sau.",
    permissions: [
      { module: "Khách & Thú cưng", capability: "Tạo khách vãng lai/bé 4 loài nhanh, nâng cấp lên Tài khoản Web", level: "conditional", note: "Cân/dị ứng gắn nhãn 'do khách khai'" },
      { module: "Đặt lịch & Quầy", capability: "Đặt/Hủy/Đổi lịch quầy, Check-in, Dời 30p (1 lần), Hoàn tác Không đến", level: "allow" },
      { module: "Thu ngân", capability: "Nhập cân thực tế tính giá, thu dịch vụ & đơn thuốc gắn ca, xuất hóa đơn, áp hộ Voucher", level: "allow" },
      { module: "Nghỉ phép", capability: "Xin nghỉ gọn nhẹ từ ngày mai trở đi (4N/tháng, không khóa slot khách)", level: "conditional" },
      { module: "Kho / Y khoa / Dashboard", capability: "Quản lý kho, bán lẻ phụ kiện Shop, kê đơn, xem Dashboard, duyệt nghỉ", level: "deny" },
    ],
  },
  user: {
    role: "user",
    shortCode: "KH",
    label: "Khách hàng (KH)",
    desc: "Tạo/ẩn thú cưng 4 loài, đặt/hủy/đổi lịch Online (≥ 3h), thanh toán PayOS/COD, mua Shop, xem sổ sức khỏe",
    boundarySummary:
      "Chỉ thao tác trên hồ sơ & đơn của chính mình. Không sửa 4 trường y tế khi BS đã khóa (chỉ thêm customerNotes); bị khóa Trả sau khi đạt ≥ 2 violation / 90 ngày.",
    permissions: [
      { module: "Thú cưng", capability: "Tạo/Ẩn thú cưng (4 loài: Chó, Mèo, Chuột, Thỏ) & thêm ghi chú bổ sung", level: "conditional", note: "Chặn ẩn khi đang có lịch Đã đến/Đang làm hoặc hóa đơn chưa thu" },
      { module: "Đặt lịch & Shop", capability: "Đặt lịch Online (≥ 3h, giữ chỗ 10p), Mua hàng Shop & Áp Voucher / PA2 15%", level: "allow" },
      { module: "Sổ sức khỏe", capability: "Xem lịch sử khám SOAP, tiêm phòng & mua thuốc theo đơn BS", level: "readonly" },
      { module: "Nội bộ", capability: "Mọi màn hình Quản lý / Admin / Chuyên viên / Quầy LT / NCC", level: "deny" },
    ],
  },
  supplier: {
    role: "supplier",
    shortCode: "SUP",
    label: "Nhà cung cấp (SUP)",
    desc: "Xác nhận/từ chối đơn nhập hàng của mình, chuyển Đang giao từng đợt, quản lý danh mục & tồn cung ứng riêng",
    boundarySummary:
      "Cô lập hoàn toàn: chỉ xem đơn nhập (đã gửi trở lên, ẩn đơn Nháp) và danh mục hàng hóa thuộc đúng doanh nghiệp mình. Không chỉnh sửa SL đơn đã gửi (chỉ Xác nhận hoặc Từ chối kèm lý do).",
    permissions: [
      { module: "Đơn nhập hàng (PO)", capability: "Xem, Xác nhận / Từ chối (có lý do) & cập nhật Đang giao (gồm đợt giao bù)", level: "conditional", note: "Chỉ thấy đơn của chính mình, ẩn đơn Nháp" },
      { module: "Danh mục NCC", capability: "Quản lý danh mục, tồn sẵn có & giá nhập cung ứng riêng (/supplier/catalog)", level: "allow" },
      { module: "Khác", capability: "Kho chung phòng khám, thông tin khách hàng, lịch hẹn, tài chính", level: "deny" },
    ],
  },
};

const OPEN_PO_STATUSES = new Set<PurchaseOrderStatus>([
  "sent",
  "supplier_adjusted",
  "supplier_confirmed",
  "delivering",
  "received_at_dock",
  "received_partial",
]);

const ACTIVE_BOOKING_STATUSES = new Set([
  "Đã xác nhận",
  "Đã đến",
  "Đang làm",
]);

export interface AccountActionGuardResult {
  allowed: boolean;
  reason?: string;
  blockingRefs?: string[];
}

function findActiveBookingsForStaff(
  target: SystemUserAccount,
  bookings: ExtendedBooking[]
): string[] {
  const nameLower = target.fullName.trim().toLowerCase();
  const staffId = (target.linkedStaffId || target.id || "").toLowerCase();
  const matchedCodes: string[] = [];

  for (const b of bookings) {
    const displayStatus = getDisplayBookingStatus(b);
    if (!ACTIVE_BOOKING_STATUSES.has(displayStatus)) continue;
    const staffNameLower = (b.staffName || b.doctorName || "").trim().toLowerCase();
    const bStaffId = ((b as { staffId?: string }).staffId || b.doctorId || "")
      .trim()
      .toLowerCase();
    const isMatch =
      (staffId && bStaffId && bStaffId === staffId) ||
      (staffNameLower &&
        (staffNameLower === nameLower ||
          staffNameLower.includes(nameLower) ||
          nameLower.includes(staffNameLower)));
    if (isMatch) {
      matchedCodes.push(b.code || b.id);
    }
  }
  return matchedCodes;
}

function findOpenPurchaseOrdersForSupplier(
  target: SystemUserAccount,
  purchaseOrders: PurchaseOrder[]
): string[] {
  const nameLower = target.fullName.trim().toLowerCase();
  const codes: string[] = [];
  for (const po of purchaseOrders) {
    if (!OPEN_PO_STATUSES.has(po.status)) continue;
    if (po.supplierName.trim().toLowerCase() === nameLower) {
      codes.push(po.code);
    }
  }
  return codes;
}

/**
 * BR-USR-04 / EC-USR-01..04:
 * Guard 2 lớp kiểm tra an toàn trước khi Khóa/Mở hoặc Đổi vai trò tài khoản.
 */
export function evaluateAccountActionGuard(params: {
  action: "lock_toggle" | "role_change";
  target: SystemUserAccount;
  allUsers: SystemUserAccount[];
  actorId?: string | null;
  actorEmail?: string | null;
  newRole?: SystemRole;
  bookings?: ExtendedBooking[];
  purchaseOrders?: PurchaseOrder[];
}): AccountActionGuardResult {
  const { action, target, allUsers, actorId, actorEmail, newRole } = params;
  const isSelf =
    (actorId && target.id === actorId) ||
    (actorEmail && target.email.toLowerCase() === actorEmail.trim().toLowerCase());

  if (isSelf) {
    return {
      allowed: false,
      reason: "Không thể tự khóa hoặc tự thay đổi vai trò của tài khoản đang đăng nhập.",
    };
  }

  const activeAdmins = allUsers.filter(
    (u) => u.role === "admin" && u.status === "active"
  );
  if (target.role === "admin") {
    if (action === "role_change") {
      return {
        allowed: false,
        reason: "Không thể thay đổi vai trò của tài khoản Quản trị viên (Admin).",
      };
    }
    if (target.status === "active" && activeAdmins.length <= 1) {
      return {
        allowed: false,
        reason: "Hệ thống bắt buộc duy trì ít nhất 1 tài khoản Admin đang hoạt động.",
      };
    }
  }

  if (action === "role_change") {
    if (target.role === "manager") {
      return {
        allowed: false,
        reason: "Không thể hạ quyền hoặc đổi vai trò trực tiếp của tài khoản Quản lý (Manager).",
      };
    }
    if (!newRole || newRole === target.role) {
      return { allowed: false, reason: "Vui lòng chọn vai trò mới khác với vai trò hiện tại." };
    }
    if (newRole === "admin") {
      return {
        allowed: false,
        reason: "Không cho phép nâng trực tiếp tài khoản thường lên Quản trị viên (Admin).",
      };
    }
    if (
      newRole === "vet" &&
      (target.role === "user" || target.role === "supplier" || !target.licenseNumber)
    ) {
      return {
        allowed: false,
        reason:
          "Tài khoản Bác sĩ thú y bắt buộc tạo mới qua quy trình xác minh văn bằng & Số CCHN thủ công ngoài hệ thống.",
      };
    }
    if (target.role === "supplier") {
      const openPos = findOpenPurchaseOrdersForSupplier(
        target,
        params.purchaseOrders || []
      );
      if (openPos.length > 0) {
        return {
          allowed: false,
          reason: `Nhà cung cấp này đang có ${openPos.length} đơn nhập hàng mở (${openPos.slice(0, 3).join(", ")}). Vui lòng hoàn tất hoặc đóng đơn nhập trước khi đổi vai trò.`,
          blockingRefs: openPos,
        };
      }
    }
  }

  if (
    (target.role === "vet" || target.role === "care_staff") &&
    (action === "role_change" || (action === "lock_toggle" && target.status === "active"))
  ) {
    const activeBookingCodes = findActiveBookingsForStaff(
      target,
      params.bookings || []
    );
    if (activeBookingCodes.length > 0) {
      return {
        allowed: false,
        reason: `Nhân sự này đang phụ trách ${activeBookingCodes.length} lịch hẹn hiệu lực (${activeBookingCodes.slice(0, 3).join(", ")}). Yêu cầu Quản lý điều phối chuyển ca trước khi thực hiện.`,
        blockingRefs: activeBookingCodes,
      };
    }
  }

  return { allowed: true };
}

export interface NewAccountFormInput {
  fullName: string;
  email: string;
  phone: string;
  role: Exclude<SystemRole, "admin" | "user">;
  password: string;
  supplierCode?: string;
  supplyCategory?: string;
  leadTimeDays?: number;
  licenseNumber?: string;
  licenseVerifiedExternally?: boolean;
  specialty?: string;
  baseSalary?: number;
}

export interface NewAccountValidationResult {
  valid: boolean;
  error?: string;
  field?:
    | "fullName"
    | "email"
    | "phone"
    | "password"
    | "supplierCode"
    | "licenseNumber"
    | "licenseVerifiedExternally";
}

export function validateNewAccountInput(
  input: NewAccountFormInput,
  existingUsers: SystemUserAccount[]
): NewAccountValidationResult {
  const name = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const normPhone = normalizeVietnamPhone(input.phone || "");
  const password = input.password.trim();

  if (name.length < 2) {
    return { valid: false, field: "fullName", error: "Vui lòng nhập họ tên hoặc tên doanh nghiệp (≥ 2 ký tự)." };
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, field: "email", error: "Vui lòng nhập địa chỉ email đăng nhập hợp lệ." };
  }
  if (existingUsers.some((u) => u.email.trim().toLowerCase() === email)) {
    return { valid: false, field: "email", error: `Email "${email}" đã tồn tại trong hệ thống.` };
  }

  if (input.role !== "supplier") {
    if (normPhone.length !== 10) {
      return { valid: false, field: "phone", error: "Số điện thoại nhân sự phải đủ 10 chữ số hợp lệ (VN)." };
    }
  } else if (input.phone.trim() && input.phone.replace(/\D/g, "").length < 9) {
    return { valid: false, field: "phone", error: "Số điện thoại đối tác không hợp lệ." };
  }

  if (
    normPhone.length === 10 &&
    existingUsers.some((u) => normalizeVietnamPhone(u.phone || "") === normPhone)
  ) {
    return { valid: false, field: "phone", error: `Số điện thoại "${normPhone}" đã gắn với một tài khoản khác.` };
  }

  if (password.length < 6) {
    return { valid: false, field: "password", error: "Mật khẩu khởi tạo phải có tối thiểu 6 ký tự." };
  }

  if (input.role === "supplier" && input.supplierCode?.trim()) {
    const codeUpper = input.supplierCode.trim().toUpperCase();
    if (
      existingUsers.some(
        (u) => (u.supplierCode || "").trim().toUpperCase() === codeUpper
      )
    ) {
      return { valid: false, field: "supplierCode", error: `Mã NCC "${codeUpper}" đã tồn tại.` };
    }
  }

  if (input.role === "vet") {
    if (!input.licenseNumber || input.licenseNumber.trim().length < 5) {
      return {
        valid: false,
        field: "licenseNumber",
        error: "Bắt buộc nhập Số Chứng chỉ hành nghề (CCHN) đã xác minh cho Bác sĩ thú y.",
      };
    }
    if (!input.licenseVerifiedExternally) {
      return {
        valid: false,
        field: "licenseVerifiedExternally",
        error:
          "Bắt buộc xác nhận đã kiểm tra bằng cấp & CCHN thủ công ngoài hệ thống trước khi cấp tài khoản Bác sĩ.",
      };
    }
  }

  return { valid: true };
}

export function generateRandomTempPassword(length = 8): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function escapeCsvCellSafe(value: unknown): string {
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  const neutralized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildUsersListCsv(users: SystemUserAccount[]): string {
  const headers = [
    "Mã TK",
    "Họ tên / Doanh nghiệp",
    "Email",
    "Số điện thoại",
    "Vai trò",
    "Trạng thái",
    "Mã NCC / Số CCHN",
    "Ngày tạo",
    "Lý do khóa",
  ];
  const rows = users.map((u) =>
    [
      u.id,
      u.fullName,
      u.email,
      u.phone || "",
      ROLE_META_V15[u.role].label,
      u.status === "active" ? "Đang hoạt động" : "Đã khóa",
      u.supplierCode || u.licenseNumber || "",
      u.createdAt,
      u.status === "locked" ? u.lockedReason || "" : "",
    ]
      .map(escapeCsvCellSafe)
      .join(",")
  );
  return `\uFEFF${[headers.map(escapeCsvCellSafe).join(","), ...rows].join("\n")}`;
}

export function buildUserAuditLogsCsv(logs: UserAccountAuditLogEntry[]): string {
  const headers = [
    "Thời gian",
    "Nhóm sự kiện",
    "Hành động",
    "Người thao tác",
    "Tài khoản đích",
    "Email",
    "Trước",
    "Sau",
    "Lý do",
  ];
  const rows = logs.map((l) =>
    [
      l.createdAt,
      l.category,
      l.actionLabel,
      l.actorName,
      l.targetUserName,
      l.targetEmail,
      l.beforeState,
      l.afterState,
      l.reason || "",
    ]
      .map(escapeCsvCellSafe)
      .join(",")
  );
  return `\uFEFF${[headers.map(escapeCsvCellSafe).join(","), ...rows].join("\n")}`;
}
