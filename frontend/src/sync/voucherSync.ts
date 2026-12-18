import type { UserAccount } from '@/types/animora.type';

export const VOUCHERS_SYNC_EVENT = 'animora_vouchers_sync';

export type VoucherScope = 'shop' | 'service' | 'all';
export type VoucherStatus = 'active' | 'paused' | 'expired';
export type EffectiveVoucherStatus =
  | 'active'
  | 'paused'
  | 'exhausted'
  | 'expired'
  | 'upcoming';

export interface ShopVoucher {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number;
  applicableTo: string;
  /** Phạm vi áp dụng chuẩn DB v1.5 (`dbo.vouchers.voucher_scope`): shop | service | all */
  applicableScope: VoucherScope;
  startDate: string; // YYYY-MM-DD (UTC+7)
  endDate: string; // YYYY-MM-DD (UTC+7)
  usedCount: number;
  maxUsage: number;
  status: VoucherStatus;
  /** Cờ Voucher đền bù 15% phát sinh từ Nghỉ đột xuất PA2 (`dbo.vouchers.is_emergency_comp`) */
  isEmergencyComp?: boolean;
  /** Khóa đích danh theo SĐT 10 số VN cho mã đền bù PA2 */
  targetCustomerPhone?: string;
  targetCustomerName?: string;
  /** Mã lịch hẹn gốc phát sinh mã đền bù PA2 (deep-link sang /bookings?code=...) */
  sourceBookingCode?: string;
}

export type AdminVoucher = ShopVoucher;

export interface VoucherUsageRecord {
  id: string;
  voucherId: string;
  voucherCode: string;
  customerKey: string;
  customerName?: string;
  customerPhone?: string;
  orderCode: string;
  referenceType?: 'shop_order' | 'booking';
  discountAmount: number;
  usageStatus: 'Used' | 'Reverted';
  usedAt: string;
  revertedAt?: string;
  revertReason?: string;
}

export type VoucherAuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'ISSUE_PA2'
  | 'PAUSE'
  | 'ACTIVATE'
  | 'DELETE'
  | 'REVERT';

export interface VoucherAuditLogEntry {
  id: string;
  actorLabel: string;
  action: VoucherAuditAction;
  voucherCode: string;
  detail: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  timestamp: string;
}

export const VOUCHER_SCOPE_LABELS: Record<VoucherScope, string> = {
  shop: 'Cửa hàng (Shop)',
  service: 'Dịch vụ (Khám & Spa)',
  all: 'Toàn hệ thống (Shop & DV)',
};

