import { formatDateDdMmYyyy, formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import { POLICY_PARAMETER_SPECS } from "@/policies/systemSettingsPolicy";

export interface AuditEntityResolvers {
  serviceNameById?: Map<string, string>;
  userById?: Map<string, { fullName: string; email?: string; phone?: string }>;
  customerById?: Map<string, { fullName: string; phone?: string; email?: string }>;
  customerByUserId?: Map<string, { fullName: string; phone?: string; email?: string }>;
  petById?: Map<string, { petName: string; ownerName?: string; ownerPhone?: string }>;
  bookingCodeById?: Map<string, string>;
  productNameById?: Map<string, string>;
  voucherCodeById?: Map<string, string>;
}

export interface AuditFormatOptions {
  entityName?: string | null;
  entityId?: string | number | null;
  actionType?: string | null;
  emptyFallback?: string;
}

const EXTRA_SETTING_LABELS: Record<string, { label: string; unit?: string }> = {
  "payment.payos_qr_enabled": { label: "Cổng thanh toán QR PayOS" },
  "payment.bank_transfer_enabled": { label: "Chuyển khoản ngân hàng" },
  "payment.counter_cash_cod_enabled": { label: "Tiền mặt / COD tại quầy" },
  "payment.bank_code": { label: "Mã ngân hàng nhận" },
  "payment.bank_name": { label: "Ngân hàng nhận chuyển khoản" },
  "payment.account_number": { label: "Số tài khoản ngân hàng" },
  "payment.account_holder": { label: "Chủ tài khoản ngân hàng" },
  "payment.transfer_syntax": { label: "Cú pháp chuyển khoản" },
  "payment.payos_environment": { label: "Môi trường PayOS" },
  "clinic.name": { label: "Tên phòng khám" },
  "clinic.contact_person": { label: "Người đại diện liên hệ" },
  "clinic.contact_name": { label: "Người đại diện liên hệ" },
  "clinic.hotline": { label: "Đường dây nóng (Hotline)" },
  "clinic.phone": { label: "Số điện thoại phòng khám" },
  "clinic.support_email": { label: "Email hỗ trợ khách hàng" },
  "clinic.email": { label: "Email phòng khám" },
  "clinic.address": { label: "Địa chỉ phòng khám" },
};

const POLICY_SPEC_MAP = new Map<string, { label: string; unit: string }>(
  POLICY_PARAMETER_SPECS.map((spec) => [
    spec.sqlKey.toLowerCase(),
    { label: spec.label, unit: spec.unit },
  ])
);

export function getSettingMetaByKey(sqlKey?: string | null): {
  label: string;
  unit?: string;
} | null {
  const key = String(sqlKey || "").trim().toLowerCase();
  if (!key) return null;
  const fromPolicy = POLICY_SPEC_MAP.get(key);
  if (fromPolicy) return fromPolicy;
  return EXTRA_SETTING_LABELS[key] || null;
}

export function safeParseAuditJson(
  raw?: string | Record<string, unknown> | null
): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const ROLE_LABELS_VI: Record<string, string> = {
  AD: "Quản trị viên (AD)",
  ADMIN: "Quản trị viên",
  QL: "Quản lý (QL)",
  MANAGER: "Quản lý",
  BS: "Bác sĩ thú y (BS)",
  VET: "Bác sĩ thú y",
  NVCS: "Nhân viên chăm sóc (NVCS)",
  CARE_STAFF: "Nhân viên chăm sóc",
  LT: "Lễ tân (LT)",
  RECEPTIONIST: "Lễ tân",
  KH: "Khách hàng (KH)",
  USER: "Khách hàng",
  CUSTOMER: "Khách hàng",
  SUP: "Nhà cung cấp (SUP)",
  SUPPLIER: "Nhà cung cấp",
};

const STATUS_LABELS_VI: Record<string, string> = {
  ACTIVE: "Đang hoạt động",
  LOCKED: "Đã khóa",
  WALK_IN: "Khách vãng lai",
  INACTIVE: "Tạm ngưng",
  PAUSED: "Tạm dừng",
  PENDING: "Chờ xử lý",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
  PACKING: "Đang đóng gói",
  SHIPPING: "Đang vận chuyển",
  DELIVERED: "Đã giao hàng",
  RECEIVED: "Đã nhận hàng",
  COMPLETED: "Hoàn thành",
  CONFIRMED: "Đã xác nhận",
  CHECKED_IN: "Đã check-in",
  IN_PROGRESS: "Đang thực hiện",
  NO_SHOW: "Khách không đến",
  HOLDING: "Đang giữ chỗ",
  NEEDS_REASSIGNMENT: "Chờ điều phối lại",
  PAID: "Đã thanh toán",
  UNPAID: "Chưa thanh toán",
  REFUNDED: "Đã hoàn tiền",
  PARTIALLY_REFUNDED: "Hoàn tiền một phần",
  DRAFT: "Bản nháp",
  SENT: "Đã gửi NCC",
  IN_TRANSIT: "Đang giao đến kho",
  DISCREPANCY: "Lệch kiểm đếm",
  STOCKED: "Đã nhập kho",
  PENDING_DECISION: "Chờ phương án xử lý",
  REASSIGN_PA1: "Chuyển chuyên viên khác (PA1)",
  PA1_REPLACE_STAFF: "Chuyển chuyên viên khác (PA1)",
  RESCHEDULE_PA2: "Dời lịch + Voucher 15% (PA2)",
  PA2_RESCHEDULE_VOUCHER: "Dời lịch + Voucher 15% (PA2)",
  CANCEL_REFUND: "Hủy lịch & hoàn tiền",
  CANCELLED_FULL_REFUND: "Hủy lịch & hoàn tiền 100%",
  HOLD_EXPIRED: "Hết hạn giữ chỗ",
  PARTIAL_FEE: "Khấu trừ phí hủy / không đến",
  SUCCESS: "Thành công",
  MASKED: "Đã mã hóa (ẩn)",
  RESET_BY_ADMIN: "Đã đặt lại bởi Admin",
  AVAILABLE: "Đang cung ứng",
  OUT_OF_STOCK: "Tạm hết hàng",
  DISCONTINUED: "Ngừng cung ứng",
  UNUSED: "Chưa sử dụng",
  USED: "Đã sử dụng",
  REVERTED: "Đã hoàn lượt",
  EXPIRED: "Hết hạn",
};

const SERVICE_KIND_LABELS_VI: Record<string, string> = {
  MEDICAL: "Thú y & Lâm sàng",
  VET: "Thú y & Lâm sàng",
  CARE: "Chăm sóc & Spa",
  SPA: "Chăm sóc & Spa",
  ALL: "Tất cả dịch vụ",
};

const PRODUCT_TYPE_LABELS_VI: Record<string, string> = {
  RETAIL: "Bán lẻ",
  MEDICAL: "Thuốc & Vật tư y tế",
  CLINICAL: "Vật tư lâm sàng",
  RX: "Thuốc kê đơn BS",
  PRESCRIPTION: "Thuốc kê đơn BS",
};

const VOUCHER_SCOPE_VI: Record<string, string> = {
  SHOP: "Cửa hàng (Shop)",
  SERVICE: "Dịch vụ (Khám & Spa)",
  ALL: "Toàn hệ thống (Shop & Dịch vụ)",
};

const AUDIT_FIELD_LABELS_VI: Record<string, string> = {
  // Dịch vụ & Bảng giá
  name: "Tên",
  service_name: "Tên dịch vụ",
  service_kind: "Nhóm dịch vụ",
  is_weight_based: "Cách tính giá",
  duration_minutes: "Thời lượng",
  duration_min: "Thời lượng",
  price_count: "Số mức giá",
  min_price: "Giá thấp nhất",
  price: "Giá dịch vụ",
  scope: "Phạm vi",
  percent: "Mức điều chỉnh",
  affected_services: "Số dịch vụ áp dụng",
  affected_price_rows: "Số dòng giá cập nhật",
  is_active: "Trạng thái hoạt động",
  deleted: "Trạng thái xóa",

  // Tham số hệ thống
  setting_key: "Tham số",
  setting_value: "Giá trị",
  value: "Giá trị",

  // Tài khoản & Khách hàng
  fullName: "Họ tên",
  full_name: "Họ tên",
  email: "Email",
  phoneNumber: "SĐT",
  phone_number: "SĐT",
  phone: "SĐT",
  roleCode: "Vai trò",
  role_code: "Vai trò",
  role: "Vai trò",
  accountStatus: "Trạng thái tài khoản",
  account_status: "Trạng thái tài khoản",
  status: "Trạng thái",
  specialization: "Chuyên môn",
  licenseNumber: "Số CCHN",
  license_number: "Số CCHN",
  staffCode: "Mã nhân viên",
  staff_code: "Mã nhân viên",
  userCode: "Mã tài khoản",
  user_code: "Mã tài khoản",
  password_status: "Mật khẩu",
  sessions_revoked: "Thu hồi phiên đăng nhập",
  is_walk_in: "Loại khách hàng",
  is_postpaid_locked: "Quyền Trả sau",
  note: "Nội dung ghi chú",

  // Thú cưng & Lâm sàng
  pet_name: "Tên thú cưng",
  species_code: "Loài",
  breed_name: "Giống",
  weight_kg: "Cân nặng",
  allergies: "Dị ứng",
  medical_locked: "Khóa y tế BS",
  is_hidden: "Hiển thị hồ sơ",

  // Lịch hẹn & Quầy Lễ tân
  appointment_code: "Mã lịch hẹn",
  appointment_status: "Trạng thái lịch hẹn",
  scheduled_date: "Ngày hẹn",
  scheduledDate: "Ngày hẹn",
  scheduled_at: "Giờ hẹn",
  end_at: "Giờ kết thúc",
  checked_in_at: "Giờ check-in",
  total_amount: "Tổng tiền",
  grandTotal: "Tổng thanh toán",
  grand_total: "Tổng thanh toán",
  amount: "Số tiền",
  delta: "Chênh lệch",
  cancelled_refund: "Tiền hoàn trả",
  cancellation_fee: "Phí hủy / khấu trừ",
  voucher_reverted: "Hoàn lượt voucher",
  violation_recorded: "Ghi nhận vi phạm",
  orderCode: "Mã giao dịch",
  order_code: "Mã đơn hàng",
  transactionRef: "Mã giao dịch",
  transaction_ref: "Mã giao dịch",
  payment_status: "Thanh toán",
  payment_method: "Phương thức thanh toán",
  invoice_code: "Mã hóa đơn",

  // Nhân sự & Nghỉ phép
  leave_status: "Trạng thái đơn nghỉ",
  leave_date: "Ngày nghỉ",
  leaveDate: "Ngày nghỉ",
  quotaUsed: "Số ngày nghỉ đã dùng",
  shift_date: "Ngày trực",
  start_time: "Giờ bắt đầu",
  end_time: "Giờ kết thúc",
  option: "Phương án",
  resolution_option: "Phương án điều phối",
  waivedSurcharge: "Miễn phụ thu đích danh",
  waived_surcharge: "Miễn phụ thu đích danh",
  waived_surcharge_amount: "Miễn phụ thu đích danh",
  extraDiscount: "Giảm giá hỗ trợ thêm",
  extra_discount: "Giảm giá hỗ trợ thêm",
  extra_discount_amount: "Giảm giá hỗ trợ thêm",
  refundPending: "Tiền hoàn chờ xử lý",
  refund_pending: "Tiền hoàn chờ xử lý",
  reassigned_staff_name: "Chuyên viên tiếp nhận",
  voucher_code: "Mã voucher",
  voucherCode: "Mã voucher đền bù",
  old_salary: "Lương cũ",
  new_salary: "Lương mới",
  current_salary: "Mức lương",
  base_salary: "Lương cơ bản",

  // Kho, Shop, Đơn nhập NCC
  order_status: "Trạng thái đơn hàng",
  return_status: "Trạng thái yêu cầu trả",
  po_code: "Mã đơn nhập (PO)",
  po_status: "Trạng thái đơn nhập",
  proposal_status: "Trạng thái đề xuất",
  sku: "Mã SKU",
  product_code: "Mã sản phẩm",
  product_name: "Tên sản phẩm",
  product_type: "Loại sản phẩm",
  unit_price: "Giá bán",
  cost_price: "Giá vốn",
  stock_quantity: "Tồn kho",
  quantity_delta: "Biến động tồn kho",
  lead_time_days: "Thời gian giao hàng (NCC)",
  safety_stock_days: "Số ngày dự trữ an toàn",
  min_stock_threshold: "Ngưỡng tồn tối thiểu",
  submit_mode: "Chế độ tạo đơn",
  item_count: "Số mặt hàng",
  linked_proposals_count: "Số đề xuất liên kết",
  received_qty: "SL thực nhận",
  defective_qty: "SL hàng lỗi",
  supplier_price: "Giá nhập NCC",
  available_stock: "Tồn sẵn có NCC",
  catalog_status: "Trạng thái cung ứng",

  // Voucher
  code: "Mã voucher",
  voucher_scope: "Phạm vi áp dụng",
  discount_type: "Loại giảm giá",
  discount_value: "Giá trị giảm",
  min_order_value: "Đơn tối thiểu",
  max_discount: "Giảm tối đa",
  max_usage: "Tổng lượt dùng",
  start_date: "Ngày bắt đầu",
  end_date: "Ngày kết thúc",
  is_emergency_comp: "Voucher đền bù PA2",
};

const SKIP_TECHNICAL_KEYS = new Set([
  "service_id",
  "user_id",
  "userId",
  "customer_id",
  "customerId",
  "pet_id",
  "petId",
  "appointment_id",
  "appointmentId",
  "staff_id",
  "staffId",
  "supplier_id",
  "supplierId",
  "default_supplier_id",
  "product_id",
  "productId",
  "voucher_id",
  "voucherId",
  "order_id",
  "shop_order_id",
  "invoice_id",
  "leave_request_id",
  "extra_shift_id",
  "reassignment_id",
  "password",
  "passwordHash",
  "password_hash",
  "created_at",
  "createdAt",
  "updated_at",
  "updatedAt",
  "updated_by_user_id",
  "checkoutUrl",
  "checkout_url",
]);

const CURRENCY_KEYS = new Set([
  "min_price",
  "price",
  "unit_price",
  "cost_price",
  "supplier_price",
  "total_amount",
  "grandTotal",
  "grand_total",
  "amount",
  "delta",
  "cancelled_refund",
  "cancellation_fee",
  "waivedSurcharge",
  "waived_surcharge",
  "waived_surcharge_amount",
  "extraDiscount",
  "extra_discount",
  "extra_discount_amount",
  "refundPending",
  "refund_pending",
  "old_salary",
  "new_salary",
  "current_salary",
  "base_salary",
  "min_order_value",
  "max_discount",
  "discount_amount",
  "cash_received",
  "change_amount",
  "service_total",
  "prescription_total",
]);

const OMIT_IF_ZERO_CURRENCY_KEYS = new Set([
  "waivedSurcharge",
  "waived_surcharge",
  "waived_surcharge_amount",
  "extraDiscount",
  "extra_discount",
  "extra_discount_amount",
  "refundPending",
  "refund_pending",
]);

/**
 * Chuẩn hóa tên người thực hiện (xử lý SYSTEM và mã vai trò viết tắt khi không có actor_name).
 */
export function formatAuditActorName(
  actorName?: string | null,
  actorRole?: string | null,
  fallback = "Hệ thống"
): string {
  const name = String(actorName || "").trim();
  if (name && name.toUpperCase() !== "SYSTEM") {
    return name;
  }
  const role = String(actorRole || "").trim().toUpperCase();
  if (role === "SYSTEM" || name.toUpperCase() === "SYSTEM") {
    return "Hệ thống tự động";
  }
  if (role && ROLE_LABELS_VI[role]) {
    return ROLE_LABELS_VI[role];
  }
  return fallback;
}

function isIsoDateTimeString(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val);
}

