import type { UserAccount } from "@/types/animora.type";
import type {
  ExpertShift,
  ExpertStoreState,
} from "@/types/expert.type";
import type { PurchaseOrder, PurchaseOrderStatus } from "@/data/managerOpsData";
import {
  SUPPLIER_PROFILES_STORAGE_KEY,
  SUPPLIER_SYNC_EVENT,
  SEED_SUPPLIER_PROFILES,
  type SupplierProfile,
} from "@/data/supplierPortalData";
import type { StaffItem } from "@/components/admin/staff/staffData";
import type { CustomerProfile } from "@/components/admin/customers/customersData";
import { INITIAL_CUSTOMERS } from "@/components/admin/customers/customersData";
import {
  getDisplayBookingStatus,
  type ExtendedBooking,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";
import {
  CUSTOMER_DIRECTORY_SYNC_EVENT,
  CUSTOMER_LOCK_META_STORAGE_KEY,
  EXPERT_SYNC_EVENT,
  SALARY_STORAGE_KEY,
  SALARY_SYNC_EVENT,
  STAFF_AUDIT_SYNC_EVENT,
  readCustomerLockMetaMap,
  readStaffSalaries,
  writeExpertStore,
  type StaffSalaryRecord,
} from "@/utils/clinicalSync";
import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import { getTodayLocalIso } from "@/utils/dateFormat";
import { isSundayDateIso } from "@/utils/expertPolicy";

export const ADMIN_USERS_STORAGE_KEY = "animora_admin_user_list_v3";
export const ADMIN_USERS_SYNC_EVENT = "animora_admin_users_sync";
export const USER_ACCOUNT_AUDIT_STORAGE_KEY = "animora_admin_user_audit_v1";
export const USER_ACCOUNT_AUDIT_SYNC_EVENT = "animora_admin_user_audit_sync";
export const DYNAMIC_STAFF_STORAGE_KEY = "animora_dynamic_staff_profiles_v1";
const CUSTOMERS_STORAGE_KEY = "animora_customers_v2";
const WEB_USERS_STORAGE_KEY = "animora_users_v2";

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
    desc: "Tiếp nhận khách vãng lai, đặt lịch POS, check-in, dời 30p, cân thực tế, thu tiền dịch vụ & đơn thuốc theo ca",
    boundarySummary:
      "Độc quyền thao tác quầy & dùng tài khoản riêng (không đăng nhập TK khách). KHÔNG bán lẻ phụ kiện Shop tại quầy, KHÔNG kê đơn, KHÔNG quản lý kho, KHÔNG gỡ khóa Trả sau.",
    permissions: [
      { module: "Khách & Thú cưng", capability: "Tạo khách vãng lai/bé 4 loài nhanh, nâng cấp lên Tài khoản Web", level: "conditional", note: "Cân/dị ứng gắn nhãn 'do khách khai'" },
      { module: "POS & Quầy", capability: "Đặt/Hủy/Đổi lịch quầy, Check-in, Dời 30p (1 lần), Hoàn tác Không đến", level: "allow" },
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

/**
 * BR-USR-01:
 * 1 nguồn chuẩn duy nhất cho 7 Role v1.5 dùng chung giữa `/admin/users` và Dashboard `/admin` (`dashboardPolicy.ts`).
 */
export const DEFAULT_SYSTEM_USERS_V15: SystemUserAccount[] = [
  {
    id: "admin-root",
    fullName: "Animora Administrator",
    email: "admin@animora.vn",
    phone: "0900000001",
    role: "admin",
    status: "active",
    createdAt: "2026-01-01",
    source: "system",
  },
  {
    id: "manager-root",
    fullName: "Animora Manager",
    email: "manager@animora.vn",
    phone: "0908888999",
    role: "manager",
    status: "active",
    createdAt: "2026-01-05",
    source: "system",
  },
  {
    id: "exp-vet-01",
    linkedStaffId: "exp-vet-01",
    fullName: "BS. Lê Huy Hoàng",
    email: "vet@animora.vn",
    phone: "0912345678",
    role: "vet",
    status: "active",
    createdAt: "2026-01-08",
    source: "system",
    licenseNumber: "CCHN-TY-79-002488",
    licenseVerifiedExternally: true,
    specialty: "Khám lâm sàng nội khoa, Phẫu thuật mô mềm & Tiêm chủng",
    baseSalary: 18500000,
  },
  {
    id: "exp-vet-02",
    linkedStaffId: "exp-vet-02",
    fullName: "BS. Ngô Phước Toàn",
    email: "vet.toan@animora.vn",
    phone: "0977889900",
    role: "vet",
    status: "active",
    createdAt: "2026-01-08",
    source: "system",
    licenseNumber: "CCHN-TY-79-003112",
    licenseVerifiedExternally: true,
    specialty: "Nội khoa Thú nhỏ, Tiêm chủng Vaccine & Hồi sức",
    baseSalary: 17000000,
  },
  {
    id: "exp-vet-03",
    linkedStaffId: "exp-vet-03",
    fullName: "BS. Nguyễn Thúc Hoàng Phương",
    email: "vet.phuong@animora.vn",
    phone: "0905667889",
    role: "vet",
    status: "active",
    createdAt: "2026-01-09",
    source: "system",
    licenseNumber: "CCHN-TY-79-004019",
    licenseVerifiedExternally: true,
    specialty: "Da liễu Thú nhỏ, Nha khoa & Siêu âm chẩn đoán",
    baseSalary: 17500000,
  },
  {
    id: "exp-spa-01",
    linkedStaffId: "exp-spa-01",
    fullName: "Phan Thị Đình Thùy",
    email: "care.thuy@animora.vn",
    phone: "0909112233",
    role: "care_staff",
    status: "active",
    createdAt: "2026-01-12",
    source: "system",
    specialty: "Grooming tạo kiểu, Tắm thảo mộc & Vệ sinh chuyên sâu",
    baseSalary: 10500000,
  },
  {
    id: "exp-spa-02",
    linkedStaffId: "exp-spa-02",
    fullName: "Nguyễn Văn Tuấn Anh",
    email: "care.tuananh@animora.vn",
    phone: "0934556778",
    role: "care_staff",
    status: "active",
    createdAt: "2026-01-12",
    source: "system",
    specialty: "Tắm sấy giống chó lớn, Spa phục hồi lông & Chăm sóc móng",
    baseSalary: 10000000,
  },
  {
    id: "rec-01",
    linkedStaffId: "rec-01",
    fullName: "LT. Trần Ngọc Bảo Trâm",
    email: "receptionist@animora.vn",
    phone: "0987654321",
    role: "receptionist",
    status: "active",
    createdAt: "2026-01-25",
    source: "system",
    specialty: "Tiếp đón khách vãng lai, POS đặt lịch, Check-in & Thu ngân ca",
    baseSalary: 9500000,
  },
  {
    id: "user-demo-owner",
    fullName: "Phan Thị Đinh Thùy",
    email: "phanthidinhthuy6@gmail.com",
    phone: "0337203332",
    role: "user",
    status: "active",
    createdAt: "2026-01-15",
    source: "web_registered",
  },
  {
    id: "user-minhanh",
    fullName: "Nguyễn Minh Anh",
    email: "minhanh@animora.vn",
    phone: "0901234567",
    role: "user",
    status: "active",
    createdAt: "2026-02-01",
    source: "web_registered",
  },
  {
    id: "sup-1",
    fullName: "Công ty TNHH Royal Canin Việt Nam",
    email: "b2b.vn@royalcanin.com",
    phone: "02838224455",
    role: "supplier",
    status: "active",
    createdAt: "2026-01-20",
    source: "system",
    supplierCode: "SUP-ROYAL",
    supplyCategory: "Thức ăn hạt & Dinh dưỡng thú y",
    leadTimeDays: 3,
  },
  {
    id: "sup-2",
    fullName: "Công ty CP Dược Thú Y Vemedim",
    email: "supply@vemedim.vn",
    phone: "02839101122",
    role: "supplier",
    status: "active",
    createdAt: "2026-01-22",
    source: "system",
    supplierCode: "SUP-VMD",
    supplyCategory: "Thuốc kê đơn, Vắc-xin & Chăm sóc y tế",
    leadTimeDays: 2,
  },
  {
    id: "sup-3",
    fullName: "Petcare Accessories Co.",
    email: "orders@petcare-acc.vn",
    phone: "02437728899",
    role: "supplier",
    status: "active",
    createdAt: "2026-01-24",
    source: "system",
    supplierCode: "SUP-PETCARE",
    supplyCategory: "Phụ kiện, Đồ chơi & Trang thiết bị",
    leadTimeDays: 4,
  },
];

const SEED_USER_AUDIT_LOGS: UserAccountAuditLogEntry[] = [
  {
    id: "usr-aud-seed-1",
    category: "create_account",
    actionLabel: "Cấp tài khoản Bác sĩ thú y (Đã xác minh CCHN thủ công)",
    actorId: "admin-root",
    actorName: "Animora Administrator",
    targetUserId: "exp-vet-01",
    targetUserName: "BS. Lê Huy Hoàng",
    targetEmail: "vet@animora.vn",
    beforeState: "Chưa có tài khoản",
    afterState: "Bác sĩ thú y (BS) · CCHN-TY-79-002488 · Hoạt động",
    reason: "Đã đối chiếu bằng Bác sĩ Thú y và CCHN gốc ngoài hệ thống",
    createdAt: "2026-01-08 09:00",
  },
  {
    id: "usr-aud-seed-2",
    category: "create_account",
    actionLabel: "Cấp tài khoản Nhà cung cấp (SUP)",
    actorId: "admin-root",
    actorName: "Animora Administrator",
    targetUserId: "sup-3",
    targetUserName: "Petcare Accessories Co.",
    targetEmail: "orders@petcare-acc.vn",
    beforeState: "Chưa có tài khoản",
    afterState: "Nhà cung cấp (SUP-PETCARE) · Đồng bộ Cổng NCC",
    reason: "Ký hợp đồng cung ứng phụ kiện và đồ chơi thú cưng năm 2026",
    createdAt: "2026-01-24 14:15",
  },
];

const OPEN_PO_STATUSES = new Set<PurchaseOrderStatus>([
  "sent",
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

function isValidSystemRole(raw: unknown): raw is SystemRole {
  return (
    typeof raw === "string" &&
    (VALID_V15_SYSTEM_ROLES as readonly string[]).includes(raw)
  );
}

function formatLocalTimestampNow(now: Date = new Date()): string {
  const dateIso = getTodayLocalIso(now);
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${dateIso} ${hh}:${mm}`;
}

/**
 * EC-USR-10:
 * Chuẩn hóa danh sách tài khoản cũ trong localStorage sang đúng 7 Role v1.5:
 * - Loại bỏ role ngoài phạm vi (`shelter`, `trainer`).
 * - Đổi `"Lễ Tân Quầy Animora"` -> `"LT. Trần Ngọc Bảo Trâm"`, chuẩn hóa ID/CCHN 3 BS.
 * - Đồng bộ đủ 3 NCC (`Royal Canin`, `Vemedim`, `Petcare Accessories Co.`).
 */
export function migrateLegacyAdminUsersV15(
  rawUsers: Array<Omit<Partial<SystemUserAccount>, "role"> & { role?: string }>
): SystemUserAccount[] {
  if (!Array.isArray(rawUsers) || rawUsers.length === 0) {
    return [...DEFAULT_SYSTEM_USERS_V15];
  }

  const migrated: SystemUserAccount[] = [];
  const seenEmails = new Set<string>();

  for (const item of rawUsers) {
    if (!item || !item.email || !isValidSystemRole(item.role)) continue;
    let email = item.email.trim().toLowerCase();
    let fullName = (item.fullName || "").trim() || email;
    let id = item.id || `usr-${email}`;
    let licenseNumber = item.licenseNumber;
    let licenseVerifiedExternally = item.licenseVerifiedExternally;
    let linkedStaffId = item.linkedStaffId;
    let supplierCode = item.supplierCode;
    const supplyCategory = item.supplyCategory;
    let leadTimeDays = item.leadTimeDays;
    let phone = item.phone;

    // Chuẩn hóa bản ghi cũ từ seed v1.3/v1.4
    if (
      item.role === "receptionist" &&
      (fullName.toLowerCase().includes("lễ tân quầy") || email === "receptionist@animora.vn")
    ) {
      id = "rec-01";
      linkedStaffId = "rec-01";
      fullName = "LT. Trần Ngọc Bảo Trâm";
    }
    if (email === "vet.thuy@animora.vn" || id === "vet-thuy") {
      id = "exp-vet-01";
      linkedStaffId = "exp-vet-01";
      email = "vet@animora.vn";
      licenseNumber = licenseNumber || "CCHN-TY-79-002488";
      licenseVerifiedExternally = true;
    }
    if (id === "vet-toan" || email === "vet.toan@animora.vn") {
      id = "exp-vet-02";
      linkedStaffId = "exp-vet-02";
      licenseNumber = licenseNumber || "CCHN-TY-79-003112";
      licenseVerifiedExternally = true;
    }
    if (id === "vet-phuong" || email === "vet.phuong@animora.vn") {
      id = "exp-vet-03";
      linkedStaffId = "exp-vet-03";
      licenseNumber = licenseNumber || "CCHN-TY-79-004019";
      licenseVerifiedExternally = true;
    }
    if (id === "care-thuy") {
      id = "exp-spa-01";
      linkedStaffId = "exp-spa-01";
    }
    if (id === "care-tuananh") {
      id = "exp-spa-02";
      linkedStaffId = "exp-spa-02";
    }
    if (email === "partner@royalcanin.vn" || id === "sup-royal") {
      id = "sup-1";
      email = "b2b.vn@royalcanin.com";
      supplierCode = supplierCode || "SUP-ROYAL";
      leadTimeDays = leadTimeDays ?? 3;
      phone = "02838224455";
    }
    if (email === "distribution@vemedim.vn" || id === "sup-vemedim") {
      id = "sup-2";
      email = "supply@vemedim.vn";
      supplierCode = supplierCode || "SUP-VMD";
      leadTimeDays = leadTimeDays ?? 2;
      phone = "02839101122";
    }

    if (seenEmails.has(email)) continue;
    seenEmails.add(email);

    migrated.push({
      id,
      fullName,
      email,
      phone,
      role: item.role,
      status: item.status === "locked" ? "locked" : "active",
      createdAt: item.createdAt || "2026-01-15",
      source: item.source || (item.role === "user" ? "web_registered" : "system"),
      supplierCode,
      supplyCategory,
      leadTimeDays,
      licenseNumber,
      licenseVerifiedExternally,
      specialty: item.specialty,
      linkedStaffId,
      baseSalary: item.baseSalary,
      lockedReason: item.lockedReason,
      lockedBy: item.lockedBy,
      lockedAt: item.lockedAt,
    });
  }

  // Bổ sung tài khoản cốt lõi bị thiếu (như NCC thứ 3 Petcare Accessories Co.)
  for (const canonical of DEFAULT_SYSTEM_USERS_V15) {
    if (!seenEmails.has(canonical.email.toLowerCase())) {
      migrated.push({ ...canonical });
      seenEmails.add(canonical.email.toLowerCase());
    }
  }

  return migrated;
}

/**
 * BR-USR-01:
 * Hợp nhất live danh sách tài khoản 7 Role từ:
 * 1) `animora_admin_user_list_v3` (đã qua auto-migration)
 * 2) Khách hàng Web sống `animora_users_v2` (đăng ký mới / nâng cấp từ quầy LT)
 * 3) Hồ sơ NCC `animora_supplier_profiles_v1`
 * 4) Trạng thái khóa 2 chiều từ `animora_customer_lock_meta_v1`
 */
export function buildUnifiedSystemUsers(params: {
  storedAdminUsers: Array<Omit<Partial<SystemUserAccount>, "role"> & { role?: string }>;
  webUsers?: UserAccount[];
  supplierProfiles?: SupplierProfile[];
  customerLockMetaMap?: Record<
    string,
    { status: "active" | "locked"; reason?: string; updatedBy?: string; updatedAt?: string }
  >;
}): SystemUserAccount[] {
  const base = migrateLegacyAdminUsersV15(params.storedAdminUsers);
  const byEmail = new Map<string, SystemUserAccount>();
  const byPhone = new Map<string, SystemUserAccount>();

  const register = (acc: SystemUserAccount) => {
    const emailKey = acc.email.trim().toLowerCase();
    byEmail.set(emailKey, acc);
    const normPhone = normalizeVietnamPhone(acc.phone || "");
    if (normPhone.length === 10) {
      byPhone.set(normPhone, acc);
    }
  };

  for (const acc of base) {
    register(acc);
  }

  // 2. Hợp nhất khách hàng Web đăng ký mới / nâng cấp từ quầy LT
  for (const wu of params.webUsers || []) {
    if (!wu.email) continue;
    const emailKey = wu.email.trim().toLowerCase();
    const normPhone = normalizeVietnamPhone(wu.phone || "");
    if (byEmail.has(emailKey)) continue;
    if (normPhone.length === 10 && byPhone.has(normPhone)) continue;

    const mappedRole: SystemRole =
      wu.role === "admin" ||
      wu.role === "manager" ||
      wu.role === "vet" ||
      wu.role === "care_staff" ||
      wu.role === "receptionist" ||
      wu.role === "supplier"
        ? wu.role
        : "user";

    register({
      id: wu.id || `web-${emailKey}`,
      fullName: wu.fullName || emailKey,
      email: emailKey,
      phone: normPhone || wu.phone,
      role: mappedRole,
      status: "active",
      createdAt: (wu.createdAt || getTodayLocalIso()).slice(0, 10),
      source: "web_registered",
    });
  }

  // 3. Hợp nhất Supplier Profiles nếu có NCC mới tạo từ nguồn khác
  for (const sp of params.supplierProfiles || []) {
    if (!sp.email) continue;
    const emailKey = sp.email.trim().toLowerCase();
    if (byEmail.has(emailKey)) continue;
    register({
      id: sp.id,
      fullName: sp.name,
      email: emailKey,
      phone: sp.phone.replace(/\D/g, ""),
      role: "supplier",
      status: "active",
      createdAt: "2026-01-20",
      source: "system",
      supplierCode: sp.id.toUpperCase(),
      supplyCategory: sp.specialty,
      leadTimeDays: sp.leadTimeDays,
    });
  }

  // 4. Đồng bộ 2 chiều trạng thái khóa từ /admin/customers (customerLockMetaMap)
  const lockMap = params.customerLockMetaMap || {};
  return Array.from(byEmail.values()).map((acc) => {
    if (acc.role !== "user") return acc;
    const normPhone = normalizeVietnamPhone(acc.phone || "");
    const lockMeta = normPhone ? lockMap[normPhone] : undefined;
    if (!lockMeta) return acc;
    return {
      ...acc,
      status: lockMeta.status,
      lockedReason:
        lockMeta.status === "locked" ? lockMeta.reason || acc.lockedReason : undefined,
      lockedBy: lockMeta.status === "locked" ? lockMeta.updatedBy || acc.lockedBy : undefined,
      lockedAt: lockMeta.status === "locked" ? lockMeta.updatedAt || acc.lockedAt : undefined,
    };
  });
}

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
    // EC-USR-02: Chặn leo thang quyền trực tiếp lên Admin hoặc Bác sĩ thú y (cần xác minh CCHN thủ công)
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
    // EC-USR-04: Chặn đổi vai trò NCC khi đang có PO mở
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

  // EC-USR-03: Chặn Khóa hoặc Đổi vai trò BS/NVCS đang có lịch hẹn hiệu lực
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
  // Supplier specific
  supplierCode?: string;
  supplyCategory?: string;
  leadTimeDays?: number;
  // Internal staff specific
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

/**
 * BR-USR-02 / EC-USR-05 / EC-USR-06:
 * Kiểm tra hợp lệ đầu vào khi cấp tài khoản mới (NCC hoặc Nhân sự nội bộ BS/NVCS/LT/QL).
 */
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

export function readUserAccountAuditLogs(): UserAccountAuditLogEntry[] {
  if (typeof window === "undefined") return SEED_USER_AUDIT_LOGS;
  const saved = safeGetStorage<UserAccountAuditLogEntry[]>(
    USER_ACCOUNT_AUDIT_STORAGE_KEY,
    []
  );
  if (Array.isArray(saved) && saved.length > 0) return saved;
  return SEED_USER_AUDIT_LOGS;
}

export function appendUserAccountAuditLog(
  entry: Omit<UserAccountAuditLogEntry, "id" | "createdAt"> & {
    createdAt?: string;
  }
): UserAccountAuditLogEntry {
  const record: UserAccountAuditLogEntry = {
    ...entry,
    id: `usr-aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    createdAt: entry.createdAt || formatLocalTimestampNow(),
  };
  if (typeof window !== "undefined") {
    const current = readUserAccountAuditLogs();
    safeSetStorage(USER_ACCOUNT_AUDIT_STORAGE_KEY, [record, ...current].slice(0, 200));
    window.dispatchEvent(new Event(USER_ACCOUNT_AUDIT_SYNC_EVENT));
  }
  return record;
}

export function readDynamicStaffProfiles(): StaffItem[] {
  if (typeof window === "undefined") return [];
  const saved = safeGetStorage<StaffItem[]>(DYNAMIC_STAFF_STORAGE_KEY, []);
  return Array.isArray(saved) ? saved : [];
}

function buildInitialFullTimeWeekShifts(
  staffId: string,
  now: Date = new Date()
): ExpertShift[] {
  const dow = now.getDay();
  const mondayOffset = dow === 0 ? 1 : 1 - dow;
  const baseMonday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + mondayOffset
  );
  const shifts: ExpertShift[] = [];
  for (let offset = 0; offset < 6; offset++) {
    const d = new Date(baseMonday);
    d.setDate(baseMonday.getDate() + offset);
    const iso = getTodayLocalIso(d);
    if (isSundayDateIso(iso)) continue;
    shifts.push(
      {
        id: `sh-onboard-${staffId}-${iso}-am`,
        expertId: staffId,
        date: iso,
        shift: "morning",
        shiftType: "fixed",
      },
      {
        id: `sh-onboard-${staffId}-${iso}-pm`,
        expertId: staffId,
        date: iso,
        shift: "afternoon",
        shiftType: "fixed",
      }
    );
  }
  return shifts;
}

function defaultBaseSalaryForRole(role: "vet" | "care_staff" | "receptionist"): number {
  if (role === "vet") return 16500000;
  if (role === "care_staff") return 9500000;
  return 9000000;
}

/**
 * BR-USR-02 & BR-USR-03 (Q6 = Option C):
 * Cấp tài khoản mới + Onboarding tự động liên cổng:
 * - Supplier -> ghi `animora_supplier_profiles_v1` & phát `SUPPLIER_SYNC_EVENT`
 * - BS / NVCS / LT -> ghi `animora_dynamic_staff_profiles_v1`, khởi tạo store lịch T2–T7 (BS/NVCS)
 *   & khởi tạo bản ghi lương cơ bản trong `animora_staff_salaries_v1`
 */
export function provisionNewSystemAccount(params: {
  input: NewAccountFormInput;
  existingUsers: SystemUserAccount[];
  actorId?: string;
  actorName?: string;
  now?: Date;
}): { ok: boolean; error?: string; field?: NewAccountValidationResult["field"]; account?: SystemUserAccount; updatedUsers?: SystemUserAccount[] } {
  const check = validateNewAccountInput(params.input, params.existingUsers);
  if (!check.valid) {
    return { ok: false, error: check.error, field: check.field };
  }

  const now = params.now ?? new Date();
  const todayIso = getTodayLocalIso(now);
  const { input } = params;
  const email = input.email.trim().toLowerCase();
  const normPhone = normalizeVietnamPhone(input.phone || "");
  const cleanPhone = normPhone || input.phone.trim();
  const idPrefix =
    input.role === "supplier"
      ? "sup"
      : input.role === "vet"
      ? "exp-vet"
      : input.role === "care_staff"
      ? "exp-spa"
      : input.role === "receptionist"
      ? "rec"
      : "mgr";
  const newId = `${idPrefix}-${Date.now().toString().slice(-6)}`;
  const supplierCode =
    input.role === "supplier"
      ? input.supplierCode?.trim().toUpperCase() ||
        `SUP-${Math.floor(1000 + Math.random() * 9000)}`
      : undefined;

  const salaryVal =
    input.role === "vet" || input.role === "care_staff" || input.role === "receptionist"
      ? Math.max(
          1000000,
          Math.trunc(input.baseSalary || defaultBaseSalaryForRole(input.role))
        )
      : undefined;

  const newAccount: SystemUserAccount = {
    id: newId,
    linkedStaffId:
      input.role === "vet" || input.role === "care_staff" || input.role === "receptionist"
        ? newId
        : undefined,
    fullName: input.fullName.trim(),
    email,
    phone: cleanPhone || undefined,
    role: input.role,
    status: "active",
    createdAt: todayIso,
    source: "system",
    supplierCode,
    supplyCategory: input.role === "supplier" ? input.supplyCategory || "Thức ăn dinh dưỡng" : undefined,
    leadTimeDays: input.role === "supplier" ? Math.max(1, input.leadTimeDays || 3) : undefined,
    licenseNumber: input.role === "vet" ? input.licenseNumber?.trim() : undefined,
    licenseVerifiedExternally: input.role === "vet" ? Boolean(input.licenseVerifiedExternally) : undefined,
    specialty: input.specialty?.trim() || undefined,
    baseSalary: salaryVal,
  };

  const updatedUsers = [newAccount, ...params.existingUsers];

  if (typeof window !== "undefined") {
    safeSetStorage(ADMIN_USERS_STORAGE_KEY, updatedUsers);

    // 1. Onboarding Supplier -> đồng bộ ngay vào Cổng Nhà cung cấp & /manager/shop
    if (input.role === "supplier") {
      const existingSuppliers = safeGetStorage<SupplierProfile[]>(
        SUPPLIER_PROFILES_STORAGE_KEY,
        SEED_SUPPLIER_PROFILES
      );
      const alreadyExists = existingSuppliers.some(
        (s) =>
          s.email.trim().toLowerCase() === email ||
          s.name.trim().toLowerCase() === newAccount.fullName.toLowerCase()
      );
      if (!alreadyExists) {
        const newProfile: SupplierProfile = {
          id: newId,
          name: newAccount.fullName,
          taxCode: supplierCode || newId.toUpperCase(),
          contactPerson: "Đại diện kinh doanh",
          phone: cleanPhone || "028.0000.0000",
          email,
          address: "Việt Nam (Chờ cập nhật địa chỉ kho)",
          leadTimeDays: newAccount.leadTimeDays ?? 3,
          bankAccount: "Chưa cấu hình tài khoản ngân hàng",
          specialty: newAccount.supplyCategory || "Hàng hóa thú cưng",
          importSlipsCount: 0,
          totalImportValue: 0,
        };
        safeSetStorage(SUPPLIER_PROFILES_STORAGE_KEY, [
          ...existingSuppliers,
          newProfile,
        ]);
      }
      window.dispatchEvent(new Event(SUPPLIER_SYNC_EVENT));
    }

    // 2. Onboarding Nhân sự nội bộ (BS / NVCS / LT) -> hồ sơ động + store lịch T2-T7 + lương khởi điểm
    if (
      input.role === "vet" ||
      input.role === "care_staff" ||
      input.role === "receptionist"
    ) {
      const roleGroup =
        input.role === "vet"
          ? "vet"
          : input.role === "care_staff"
          ? "care"
          : "receptionist";
      const roleType: StaffItem["roleType"] =
        input.role === "vet"
          ? "Bác sĩ thú y"
          : input.role === "care_staff"
          ? "NV Chăm sóc thú cưng"
          : "Lễ tân";

      const dynamicStaff = readDynamicStaffProfiles();
      const newStaffItem: StaffItem = {
        id: newId,
        linkedExpertId: input.role !== "receptionist" ? newId : undefined,
        receptionistStaffId: input.role === "receptionist" ? newId : undefined,
        name: newAccount.fullName,
        avatar:
          input.role === "vet"
            ? "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=150&auto=format&fit=crop&q=80"
            : input.role === "care_staff"
            ? "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"
            : "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80",
        roleGroup,
        roleType,
        employmentType: "full_time",
        specialty:
          newAccount.specialty ||
          (input.role === "vet"
            ? "Khám lâm sàng thú nhỏ & Tiêm phòng"
            : input.role === "care_staff"
            ? "Tắm, cắt tỉa & Spa thú cưng"
            : "Tiếp đón quầy POS & Thu ngân"),
        experience: "Mới tiếp nhận",
        licenseNumber: newAccount.licenseNumber,
        rating: 5.0,
        reviewCount: 0,
        monthlyCases: 0,
        status: "active",
        phone: cleanPhone,
        email,
        certificates:
          input.role === "vet" && newAccount.licenseNumber
            ? [`CCHN ${newAccount.licenseNumber} (AD đã xác minh thủ công)`]
            : ["Hồ sơ nhân sự Full-time T2–T7 đã xác minh"],
        scheduleShifts: [
          "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
          "Chủ Nhật nghỉ cố định • Quỹ nghỉ phép 4 ngày/tháng",
        ],
        recentReviews: [],
      };
      safeSetStorage(DYNAMIC_STAFF_STORAGE_KEY, [...dynamicStaff, newStaffItem]);

      // Khởi tạo store lịch trực Full-time T2–T7 cho BS / NVCS
      if (input.role === "vet" || input.role === "care_staff") {
        const initialStore: ExpertStoreState = {
          version: 2,
          profile: {
            id: newId,
            fullName: newAccount.fullName,
            email,
            phone: cleanPhone,
            avatar: newStaffItem.avatar,
            expertType: input.role === "vet" ? "vet" : "groomer",
            employmentType: "full_time",
            specialties: [newStaffItem.specialty],
            certificates:
              input.role === "vet" && newAccount.licenseNumber
                ? [
                    {
                      id: `cert-${newId}`,
                      name: `Chứng chỉ hành nghề Thú y (${newAccount.licenseNumber})`,
                      issuer: "AD/QL đã xác minh thủ công ngoài hệ thống",
                      year: now.getFullYear(),
                    },
                  ]
                : [],
            licenseNumber: newAccount.licenseNumber,
            licenseVerified: input.role === "vet",
            yearsOfExperience: 1,
            bio: "Nhân sự Full-time T2–T7 khởi tạo từ cổng Quản trị Admin.",
            joinedAt: todayIso,
          },
          appointments: [],
          shifts: buildInitialFullTimeWeekShifts(newId, now),
          shiftRequests: [],
          medicalRecords: [],
          prescriptions: [],
          healthEntries: [],
          weightLogs: [],
          reviews: [],
          notifications: [],
        };
        writeExpertStore(newId, initialStore);
      }

      // Khởi tạo bản ghi lương cơ bản trong `animora_staff_salaries_v1`
      if (salaryVal) {
        const currentSalaries = readStaffSalaries();
        if (!currentSalaries.some((s) => s.userId === newId)) {
          const nextSalary: StaffSalaryRecord = {
            userId: newId,
            fullName: newAccount.fullName,
            role: roleGroup,
            roleLabel:
              roleGroup === "vet"
                ? "Bác sĩ thú y"
                : roleGroup === "care"
                ? "NV Chăm sóc"
                : "Lễ tân",
            baseSalary: salaryVal,
            updatedAt: now.toISOString(),
            updatedBy: params.actorName || "Animora Administrator",
          };
          safeSetStorage(SALARY_STORAGE_KEY, [...currentSalaries, nextSalary]);
        }
        window.dispatchEvent(new Event(SALARY_SYNC_EVENT));
      }

      window.dispatchEvent(new Event(EXPERT_SYNC_EVENT));
      window.dispatchEvent(new Event(STAFF_AUDIT_SYNC_EVENT));
    }

    window.dispatchEvent(new Event(ADMIN_USERS_SYNC_EVENT));
  }

  appendUserAccountAuditLog({
    category: "create_account",
    actionLabel: `Cấp mới tài khoản ${ROLE_META_V15[input.role].label}`,
    actorId: params.actorId || "admin-root",
    actorName: params.actorName || "Animora Administrator",
    targetUserId: newAccount.id,
    targetUserName: newAccount.fullName,
    targetEmail: newAccount.email,
    beforeState: "Chưa có tài khoản",
    afterState:
      input.role === "vet"
        ? `Bác sĩ thú y · CCHN ${newAccount.licenseNumber} (đã xác minh thủ công) · Lịch T2–T7 & Lương khởi điểm`
        : input.role === "supplier"
        ? `Nhà cung cấp (${supplierCode}) · Đồng bộ Cổng NCC`
        : input.role === "manager"
        ? "Quản lý (QL) · Hoạt động"
        : `${ROLE_META_V15[input.role].label} · Khởi tạo lịch T2–T7 & Lương khởi điểm`,
    reason:
      input.role === "vet"
        ? "Admin đã xác minh văn bằng & CCHN thủ công ngoài hệ thống"
        : "Cấp tài khoản vận hành mới theo phân quyền hệ thống",
  });

  return { ok: true, account: newAccount, updatedUsers };
}

/**
 * BR-USR-04 & BR-USR-05:
 * Khóa / Mở khóa tài khoản có Guard 2 lớp, bắt buộc lý do ≥ 5 ký tự,
 * đồng bộ 2 chiều sang `/admin/customers` (nếu là KH Web) & ghi Audit Log.
 */
export function toggleSystemAccountLockWithAudit(params: {
  target: SystemUserAccount;
  allUsers: SystemUserAccount[];
  reason: string;
  actorId?: string | null;
  actorEmail?: string | null;
  actorName?: string;
  bookings?: ExtendedBooking[];
  purchaseOrders?: PurchaseOrder[];
}): { ok: boolean; error?: string; updatedUsers?: SystemUserAccount[]; nextStatus?: "active" | "locked" } {
  const guard = evaluateAccountActionGuard({
    action: "lock_toggle",
    target: params.target,
    allUsers: params.allUsers,
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    bookings: params.bookings,
    purchaseOrders: params.purchaseOrders,
  });
  if (!guard.allowed) return { ok: false, error: guard.reason };

  const trimmedReason = (params.reason || "").trim();
  if (trimmedReason.length < 5) {
    return { ok: false, error: "Vui lòng nhập lý do rõ ràng (tối thiểu 5 ký tự) để lưu Audit Log." };
  }

  const nextStatus: "active" | "locked" =
    params.target.status === "active" ? "locked" : "active";
  const nowIso = new Date().toISOString();
  const actorName = params.actorName || "Animora Administrator";

  const updatedUsers = params.allUsers.map((u) =>
    u.id === params.target.id || u.email.toLowerCase() === params.target.email.toLowerCase()
      ? {
          ...u,
          status: nextStatus,
          lockedReason: nextStatus === "locked" ? trimmedReason : undefined,
          lockedBy: nextStatus === "locked" ? actorName : undefined,
          lockedAt: nextStatus === "locked" ? nowIso : undefined,
        }
      : u
  );

  if (typeof window !== "undefined") {
    safeSetStorage(ADMIN_USERS_STORAGE_KEY, updatedUsers);

    // Đồng bộ 2 chiều sang /admin/customers nếu là Khách hàng Web
    if (params.target.role === "user") {
      const normPhone = normalizeVietnamPhone(params.target.phone || "");
      if (normPhone.length === 10) {
        const metaMap = readCustomerLockMetaMap();
        metaMap[normPhone] = {
          status: nextStatus,
          reason: trimmedReason,
          updatedBy: actorName,
          updatedAt: nowIso,
        };
        safeSetStorage(CUSTOMER_LOCK_META_STORAGE_KEY, metaMap);

        const savedCustomers = safeGetStorage<CustomerProfile[]>(
          CUSTOMERS_STORAGE_KEY,
          INITIAL_CUSTOMERS
        );
        const syncedCustomers = savedCustomers.map((c) =>
          normalizeVietnamPhone(c.phone) === normPhone ||
          c.email.toLowerCase() === params.target.email.toLowerCase()
            ? { ...c, status: nextStatus }
            : c
        );
        safeSetStorage(CUSTOMERS_STORAGE_KEY, syncedCustomers);
        window.dispatchEvent(new Event(CUSTOMER_DIRECTORY_SYNC_EVENT));
      }
    }

    window.dispatchEvent(new Event(ADMIN_USERS_SYNC_EVENT));
  }

  appendUserAccountAuditLog({
    category: "account_lock",
    actionLabel:
      nextStatus === "locked" ? "Khóa tài khoản hệ thống" : "Mở khóa tài khoản hệ thống",
    actorId: params.actorId || "admin-root",
    actorName,
    targetUserId: params.target.id,
    targetUserName: params.target.fullName,
    targetEmail: params.target.email,
    beforeState: params.target.status === "active" ? "Đang hoạt động" : "Đã khóa",
    afterState: nextStatus === "locked" ? "Đã khóa đăng nhập" : "Đang hoạt động trở lại",
    reason: trimmedReason,
  });

  return { ok: true, updatedUsers, nextStatus };
}

/**
 * BR-USR-04:
 * Đổi vai trò tài khoản có Guard 2 lớp, bắt buộc lý do ≥ 5 ký tự & ghi Audit Log.
 */
export function changeSystemAccountRoleWithAudit(params: {
  target: SystemUserAccount;
  newRole: SystemRole;
  allUsers: SystemUserAccount[];
  reason: string;
  actorId?: string | null;
  actorEmail?: string | null;
  actorName?: string;
  bookings?: ExtendedBooking[];
  purchaseOrders?: PurchaseOrder[];
}): { ok: boolean; error?: string; updatedUsers?: SystemUserAccount[] } {
  const guard = evaluateAccountActionGuard({
    action: "role_change",
    target: params.target,
    newRole: params.newRole,
    allUsers: params.allUsers,
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    bookings: params.bookings,
    purchaseOrders: params.purchaseOrders,
  });
  if (!guard.allowed) return { ok: false, error: guard.reason };

  const trimmedReason = (params.reason || "").trim();
  if (trimmedReason.length < 5) {
    return { ok: false, error: "Vui lòng nhập lý do đổi vai trò (tối thiểu 5 ký tự) để lưu Audit Log." };
  }

  const updatedUsers = params.allUsers.map((u) =>
    u.id === params.target.id ? { ...u, role: params.newRole } : u
  );

  if (typeof window !== "undefined") {
    safeSetStorage(ADMIN_USERS_STORAGE_KEY, updatedUsers);
    window.dispatchEvent(new Event(ADMIN_USERS_SYNC_EVENT));
  }

  appendUserAccountAuditLog({
    category: "role_change",
    actionLabel: "Thay đổi phân quyền vai trò",
    actorId: params.actorId || "admin-root",
    actorName: params.actorName || "Animora Administrator",
    targetUserId: params.target.id,
    targetUserName: params.target.fullName,
    targetEmail: params.target.email,
    beforeState: ROLE_META_V15[params.target.role].label,
    afterState: ROLE_META_V15[params.newRole].label,
    reason: trimmedReason,
  });

  return { ok: true, updatedUsers };
}

/**
 * BR-USR-06 / EC-USR-08:
 * Đặt lại mật khẩu an toàn: cập nhật thật `passwordHash` trên `animora_users_v2` (nếu là TK Web),
 * và tuyệt đối KHÔNG ghi mật khẩu plaintext vào Audit Log.
 */
export function resetSystemAccountPasswordWithAudit(params: {
  target: SystemUserAccount;
  newPassword: string;
  reason: string;
  actorId?: string | null;
  actorName?: string;
}): { ok: boolean; error?: string } {
  const pwd = (params.newPassword || "").trim();
  if (pwd.length < 6) {
    return { ok: false, error: "Mật khẩu tạm phải có tối thiểu 6 ký tự." };
  }
  const trimmedReason = (params.reason || "").trim();
  if (trimmedReason.length < 5) {
    return { ok: false, error: "Vui lòng nhập lý do đặt lại mật khẩu (≥ 5 ký tự)." };
  }

  if (typeof window !== "undefined") {
    const webUsers = safeGetStorage<UserAccount[]>(WEB_USERS_STORAGE_KEY, []);
    if (Array.isArray(webUsers) && webUsers.length > 0) {
      const targetEmail = params.target.email.trim().toLowerCase();
      const targetPhone = normalizeVietnamPhone(params.target.phone || "");
      let changed = false;
      const nextWebUsers = webUsers.map((wu) => {
        const match =
          (wu.email && wu.email.trim().toLowerCase() === targetEmail) ||
          (targetPhone.length === 10 && normalizeVietnamPhone(wu.phone || "") === targetPhone);
        if (!match) return wu;
        changed = true;
        return { ...wu, passwordHash: pwd };
      });
      if (changed) {
        safeSetStorage(WEB_USERS_STORAGE_KEY, nextWebUsers);
      }
    }
  }

  appendUserAccountAuditLog({
    category: "reset_password",
    actionLabel: "Đặt lại mật khẩu tài khoản",
    actorId: params.actorId || "admin-root",
    actorName: params.actorName || "Animora Administrator",
    targetUserId: params.target.id,
    targetUserName: params.target.fullName,
    targetEmail: params.target.email,
    beforeState: "Mật khẩu cũ",
    afterState: "Đã cấp mật khẩu tạm mới (giá trị được bảo mật ẩn)",
    reason: trimmedReason,
  });

  return { ok: true };
}

/**
 * BR-USR-05 / EC-USR-07:
 * Kiểm tra tài khoản có đang bị Admin khóa hay không (dùng trong `useAnimoraAuth.ts`).
 */
export function checkAccountLockStatus(params: {
  email?: string | null;
  phone?: string | null;
}): { locked: boolean; reason?: string } {
  if (typeof window === "undefined") return { locked: false };
  const emailKey = (params.email || "").trim().toLowerCase();
  const normPhone = normalizeVietnamPhone(params.phone || "");

  const adminUsers = safeGetStorage<SystemUserAccount[]>(ADMIN_USERS_STORAGE_KEY, []);
  if (Array.isArray(adminUsers)) {
    const matched = adminUsers.find(
      (u) =>
        (emailKey && u.email.trim().toLowerCase() === emailKey) ||
        (normPhone.length === 10 && normalizeVietnamPhone(u.phone || "") === normPhone)
    );
    if (matched?.status === "locked") {
      return {
        locked: true,
        reason:
          matched.lockedReason ||
          "Tài khoản của bạn đã bị Quản trị viên tạm khóa. Vui lòng liên hệ hotline phòng khám.",
      };
    }
  }

  if (normPhone.length === 10) {
    const metaMap = readCustomerLockMetaMap();
    const lockMeta = metaMap[normPhone];
    if (lockMeta?.status === "locked") {
      return {
        locked: true,
        reason:
          lockMeta.reason ||
          "Tài khoản khách hàng đã bị Quản trị viên tạm khóa.",
      };
    }
  }

  return { locked: false };
}

function escapeCsvCellSafe(value: unknown): string {
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  const neutralized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * BR-USR-10 / EC-USR-08:
 * Xuất CSV danh sách tài khoản hệ thống chuẩn UTF-8 BOM (tuyệt đối không xuất mật khẩu).
 */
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