export function normalizeVoucherPhone(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('84') && digits.length === 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function getLocalDateIso(offsetDays = 0, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatLocalDateTimeNow(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

export function dispatchVouchersSync(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(VOUCHERS_SYNC_EVENT));
  }
}

function normalizeScope(raw?: string): VoucherScope {
  if (raw === 'service' || raw === 'all' || raw === 'shop') return raw;
  return 'shop';
}

export function getEffectiveVoucherStatus(
  v: Pick<ShopVoucher, 'usedCount' | 'maxUsage' | 'status' | 'startDate' | 'endDate'>,
  todayIso = getLocalDateIso(0)
): EffectiveVoucherStatus {
  if (v.usedCount >= v.maxUsage) return 'exhausted';
  if (v.status === 'expired' || (todayIso && v.endDate && v.endDate < todayIso)) {
    return 'expired';
  }
  if (v.status === 'paused') return 'paused';
  if (todayIso && v.startDate && v.startDate > todayIso) {
    return 'upcoming';
  }
  return 'active';
}

export function isVoucherScopeCompatible(
  voucherScope: VoucherScope | undefined,
  targetScope: 'shop' | 'service'
): boolean {
  const normalized = normalizeScope(voucherScope);
  if (normalized === 'all') return true;
  return normalized === targetScope;
}

export function isVoucherAllowedForCustomer(
  voucher: Pick<ShopVoucher, 'targetCustomerPhone'>,
  params?: { currentUser?: UserAccount | null; customerPhone?: string | null }
): boolean {
  const lockedPhone = normalizeVoucherPhone(voucher.targetCustomerPhone);
  if (!lockedPhone) return true;
  const candidatePhones = [
    normalizeVoucherPhone(params?.customerPhone),
    normalizeVoucherPhone(params?.currentUser?.phone),
  ].filter(Boolean);
  return candidatePhones.includes(lockedPhone);
}

export function computeVoucherDiscountAmount(
  voucher: Pick<ShopVoucher, 'discountType' | 'discountValue' | 'maxDiscount'>,
  subtotal: number
): number {
  const safeSubtotal = Math.max(0, Math.round(subtotal || 0));
  if (safeSubtotal <= 0) return 0;
  let discount = 0;
  if (voucher.discountType === 'percent') {
    discount = Math.round((safeSubtotal * voucher.discountValue) / 100);
    if (voucher.maxDiscount !== undefined && voucher.maxDiscount > 0) {
      discount = Math.min(discount, voucher.maxDiscount);
    }
  } else {
    discount = Math.round(voucher.discountValue);
  }
  return Math.min(safeSubtotal, Math.max(0, discount));
}

export interface VoucherFormValidationResult {
  valid: boolean;
  errorMessage?: string;
}

export function validateVoucherFormInput(
  input: {
    code: string;
    discountType: 'percent' | 'fixed';
    discountValue: number;
    minOrderValue: number;
    maxDiscount?: number;
    applicableTo: string;
    applicableScope?: VoucherScope;
    startDate: string;
    endDate: string;
    maxUsage: number;
  },
  existingVouchers: ShopVoucher[],
  options?: {
    editingId?: string;
    existingUsedCount?: number;
    todayIso?: string;
  }
): VoucherFormValidationResult {
  const normalizedCode = String(input.code || '').trim().toUpperCase();
  if (!normalizedCode) {
    return { valid: false, errorMessage: 'Vui lòng nhập mã voucher!' };
  }
  if (!/^[A-Z0-9_-]{2,50}$/.test(normalizedCode)) {
    return {
      valid: false,
      errorMessage: 'Mã voucher chỉ gồm chữ hoa, số, "-" hoặc "_" (2–50 ký tự).',
    };
  }
  if (
    existingVouchers.some(
      (v) =>
        v.id !== options?.editingId &&
        v.code.toUpperCase() === normalizedCode
    )
  ) {
    return {
      valid: false,
      errorMessage: `Mã voucher ${normalizedCode} đã tồn tại trong hệ thống!`,
    };
  }
  if (!String(input.applicableTo || '').trim()) {
    return { valid: false, errorMessage: 'Vui lòng nhập mô tả phạm vi áp dụng!' };
  }
  if (!Number.isFinite(input.discountValue) || input.discountValue <= 0) {
    return { valid: false, errorMessage: 'Mức giảm giá phải lớn hơn 0!' };
  }
  if (input.discountType === 'percent' && input.discountValue > 100) {
    return {
      valid: false,
      errorMessage: 'Mức giảm theo % không được vượt quá 100%!',
    };
  }
  if (!Number.isFinite(input.minOrderValue) || input.minOrderValue < 0) {
    return { valid: false, errorMessage: 'Giá trị đơn tối thiểu không được âm!' };
  }
  if (
    input.discountType === 'percent' &&
    input.maxDiscount !== undefined &&
    (!Number.isFinite(input.maxDiscount) || input.maxDiscount < 0)
  ) {
    return { valid: false, errorMessage: 'Mức giảm tối đa không được âm!' };
  }
  if (!Number.isInteger(input.maxUsage) || input.maxUsage < 1) {
    return { valid: false, errorMessage: 'Giới hạn lượt sử dụng phải từ 1 trở lên!' };
  }
  if (
    typeof options?.existingUsedCount === 'number' &&
    options.existingUsedCount > 0 &&
    input.maxUsage < options.existingUsedCount
  ) {
    return {
      valid: false,
      errorMessage: `Giới hạn lượt dùng mới (${input.maxUsage}) không được thấp hơn số lượt đã sử dụng (${options.existingUsedCount})!`,
    };
  }
  if (!input.startDate || !input.endDate) {
    return { valid: false, errorMessage: 'Vui lòng chọn ngày bắt đầu và kết thúc!' };
  }
  if (input.endDate < input.startDate) {
    return {
      valid: false,
      errorMessage: 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu!',
    };
  }
  if (
    options?.editingId &&
    typeof options.existingUsedCount === 'number' &&
    options.existingUsedCount > 0 &&
    options.todayIso &&
    input.endDate < options.todayIso
  ) {
    return {
      valid: false,
      errorMessage: 'Ngày gia hạn kết thúc phải từ hôm nay trở đi!',
    };
  }
  return { valid: true };
}

/**
 * BR-VCH-02 & AnimoraDB v1.5 (`VOUCHER.USE = KH`):
 * - Chỉ Khách hàng (`owner`) hoặc khách chưa đăng nhập ở bước xem giỏ hàng mới được tự áp voucher.
 * - Lễ tân (`receptionist`) chỉ được phép áp hộ cho khách hàng cụ thể khi đặt lịch tại quầy (`onBehalfOfCustomer = true`).
 * - Chặn tuyệt đối Bác sĩ (`vet`), NVCS (`care_staff`), Quản lý (`manager`), Admin (`admin`), Supplier (`supplier`).
 */
export function canUseVoucherRole(
  currentUser?: UserAccount | null,
  onBehalfOfCustomer = false
): boolean {
  if (!currentUser) return true;
  if (currentUser.role === 'owner') return true;
  if (onBehalfOfCustomer && currentUser.role === 'receptionist') return true;
  return false;
}

export function resolveCustomerUsageKey(
  currentUser?: UserAccount | null,
  customerPhone?: string | null
): string {
  const normPhone = normalizeVoucherPhone(customerPhone || currentUser?.phone);
  if (currentUser?.id && currentUser.role === 'owner') {
    return currentUser.id;
  }
  if (normPhone) return `phone:${normPhone}`;
  if (!currentUser) return 'guest';
  return currentUser.id || currentUser.email || 'owner';
}