function isIsoDateOnlyString(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function formatVnd(num: number, withSign = false): string {
  const formatted = `${Math.abs(num).toLocaleString("vi-VN")}₫`;
  if (!withSign) return num < 0 ? `-${formatted}` : formatted;
  if (num > 0) return `+${formatted}`;
  if (num < 0) return `-${formatted}`;
  return formatted;
}

function prettifyFallbackKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

/**
 * Chuẩn hóa tên hành động (action_type) sang nhãn tiếng Việt nghiệp vụ.
 */
export function formatAuditActionLabel(
  actionType?: string | null,
  oldRaw?: string | Record<string, unknown> | null,
  newRaw?: string | Record<string, unknown> | null
): string {
  const raw = String(actionType || "").trim();
  const up = raw.toUpperCase();
  if (!up) return "Cập nhật hệ thống";

  const newObj = safeParseAuditJson(newRaw);
  const oldObj = safeParseAuditJson(oldRaw);

  // Dịch vụ & Bảng giá
  if (up === "CREATE_SERVICE") return "Thêm dịch vụ mới";
  if (up === "UPDATE_SERVICE") return "Cập nhật dịch vụ & bảng giá";
  if (up === "DELETE_SERVICE") return "Xóa dịch vụ";
  if (up === "BULK_ADJUST_SERVICE_PRICE") return "Điều chỉnh giá dịch vụ hàng loạt";
  if (up === "UPDATE_SERVICE_STATUS" || up.includes("TOGGLE_SERVICE") || up.includes("SERVICE_STATUS")) {
    const nextActive = newObj?.is_active;
    if (nextActive === true || nextActive === 1 || String(nextActive) === "true") {
      return "Mở lại dịch vụ";
    }
    if (nextActive === false || nextActive === 0 || String(nextActive) === "false") {
      return "Tạm ngưng dịch vụ";
    }
    return "Đổi trạng thái dịch vụ";
  }

  // Tham số cấu hình hệ thống
  if (up === "UPDATE_SYSTEM_SETTING" || up.includes("SYSTEM_SETTING")) {
    return "Cập nhật tham số cấu hình hệ thống";
  }
  if (up.includes("PAYOS") && !up.includes("COUNTER")) {
    return "Cập nhật cấu hình Thanh toán & PayOS";
  }

  // Tài khoản & Phân quyền
  if (up === "CREATE_USER") return "Cấp tài khoản mới";
  if (up === "CHANGE_USER_ROLE") return "Đổi vai trò phân quyền";
  if (up === "UPDATE_USER") return "Cập nhật thông tin tài khoản";
  if (up === "RESET_PASSWORD") return "Đặt lại mật khẩu tài khoản";
  if (up === "USER_STATUS_CHANGE" || up === "LOCK_USER" || up === "UNLOCK_USER") {
    const nextStatus = String(
      newObj?.account_status ?? newObj?.accountStatus ?? ""
    ).toUpperCase();
    if (up === "LOCK_USER" || nextStatus === "LOCKED") return "Khóa tài khoản";
    if (up === "UNLOCK_USER" || nextStatus === "ACTIVE") return "Mở khóa tài khoản";
    return "Cập nhật trạng thái tài khoản";
  }

  // Khách hàng & Hồ sơ thú cưng
  if (up === "CREATE_WALK_IN_CUSTOMER") return "Tiếp nhận khách vãng lai tại quầy";
  if (up === "UPGRADE_CUSTOMER_TO_WEB") return "Nâng cấp khách vãng lai lên tài khoản Web";
  if (up === "UPGRADE_WALK_IN_ON_REGISTER") return "Khách tự nâng cấp tài khoản Web";
  if (up === "CUSTOMER_INTERNAL_NOTE") return "Thêm ghi chú nội bộ khách hàng";
  if (up === "RESTORE_HIDDEN_PET") return "Khôi phục hồ sơ thú cưng đã ẩn";
  if (up === "QUICK_CREATE_PET") return "Tạo nhanh hồ sơ thú cưng tại quầy";
  if (up === "POSTPAID_AUTO_LOCKED") return "Tự động khóa quyền Trả sau";
  if (up.includes("POSTPAID")) return "Cập nhật chính sách Trả sau";
  if (up.includes("SOAP") || up.includes("CLINICAL") || up.includes("MEDICAL")) {
    return "Cập nhật hồ sơ y tế thú cưng";
  }

  // Nhân sự & Nghỉ phép
  if (up === "EXTRA_SHIFT_CREATE") return "Tạo ca làm việc bổ sung";
  if (up === "EXTRA_SHIFT_DELETE") return "Xóa ca làm việc bổ sung";
  if (up === "LEAVE_APPROVE") return "Duyệt đơn nghỉ phép";
  if (up === "LEAVE_REJECT") return "Từ chối đơn nghỉ phép";
  if (up === "EMERGENCY_LEAVE_CREATE") return "Ghi nhận nghỉ đột xuất";
  if (up === "EMERGENCY_REASSIGNMENT_RESOLVE") return "Điều phối lịch hẹn nghỉ đột xuất";
  if (up === "CONFIRM_EMERGENCY_REFUND") return "Xác nhận hoàn tiền nghỉ đột xuất";
  if (up === "REQUEST_RECEPTIONIST_LEAVE" || up === "REQUEST_PLANNED_LEAVE") {
    return "Gửi đơn xin nghỉ phép";
  }
  if (up === "CANCEL_PLANNED_LEAVE") return "Hủy đơn xin nghỉ phép";
  if (up.includes("SALARY")) return "Điều chỉnh mức lương nhân sự";

  // Lịch hẹn & Nghiệp vụ quầy Lễ tân
  if (up === "BOOKING_CREATE") return "Khách đặt lịch hẹn Online";
  if (up === "BOOKING_CANCEL") return "Hủy lịch hẹn";
  if (up === "BOOKING_RESCHEDULE") return "Đổi lịch hẹn";
  if (up === "AUTO_HOLD_EXPIRED") return "Tự động hết hạn giữ chỗ Online";
  if (up === "AUTO_NO_SHOW") return "Tự động chuyển Không đến (quá ân hạn)";
  if (up === "CREATE_WALK_IN_NOW") return "Tạo lịch khám ngay tại quầy";
  if (up === "CREATE_SCHEDULED_COUNTER") return "Đặt lịch hẹn tại quầy";
  if (up === "CHECK_IN_COUNTER") return "Check-in khách tại quầy";
  if (up === "DELAY_30_MINUTES") return "Dời lịch hẹn trễ 30 phút";
  if (up === "MARK_NO_SHOW") return "Đánh dấu khách không đến";
  if (up === "REVERT_NO_SHOW") return "Hoàn tác đánh dấu không đến";
  if (up === "ADJUST_WEIGHT_ACCEPTED") return "Xác nhận điều chỉnh cân nặng & giá";
  if (up === "ADJUST_WEIGHT_REJECTED") return "Khách từ chối điều chỉnh cân nặng";
  if (up === "COLLECT_CASH_PAYMENT") return "Thu tiền mặt tại quầy";
  if (up === "CREATE_COUNTER_PAYOS_QR") return "Tạo mã QR PayOS thanh toán tại quầy";

  // Kho hàng, Cửa hàng, Đơn nhập NCC
  if (up === "SHOP_ORDER_PACK") return "Đóng gói & trừ tồn kho đơn hàng";
  if (up === "SHOP_ORDER_CANCEL") return "Hủy đơn hàng cửa hàng";
  if (up === "SHOP_ORDER_STATUS_UPDATE") {
    const nextOrderStatus = String(newObj?.order_status || "").toUpperCase();
    if (nextOrderStatus === "SHIPPING") return "Bàn giao đơn hàng sang vận chuyển";
    if (nextOrderStatus === "DELIVERED") return "Xác nhận giao đơn hàng thành công";
    if (nextOrderStatus === "RECEIVED") return "Xác nhận khách đã nhận hàng";
    return "Cập nhật trạng thái đơn hàng";
  }
  if (up === "RETURN_REVIEW") return "Xét duyệt yêu cầu đổi / trả hàng";
  if (up === "CREATE_PRODUCT") return "Thêm sản phẩm mới vào kho";
  if (up === "UPDATE_PRODUCT_CONFIG") return "Cập nhật cấu hình sản phẩm";
  if (up === "DISCONTINUE_PRODUCT") return "Ngừng kinh doanh sản phẩm";
  if (up === "STOCK_ADJUSTMENT") return "Điều chỉnh tồn kho thủ công";
  if (up === "PROPOSAL_REVIEW") return "Xét duyệt đề xuất nhập kho";
  if (up === "PO_CREATE" || up === "CREATE_PO_FROM_REORDER") return "Tạo đơn nhập hàng NCC (PO)";
  if (up === "MERGE_DRAFT_PO_FROM_REORDER") return "Gộp mặt hàng vào đơn nhập nháp (PO)";
  if (up === "PO_DELETE_DRAFT") return "Xóa đơn nhập hàng nháp";
  if (up === "PO_CANCEL") return "Hủy đơn nhập hàng NCC";
  if (up === "PO_STOCK_COUNT") return "Kiểm đếm & ghi sổ nhập kho PO";
  if (up === "SUPPLIER_UPDATE_PROFILE") return "NCC cập nhật hồ sơ cung ứng";
  if (up === "SUPPLIER_CREATE_CATALOG_PRODUCT") return "NCC khai báo sản phẩm cung ứng mới";
  if (up === "SUPPLIER_UPDATE_CATALOG") return "NCC cập nhật danh mục giá & tồn";
  if (up.startsWith("SUPPLIER_PO") || up.startsWith("PO_")) {
    const nextPo = String(newObj?.po_status ?? oldObj?.po_status ?? "").toUpperCase();
    if (nextPo === "CONFIRMED") return "NCC xác nhận đơn nhập hàng";
    if (nextPo === "REJECTED") return "NCC từ chối đơn nhập hàng";
    if (nextPo === "IN_TRANSIT" || nextPo === "SHIPPING") return "NCC xuất kho giao hàng";
    return "Cập nhật đơn nhập hàng NCC";
  }

  // Voucher
  if (up.includes("VOUCHER")) {
    if (up.includes("PA2") || up.includes("COMP")) return "Phát hành Voucher đền bù PA2 15%";
    if (up.includes("CREATE")) return "Tạo mới mã Voucher";
    if (up.includes("DELETE")) return "Xóa mã Voucher";
    if (up.includes("PAUSE") || up.includes("DEACTIVATE")) return "Tạm dừng mã Voucher";
    if (up.includes("ACTIVATE")) return "Kích hoạt mã Voucher";
    if (up.includes("REVERT")) return "Hoàn lượt sử dụng Voucher";
    return "Cập nhật thông tin Voucher";
  }

  return prettifyFallbackKey(raw.toLowerCase());
}

/**
 * Chuẩn hóa đối tượng bị tác động (`entity_name` + `entity_id`) sang nhãn nghiệp vụ tiếng Việt,
 * tuyệt đối không lộ tên bảng SQL (`dbo.*`).
 */
export function formatAuditEntityLabel(
  entityName?: string | null,
  entityId?: string | number | null,
  oldRaw?: string | Record<string, unknown> | null,
  newRaw?: string | Record<string, unknown> | null,
  resolvers?: AuditEntityResolvers
): string {
  const ent = String(entityName || "").trim().toLowerCase().replace(/^dbo\./, "");
  const eid = String(entityId ?? "").trim();
  const oldObj = safeParseAuditJson(oldRaw);
  const newObj = safeParseAuditJson(newRaw);

  // 1. Dịch vụ & bảng giá
  if (ent === "services" || ent === "service") {
    if (eid.toUpperCase().startsWith("BULK:")) {
      const scopeRaw = eid.slice(5).toUpperCase();
      const scopeVi =
        scopeRaw === "ALL"
          ? "Tất cả dịch vụ"
          : scopeRaw === "MEDICAL" || scopeRaw === "VET"
            ? "Nhóm Thú y & Lâm sàng"
            : scopeRaw === "CARE" || scopeRaw === "SPA"
              ? "Nhóm Chăm sóc & Spa"
              : scopeRaw;
      return `Bảng giá hàng loạt: ${scopeVi}`;
    }
    const svcName =
      resolvers?.serviceNameById?.get(eid) ||
      String(newObj?.name ?? newObj?.service_name ?? oldObj?.name ?? oldObj?.service_name ?? "").trim();
    return svcName ? `Dịch vụ: ${svcName}` : eid ? `Dịch vụ #${eid}` : "Dịch vụ";
  }

  // 2. Tham số hệ thống
  if (ent === "system_settings" || ent === "system_setting") {
    const meta = getSettingMetaByKey(eid);
    if (meta) return meta.label;
    return eid ? `Tham số: ${eid}` : "Tham số hệ thống";
  }

  // 3. Tài khoản người dùng
  if (ent === "users" || ent === "user") {
    const userInfo = resolvers?.userById?.get(eid) || resolvers?.customerByUserId?.get(eid);
    const extractedName = String(
      userInfo?.fullName ??
        newObj?.fullName ??
        newObj?.full_name ??
        oldObj?.fullName ??
        oldObj?.full_name ??
        ""
    ).trim();
    return extractedName ? `Tài khoản: ${extractedName}` : eid ? `Tài khoản #${eid}` : "Tài khoản";
  }

  // 4. Khách hàng
  if (ent === "customers" || ent === "customer") {
    const cusInfo = resolvers?.customerById?.get(eid) || resolvers?.customerByUserId?.get(eid);
    const extractedName = String(
      cusInfo?.fullName ??
        newObj?.full_name ??
        newObj?.fullName ??
        oldObj?.full_name ??
        oldObj?.fullName ??
        ""
    ).trim();
    return extractedName ? `Khách hàng: ${extractedName}` : eid ? `Khách hàng #${eid}` : "Khách hàng";
  }

  // 5. Thú cưng
  if (ent === "pets" || ent === "pet") {
    const petInfo = resolvers?.petById?.get(eid);
    const petName = String(
      petInfo?.petName ?? newObj?.pet_name ?? oldObj?.pet_name ?? ""
    ).trim();
    return petName ? `Thú cưng: ${petName}` : eid ? `Thú cưng #${eid}` : "Hồ sơ thú cưng";
  }

  // 6. Lịch hẹn & Thanh toán lịch hẹn
  if (ent === "appointments" || ent === "appointment") {
    const code =
      resolvers?.bookingCodeById?.get(eid) ||
      String(newObj?.appointment_code ?? oldObj?.appointment_code ?? "").trim();
    return code ? `Lịch hẹn ${code}` : eid ? `Lịch hẹn #${eid}` : "Lịch hẹn";
  }
  if (ent === "appointment_payments" || ent === "appointment_payment") {
    return eid ? `Giao dịch hoàn tiền #${eid}` : "Giao dịch hoàn tiền";
  }

  // 7. Đơn hàng & Đổi trả Shop
  if (ent === "shop_orders" || ent === "shop_order") {
    const code = String(newObj?.order_code ?? oldObj?.order_code ?? "").trim();
    return code ? `Đơn hàng ${code}` : eid ? `Đơn hàng #${eid}` : "Đơn hàng cửa hàng";
  }
  if (ent === "return_requests" || ent === "return_request") {
    return eid ? `Yêu cầu đổi/trả #${eid}` : "Yêu cầu đổi/trả";
  }

  // 8. Sản phẩm, Kho & Đơn nhập NCC
  if (ent === "products" || ent === "product") {
    const prodName =
      resolvers?.productNameById?.get(eid) ||
      String(newObj?.product_name ?? oldObj?.product_name ?? "").trim();
    return prodName ? `Sản phẩm: ${prodName}` : eid ? `Sản phẩm #${eid}` : "Sản phẩm kho";
  }
  if (ent === "purchase_orders" || ent === "purchase_order") {
    const poCode = String(newObj?.po_code ?? oldObj?.po_code ?? "").trim();
    return poCode ? `Đơn nhập ${poCode}` : eid ? `Đơn nhập hàng #${eid}` : "Đơn nhập hàng NCC";
  }
  if (ent === "warehouse_proposals") {
    return eid ? `Đề xuất nhập kho #${eid}` : "Đề xuất nhập kho";
  }
  if (ent === "suppliers" || ent === "supplier") {
    return eid ? `Nhà cung cấp #${eid}` : "Nhà cung cấp";
  }
  if (ent === "supplier_catalog_items") {
    return "Danh mục sản phẩm NCC";
  }

  // 9. Nhân sự & Nghỉ phép
  if (ent === "leave_requests" || ent === "leave_request") {
    const leaveDate = String(newObj?.leave_date ?? newObj?.leaveDate ?? oldObj?.leave_date ?? "").trim();
    const formattedDate = leaveDate && isIsoDateOnlyString(leaveDate) ? ` (${formatDateDdMmYyyy(leaveDate)})` : "";
    return eid ? `Đơn nghỉ phép #${eid}${formattedDate}` : `Đơn nghỉ phép${formattedDate}`;
  }
  if (ent === "extra_shifts" || ent === "extra_shift") {
    const shiftDate = String(newObj?.shift_date ?? oldObj?.shift_date ?? "").trim();
    const formattedDate = shiftDate && isIsoDateOnlyString(shiftDate) ? ` (${formatDateDdMmYyyy(shiftDate)})` : "";
    return eid ? `Ca bổ sung #${eid}${formattedDate}` : `Ca bổ sung${formattedDate}`;
  }
  if (ent === "emergency_leave_reassignments") {
    return eid ? `Điều phối đột xuất #${eid}` : "Điều phối nghỉ đột xuất";
  }

  // 10. Voucher
  if (ent === "vouchers" || ent === "voucher") {
    const vCode =
      resolvers?.voucherCodeById?.get(eid) ||
      String(newObj?.code ?? newObj?.voucher_code ?? oldObj?.code ?? oldObj?.voucher_code ?? "").trim();
    return vCode ? `Voucher ${vCode}` : eid ? `Voucher #${eid}` : "Voucher";
  }

  return eid ? `Bản ghi #${eid}` : "Hệ thống";
}

function formatSingleFieldEntry(
  key: string,
  val: unknown,
  options?: AuditFormatOptions
): string | null {
  if (val === null || val === undefined || val === "") return null;
  if (SKIP_TECHNICAL_KEYS.has(key)) return null;

  const str = String(val).trim();
  const up = str.toUpperCase();
  const entLower = String(options?.entityName || "").toLowerCase();

  // Trường hợp đặc biệt: xóa dịch vụ/bản ghi
  if (key === "deleted") {
    if (val === true || val === 1 || str === "true") {
      return "Đã xóa khỏi hệ thống";
    }
    return null;
  }

  // Giá trị tham số hệ thống (`dbo.system_settings`)
  if (key === "setting_value" || (key === "value" && entLower.includes("system_settings"))) {
    const settingKey = String(options?.entityId || "").trim();
    const meta = getSettingMetaByKey(settingKey);
    if (str === "true" || val === true) return "Bật";
    if (str === "false" || val === false) return "Tắt";
    if (settingKey.toLowerCase() === "payment.payos_environment") {
      return str.toLowerCase() === "live"
        ? "Vận hành thật (Live)"
        : "Thử nghiệm (Sandbox)";
    }
    if (meta?.unit && meta.unit !== "HH:mm") {
      const unitFormatted = meta.unit === "%" ? `${str}%` : `${str} ${meta.unit}`;
      return unitFormatted;
    }
    return str;
  }

  const label = AUDIT_FIELD_LABELS_VI[key] || prettifyFallbackKey(key);

  // Các khóa nghiệp vụ đặc thù
  if (key === "service_kind") {
    return `${label}: ${SERVICE_KIND_LABELS_VI[up] || str}`;
  }
  if (key === "is_weight_based") {
    const isWb = val === true || val === 1 || str === "true";
    return `${label}: ${isWb ? "Theo hạng cân" : "Cố định theo loài"}`;
  }
  if (key === "is_active") {
    const active = val === true || val === 1 || str === "true";
    return `${label}: ${active ? "Đang mở" : "Tạm ngưng"}`;
  }
  if (key === "is_hidden") {
    const hidden = val === true || val === 1 || str === "true";
    if (entLower.includes("product")) {
      return hidden ? "Ngừng kinh doanh" : "Đang kinh doanh";
    }
    return hidden ? "Hồ sơ đang ẩn" : "Hồ sơ đang hiển thị";
  }
  if (key === "is_walk_in") {
    const walkIn = val === true || val === 1 || str === "true";
    return `${label}: ${walkIn ? "Khách vãng lai" : "Tài khoản Web"}`;
  }
  if (key === "is_postpaid_locked") {
    const locked = val === true || val === 1 || str === "true";
    return `${label}: ${locked ? "Đã khóa Trả sau" : "Đang mở Trả sau"}`;
  }
  if (key === "sessions_revoked") {
    const revoked = val === true || val === 1 || str === "true";
    return revoked ? "Đã thu hồi phiên đăng nhập cũ" : `${label}: Không`;
  }
  if (key === "medical_locked") {
    const locked = val === true || val === 1 || str === "true";
    return `${label}: ${locked ? "Đã khóa y tế" : "Chưa khóa"}`;
  }
  if (key === "is_emergency_comp") {
    const isPa2 = val === true || val === 1 || str === "true";
    return `${label}: ${isPa2 ? "Có (Đền bù PA2 15%)" : "Không"}`;
  }
  if (key === "duration_minutes" || key === "duration_min") {
    const n = Number(val);
    return `${label}: ${Number.isFinite(n) ? `${n} phút` : str}`;
  }
  if (key === "weight_kg") {
    const n = Number(val);
    return `${label}: ${Number.isFinite(n) ? `${n} kg` : str}`;
  }
  if (key === "percent") {
    const n = Number(val);
    return `${label}: ${Number.isFinite(n) ? `${n > 0 ? "+" : ""}${n}%` : str}`;
  }
  if (key === "lead_time_days" || key === "safety_stock_days") {
    const n = Number(val);
    return `${label}: ${Number.isFinite(n) ? `${n} ngày` : str}`;
  }
  if (key === "quantity_delta") {
    const n = Number(val);
    return `${label}: ${Number.isFinite(n) ? `${n > 0 ? "+" : ""}${n}` : str}`;
  }
  if (key === "scope") {
    const s = str.toLowerCase();
    const mapped =
      s === "all"
        ? "Tất cả dịch vụ"
        : s === "vet" || s === "medical"
          ? "Nhóm Thú y & Lâm sàng"
          : s === "spa" || s === "care"
            ? "Nhóm Chăm sóc & Spa"
            : str;
    return `${label}: ${mapped}`;
  }
  if (key === "voucher_scope") {
    return `${label}: ${VOUCHER_SCOPE_VI[up] || str}`;
  }
  if (key === "product_type") {
    return `${label}: ${PRODUCT_TYPE_LABELS_VI[up] || str}`;
  }
  if (key === "roleCode" || key === "role_code" || key === "role") {
    return `${label}: ${ROLE_LABELS_VI[up] || str}`;
  }
  if (
    key === "account_status" ||
    key === "accountStatus" ||
    key === "status" ||
    key === "appointment_status" ||
    key === "order_status" ||
    key === "payment_status" ||
    key === "po_status" ||
    key === "leave_status" ||
    key === "return_status" ||
    key === "proposal_status" ||
    key === "option" ||
    key === "resolution_option" ||
    key === "password_status" ||
    key === "catalog_status"
  ) {
    return `${label}: ${STATUS_LABELS_VI[up] || str}`;
  }
  if (key === "discount_type") {
    return `${label}: ${up === "PERCENT" ? "Phần trăm (%)" : up === "FIXED" ? "Số tiền cố định (₫)" : str}`;
  }
  if (key === "submit_mode") {
    return `${label}: ${up === "SENT" ? "Gửi ngay cho NCC" : up === "DRAFT" ? "Lưu bản nháp" : str}`;
  }
  if (key === "note") {
    return str;
  }

  // Tiền tệ VNĐ
  if (CURRENCY_KEYS.has(key) && Number.isFinite(Number(val))) {
    const numVal = Number(val);
    if (OMIT_IF_ZERO_CURRENCY_KEYS.has(key) && numVal === 0) {
      return null;
    }
    return `${label}: ${formatVnd(numVal, key === "delta")}`;
  }

  // Boolean chung
  if (typeof val === "boolean") {
    return `${label}: ${val ? "Có" : "Không"}`;
  }

  // Thời gian ISO
  if (typeof val === "string") {
    if (isIsoDateTimeString(str)) {
      return `${label}: ${formatDateTimeDdMmYyyy(str)}`;
    }
    if (isIsoDateOnlyString(str)) {
      return `${label}: ${formatDateDdMmYyyy(str)}`;
    }
  }

  // Object/Array lồng nhau
  if (typeof val === "object") {
    if (Array.isArray(val)) {
      return `${label}: ${val.length} mục`;
    }
    return null;
  }

  return `${label}: ${str}`;
}

/**
 * Chuẩn hóa chuỗi `old_values` hoặc `new_values` (JSON hoặc text) sang tiếng Việt dễ đọc.
 */
export function formatAuditState(
  raw?: string | Record<string, unknown> | null,
  options?: AuditFormatOptions
): string {
  const empty = options?.emptyFallback ?? "—";
  if (raw === null || raw === undefined) return empty;
  if (typeof raw === "string" && !raw.trim()) return empty;

  const obj = safeParseAuditJson(raw);
  if (!obj) {
    const str = String(raw).trim();
    if (!str) return empty;
    const up = str.toUpperCase();
    if (STATUS_LABELS_VI[up]) return STATUS_LABELS_VI[up];
    if (str === "true") return "Có";
    if (str === "false") return "Không";
    if (isIsoDateTimeString(str)) return formatDateTimeDdMmYyyy(str);
    if (isIsoDateOnlyString(str)) return formatDateDdMmYyyy(str);
    return str;
  }

  const parts: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const formatted = formatSingleFieldEntry(k, v, options);
    if (formatted) parts.push(formatted);
  }
  return parts.length > 0 ? parts.slice(0, 6).join(" · ") : empty;
}

/**
 * Chuẩn hóa cặp Trước → Sau thay đổi. Khi cả 2 là JSON object, ưu tiên chỉ hiện các trường thay đổi.
 */
export function formatAuditDiffPair(
  oldRaw?: string | Record<string, unknown> | null,
  newRaw?: string | Record<string, unknown> | null,
  options?: AuditFormatOptions
): { before: string; after: string } {
  const oldObj = safeParseAuditJson(oldRaw);
  const newObj = safeParseAuditJson(newRaw);

  if (oldObj && newObj) {
    // Trường hợp đặc biệt: xóa dịch vụ (newObj = { deleted: true }) -> hiện đầy đủ thông tin cũ + "Đã xóa khỏi hệ thống"
    if (newObj.deleted === true || String(newObj.deleted) === "true") {
      return {
        before: formatAuditState(oldObj, options),
        after: "Đã xóa khỏi hệ thống",
      };
    }

    const allKeys = Array.from(
      new Set([...Object.keys(oldObj), ...Object.keys(newObj)])
    ).filter((k) => !SKIP_TECHNICAL_KEYS.has(k));

    const changedKeys = allKeys.filter(
      (k) => JSON.stringify(oldObj[k] ?? null) !== JSON.stringify(newObj[k] ?? null)
    );
    const keysToShow = (changedKeys.length > 0 ? changedKeys : allKeys).slice(0, 6);

    const renderSubset = (obj: Record<string, unknown>) => {
      const parts: string[] = [];
      for (const k of keysToShow) {
        const formatted = formatSingleFieldEntry(k, obj[k], options);
        if (formatted) parts.push(formatted);
      }
      return parts.length > 0 ? parts.join(" · ") : "—";
    };

    return {
      before: renderSubset(oldObj),
      after: renderSubset(newObj),
    };
  }

  return {
    before: formatAuditState(oldRaw, options),
    after: formatAuditState(newRaw, options),
  };
}

/**
 * Bộ lọc phân hệ chính xác cho từng màn hình Audit Log để tránh lẫn dữ liệu giữa các phân hệ.
 */
export interface MinimalAuditLogRow {
  audit_group?: string | null;
  action_type?: string | null;
  entity_name?: string | null;
  entity_id?: string | number | null;
}

export function isStaffAuditRow(row: MinimalAuditLogRow): boolean {
  const act = String(row.action_type || "").toUpperCase();
  const ent = String(row.entity_name || "").toLowerCase();
  return (
    ent.includes("leave") ||
    ent.includes("extra_shift") ||
    ent.includes("salary") ||
    act.includes("LEAVE") ||
    act.includes("EXTRA_SHIFT") ||
    act.includes("EMERGENCY") ||
    act.includes("SALARY")
  );
}

export function isBookingAuditRow(row: MinimalAuditLogRow): boolean {
  const grp = String(row.audit_group || "").toUpperCase();
  const act = String(row.action_type || "").toUpperCase();
  const ent = String(row.entity_name || "").toLowerCase();
  return (
    grp === "BOOKING_POS" ||
    ent.includes("appointment") ||
    ent.includes("service") ||
    act.includes("EMERGENCY_REASSIGNMENT") ||
    act === "EMERGENCY_LEAVE_CREATE"
  );
}

export function isPetAuditRow(row: MinimalAuditLogRow): boolean {
  const grp = String(row.audit_group || "").toUpperCase();
  const act = String(row.action_type || "").toUpperCase();
  const ent = String(row.entity_name || "").toLowerCase();
  return (
    grp === "CLINICAL_CARE" ||
    ent.includes("pet") ||
    act.includes("PET") ||
    act.includes("SOAP") ||
    act.includes("MEDICAL")
  );
}

/**
 * Chuẩn hóa ghi chú nội bộ/hiển thị lịch hẹn (dọn cụm từ cũ "POS" và "Chuyển khoản / QR" trên DB cũ).
 */
export function formatBookingInternalNote(
  raw?: string | null
): string | undefined {
  if (!raw) return undefined;
  const cleaned = String(raw)
    .replace(/\btại quầy\s*\(?POS\)?/gi, "tại quầy")
    .replace(/\bChuyển khoản\s*(?:\/\s*QR|QR)\b/gi, "Chuyển khoản")
    .trim();
  return cleaned || undefined;
}
