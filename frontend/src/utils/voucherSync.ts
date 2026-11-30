import type { UserAccount } from '@/types/animora.type';

export const VOUCHERS_STORAGE_KEY = 'animora_admin_vouchers_v2';
export const VOUCHERS_SEEDED_KEY = 'animora_shop_vouchers_seeded_v4';
export const VOUCHER_USAGE_HISTORY_KEY = 'animora_voucher_usage_history_v1';
export const VOUCHER_USAGE_SEEDED_KEY = 'animora_voucher_usage_seeded_v1';
export const VOUCHER_AUDIT_LOG_KEY = 'animora_voucher_audit_log_v1';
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

export const INITIAL_SHOP_VOUCHERS: ShopVoucher[] = [
  {
    id: 'vouch-1',
    code: 'ANIMORA10',
    discountType: 'percent',
    discountValue: 10,
    minOrderValue: 0,
    maxDiscount: 150000,
    applicableTo: 'Toàn bộ sản phẩm Shop Animora',
    applicableScope: 'shop',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    usedCount: 18,
    maxUsage: 500,
    status: 'active',
  },
  {
    id: 'vouch-2',
    code: 'ANIMORA50K',
    discountType: 'fixed',
    discountValue: 50000,
    minOrderValue: 200000,
    applicableTo: 'Đơn hàng Shop từ 200.000₫',
    applicableScope: 'shop',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    usedCount: 35,
    maxUsage: 300,
    status: 'active',
  },
  {
    id: 'vouch-3',
    code: 'WELCOME20',
    discountType: 'percent',
    discountValue: 20,
    minOrderValue: 0,
    maxDiscount: 100000,
    applicableTo: 'Khách hàng mới mua sản phẩm Shop',
    applicableScope: 'shop',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    usedCount: 24,
    maxUsage: 200,
    status: 'active',
  },
  {
    id: 'vouch-4',
    code: 'PETLOVE30K',
    discountType: 'fixed',
    discountValue: 30000,
    minOrderValue: 0,
    applicableTo: 'Thức ăn & Phụ kiện thú cưng tại Shop',
    applicableScope: 'shop',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    usedCount: 12,
    maxUsage: 250,
    status: 'active',
  },
  {
    id: 'vouch-5',
    code: 'ANIMORA_SHOP15',
    discountType: 'percent',
    discountValue: 15,
    minOrderValue: 300000,
    maxDiscount: 100000,
    applicableTo: 'Đơn hàng Shop từ 300.000₫',
    applicableScope: 'shop',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    usedCount: 42,
    maxUsage: 100,
    status: 'active',
  },
  {
    id: 'vouch-srv-1',
    code: 'SPA_CARE15',
    discountType: 'percent',
    discountValue: 15,
    minOrderValue: 250000,
    maxDiscount: 100000,
    applicableTo: 'Dịch vụ Spa, Tắm & Cắt tỉa lông (Online & Quầy LT)',
    applicableScope: 'service',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    usedCount: 14,
    maxUsage: 150,
    status: 'active',
  },
  {
    id: 'vouch-all-1',
    code: 'ANIMORA_ALL20',
    discountType: 'percent',
    discountValue: 20,
    minOrderValue: 300000,
    maxDiscount: 120000,
    applicableTo: 'Ưu đãi thành viên toàn hệ thống (Cả Dịch vụ & Cửa hàng)',
    applicableScope: 'all',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    usedCount: 9,
    maxUsage: 120,
    status: 'active',
  },
  {
    id: 'vouch-pa2-seed',
    code: 'ANIMORA15-1012',
    discountType: 'percent',
    discountValue: 15,
    minOrderValue: 0,
    applicableTo:
      'Voucher đền bù 15% Nghỉ đột xuất (PA2) cho lịch DL-2026-1012 — Nguyễn Minh Anh',
    applicableScope: 'all',
    startDate: '2026-11-10',
    endDate: '2026-12-31',
    usedCount: 0,
    maxUsage: 1,
    status: 'active',
    isEmergencyComp: true,
    targetCustomerPhone: '0901234567',
    targetCustomerName: 'Nguyễn Minh Anh',
    sourceBookingCode: 'DL-2026-1012',
  },
  {
    id: 'vouch-6',
    code: 'VACCINE_CARE20',
    discountType: 'percent',
    discountValue: 20,
    minOrderValue: 400000,
    maxDiscount: 150000,
    applicableTo: 'Gói tiêm phòng & chăm sóc y tế thú cưng',
    applicableScope: 'service',
    startDate: '2026-10-15',
    endDate: '2026-11-15',
    usedCount: 50,
    maxUsage: 50,
    status: 'expired',
  },
  {
    id: 'vouch-7',
    code: 'FLASH_SALE_1111',
    discountType: 'percent',
    discountValue: 25,
    minOrderValue: 500000,
    maxDiscount: 200000,
    applicableTo: 'Toàn bộ sản phẩm cửa hàng Shop',
    applicableScope: 'shop',
    startDate: '2026-11-11',
    endDate: '2026-11-12',
    usedCount: 0,
    maxUsage: 300,
    status: 'paused',
  },
  {
    id: 'vou-5',
    code: 'SUMMER_PET26',
    discountType: 'percent',
    discountValue: 10,
    minOrderValue: 200000,
    maxDiscount: 80000,
    applicableTo: 'Đơn hàng Shop mùa hè',
    applicableScope: 'shop',
    startDate: '2026-08-01',
    endDate: '2026-08-31',
    usedCount: 64,
    maxUsage: 150,
    status: 'expired',
  },
];

export const INITIAL_SEED_USAGE_HISTORY: VoucherUsageRecord[] = [
  {
    id: 'vuh-seed-1',
    voucherId: 'vouch-1',
    voucherCode: 'ANIMORA10',
    customerKey: 'seed-kh-1',
    customerName: 'Phan Thị Đinh Thùy',
    customerPhone: '0909887766',
    orderCode: 'ORD-94790',
    referenceType: 'shop_order',
    discountAmount: 89000,
    usageStatus: 'Used',
    usedAt: '2026-11-24 11:05:00',
  },
  {
    id: 'vuh-seed-2',
    voucherId: 'vouch-srv-1',
    voucherCode: 'SPA_CARE15',
    customerKey: 'seed-kh-2',
    customerName: 'Nguyễn Minh Anh',
    customerPhone: '0901234567',
    orderCode: 'DL-2026-0981',
    referenceType: 'booking',
    discountAmount: 75000,
    usageStatus: 'Used',
    usedAt: '2026-11-23 09:30:00',
  },
  {
    id: 'vuh-seed-3',
    voucherId: 'vouch-2',
    voucherCode: 'ANIMORA50K',
    customerKey: 'seed-kh-3',
    customerName: 'Đỗ Quốc Bảo',
    customerPhone: '0912345678',
    orderCode: 'ORD-94755',
    referenceType: 'shop_order',
    discountAmount: 50000,
    usageStatus: 'Used',
    usedAt: '2026-11-22 16:10:00',
  },
  {
    id: 'vuh-seed-4',
    voucherId: 'vouch-all-1',
    voucherCode: 'ANIMORA_ALL20',
    customerKey: 'seed-kh-4',
    customerName: 'Trần Minh Quân',
    customerPhone: '0903456789',
    orderCode: 'DL-2026-0960',
    referenceType: 'booking',
    discountAmount: 90000,
    usageStatus: 'Reverted',
    usedAt: '2026-11-20 10:15:00',
    revertedAt: '2026-11-20 14:20:00',
    revertReason: 'Khách hủy lịch miễn phí trước ≥ 3 giờ',
  },
];

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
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

function normalizeVoucherRecord(raw: Partial<ShopVoucher>): ShopVoucher {
  const normalizedPhone = normalizeVoucherPhone(raw.targetCustomerPhone);
  return {
    id: raw.id || `vouch-${Date.now()}`,
    code: String(raw.code || '').trim().toUpperCase(),
    discountType: raw.discountType === 'fixed' ? 'fixed' : 'percent',
    discountValue: Number(raw.discountValue ?? 0),
    minOrderValue: Number(raw.minOrderValue ?? 0),
    maxDiscount:
      raw.discountType === 'percent' &&
      raw.maxDiscount !== undefined &&
      raw.maxDiscount !== null &&
      Number(raw.maxDiscount) > 0
        ? Number(raw.maxDiscount)
        : undefined,
    applicableTo: String(raw.applicableTo || 'Toàn bộ sản phẩm Shop Animora'),
    applicableScope: normalizeScope(raw.applicableScope),
    startDate: String(raw.startDate || ''),
    endDate: String(raw.endDate || ''),
    usedCount: Math.max(0, Number(raw.usedCount ?? 0)),
    maxUsage: Math.max(1, Number(raw.maxUsage ?? 1)),
    status:
      raw.status === 'paused' || raw.status === 'expired' ? raw.status : 'active',
    isEmergencyComp: Boolean(raw.isEmergencyComp),
    targetCustomerPhone: normalizedPhone || undefined,
    targetCustomerName: raw.targetCustomerName?.trim() || undefined,
    sourceBookingCode: raw.sourceBookingCode?.trim() || undefined,
  };
}

function ensureUniqueVoucherIds(vouchers: ShopVoucher[]): {
  items: ShopVoucher[];
  changed: boolean;
} {
  const seenIds = new Set<string>();
  let changed = false;

  const items = vouchers.map((voucher, index) => {
    let nextId = voucher.id;
    if (!nextId || seenIds.has(nextId)) {
      const codeSlug = voucher.code
        ? voucher.code.toLowerCase().replace(/[^a-z0-9]+/g, '-')
        : `item-${index + 1}`;
      nextId = `vouch-${codeSlug}`;
      let suffix = 2;
      while (seenIds.has(nextId)) {
        nextId = `vouch-${codeSlug}-${suffix++}`;
      }
      changed = true;
    }
    seenIds.add(nextId);
    return nextId === voucher.id ? voucher : { ...voucher, id: nextId };
  });

  return { items, changed };
}

export function readVouchersFromStorage(): ShopVoucher[] {
  const saved = readJsonStorage<Partial<ShopVoucher>[]>(VOUCHERS_STORAGE_KEY, []);
  if (Array.isArray(saved) && saved.length > 0) {
    const normalized = saved.map(normalizeVoucherRecord);
    const seeded = readJsonStorage<boolean>(VOUCHERS_SEEDED_KEY, false);
    if (!seeded) {
      const existingCodes = new Set(normalized.map((v) => v.code));
      const merged = [
        ...normalized,
        ...INITIAL_SHOP_VOUCHERS.filter((seed) => !existingCodes.has(seed.code)),
      ];
      const { items } = ensureUniqueVoucherIds(merged);
      writeJsonStorage(VOUCHERS_STORAGE_KEY, items);
      writeJsonStorage(VOUCHERS_SEEDED_KEY, true);
      return items;
    }
    const { items, changed } = ensureUniqueVoucherIds(normalized);
    if (changed) {
      writeJsonStorage(VOUCHERS_STORAGE_KEY, items);
    }
    return items;
  }

  const { items } = ensureUniqueVoucherIds(INITIAL_SHOP_VOUCHERS);
  writeJsonStorage(VOUCHERS_STORAGE_KEY, items);
  writeJsonStorage(VOUCHERS_SEEDED_KEY, true);
  return items;
}

export function writeVouchersToStorage(vouchers: ShopVoucher[]): void {
  const { items } = ensureUniqueVoucherIds(vouchers.map(normalizeVoucherRecord));
  writeJsonStorage(VOUCHERS_STORAGE_KEY, items);
  dispatchVouchersSync();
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
 * BR-VCH-05: Sửa / Gia hạn Voucher thông minh với khóa an toàn:
 * - Nếu `usedCount === 0`: cho sửa đầy đủ các trường (kiểm tra trùng mã).
 * - Nếu `usedCount > 0`: khóa cứng `code`, `discountType`, `discountValue`, `maxDiscount`,
 *   `applicableScope`, `isEmergencyComp`, `targetCustomerPhone`; chỉ cho gia hạn `endDate`,
 *   nâng `maxUsage >= usedCount` và cập nhật mô tả `applicableTo`.
 */
export function updateVoucherWithSafetyLock(params: {
  voucherId: string;
  patch: {
    code?: string;
    discountType?: 'percent' | 'fixed';
    discountValue?: number;
    minOrderValue?: number;
    maxDiscount?: number;
    applicableTo?: string;
    applicableScope?: VoucherScope;
    startDate?: string;
    endDate?: string;
    maxUsage?: number;
  };
  vouchers?: ShopVoucher[];
  actorLabel?: string;
  todayIso?: string;
}): {
  ok: boolean;
  errorMessage?: string;
  updatedVoucher?: ShopVoucher;
  vouchers?: ShopVoucher[];
  auditLogs?: VoucherAuditLogEntry[];
} {
  const list = params.vouchers ?? readVouchersFromStorage();
  const target = list.find((v) => v.id === params.voucherId);
  if (!target) {
    return { ok: false, errorMessage: 'Không tìm thấy mã voucher cần cập nhật!' };
  }

  const today = params.todayIso ?? getLocalDateIso(0);
  const isLocked = target.usedCount > 0;

  const candidate: ShopVoucher = isLocked
    ? {
        ...target,
        applicableTo:
          params.patch.applicableTo !== undefined
            ? params.patch.applicableTo.trim()
            : target.applicableTo,
        endDate: params.patch.endDate ?? target.endDate,
        maxUsage:
          params.patch.maxUsage !== undefined
            ? params.patch.maxUsage
            : target.maxUsage,
        status:
          target.status === 'expired' &&
          (params.patch.endDate ?? target.endDate) >= today
            ? 'active'
            : target.status,
      }
    : {
        ...target,
        code: (params.patch.code ?? target.code).trim().toUpperCase(),
        discountType: params.patch.discountType ?? target.discountType,
        discountValue: params.patch.discountValue ?? target.discountValue,
        minOrderValue: params.patch.minOrderValue ?? target.minOrderValue,
        maxDiscount:
          (params.patch.discountType ?? target.discountType) === 'percent'
            ? params.patch.maxDiscount && params.patch.maxDiscount > 0
              ? params.patch.maxDiscount
              : undefined
            : undefined,
        applicableTo: (params.patch.applicableTo ?? target.applicableTo).trim(),
        applicableScope: params.patch.applicableScope ?? target.applicableScope,
        startDate: params.patch.startDate ?? target.startDate,
        endDate: params.patch.endDate ?? target.endDate,
        maxUsage: params.patch.maxUsage ?? target.maxUsage,
        status:
          target.status === 'expired' &&
          (params.patch.endDate ?? target.endDate) >= today
            ? 'active'
            : target.status,
      };

  const check = validateVoucherFormInput(
    {
      code: candidate.code,
      discountType: candidate.discountType,
      discountValue: candidate.discountValue,
      minOrderValue: candidate.minOrderValue,
      maxDiscount: candidate.maxDiscount,
      applicableTo: candidate.applicableTo,
      applicableScope: candidate.applicableScope,
      startDate: candidate.startDate,
      endDate: candidate.endDate,
      maxUsage: candidate.maxUsage,
    },
    list,
    {
      editingId: target.id,
      existingUsedCount: target.usedCount,
      todayIso: today,
    }
  );
  if (!check.valid) {
    return { ok: false, errorMessage: check.errorMessage };
  }

  const nextList = list.map((v) => (v.id === target.id ? candidate : v));
  writeVouchersToStorage(nextList);

  const auditLogs = appendVoucherAuditLog({
    action: 'UPDATE',
    voucherCode: candidate.code,
    actorLabel: params.actorLabel,
    detail: isLocked
      ? `Gia hạn / cập nhật giới hạn mã đang dùng ${candidate.code} (HSD → ${candidate.endDate}, Lượt tối đa → ${candidate.maxUsage})`
      : `Cập nhật thông số mã chưa dùng ${candidate.code}`,
    oldValues: {
      endDate: target.endDate,
      maxUsage: target.maxUsage,
      applicableTo: target.applicableTo,
      applicableScope: target.applicableScope,
      discountValue: target.discountValue,
    },
    newValues: {
      endDate: candidate.endDate,
      maxUsage: candidate.maxUsage,
      applicableTo: candidate.applicableTo,
      applicableScope: candidate.applicableScope,
      discountValue: candidate.discountValue,
    },
  });

  return {
    ok: true,
    updatedVoucher: candidate,
    vouchers: nextList,
    auditLogs,
  };
}

/**
 * BR-VCH-03 (PA2 Nghỉ đột xuất):
 * Tự động phát hành bản ghi Voucher 15% thật vào kho chung (`animora_admin_vouchers_v2`),
 * khóa đích danh theo SĐT 10 số khách bị ảnh hưởng, HSD 30 ngày, `maxUsage = 1`, `scope = 'all'`.
 */
export function issueEmergencyCompensationVoucher(params: {
  voucherCode: string;
  customerName: string;
  customerPhone: string;
  sourceBookingCode: string;
  discountPercent?: number;
  validDays?: number;
  actorLabel?: string;
  now?: Date;
}): ShopVoucher {
  const now = params.now ?? new Date();
  const code = params.voucherCode.trim().toUpperCase();
  const normPhone = normalizeVoucherPhone(params.customerPhone);
  const existing = readVouchersFromStorage();
  const already = existing.find((v) => v.code.toUpperCase() === code);
  if (already) {
    return already;
  }

  const discountPct = params.discountPercent ?? 15;
  const created: ShopVoucher = {
    id: `vouch-pa2-${Date.now()}`,
    code,
    discountType: 'percent',
    discountValue: discountPct,
    minOrderValue: 0,
    maxDiscount: undefined,
    applicableTo: `Voucher đền bù ${discountPct}% Nghỉ đột xuất (PA2) cho lịch ${params.sourceBookingCode} — ${params.customerName}`,
    applicableScope: 'all',
    startDate: getLocalDateIso(0, now),
    endDate: getLocalDateIso(params.validDays ?? 30, now),
    usedCount: 0,
    maxUsage: 1,
    status: 'active',
    isEmergencyComp: true,
    targetCustomerPhone: normPhone || undefined,
    targetCustomerName: params.customerName.trim() || undefined,
    sourceBookingCode: params.sourceBookingCode.trim(),
  };

  writeVouchersToStorage([created, ...existing]);
  appendVoucherAuditLog({
    action: 'ISSUE_PA2',
    voucherCode: created.code,
    actorLabel: params.actorLabel,
    detail: `Tự động cấp Voucher đền bù ${discountPct}% (PA2) cho ${params.customerName}${
      normPhone ? ` (${normPhone})` : ''
    } từ lịch ${params.sourceBookingCode}`,
    oldValues: null,
    newValues: {
      code: created.code,
      discountValue: discountPct,
      applicableScope: 'all',
      maxUsage: 1,
      targetCustomerPhone: normPhone || null,
      sourceBookingCode: params.sourceBookingCode,
      endDate: created.endDate,
    },
  });

  return created;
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

export function readVoucherUsageHistory(): VoucherUsageRecord[] {
  const saved = readJsonStorage<VoucherUsageRecord[]>(VOUCHER_USAGE_HISTORY_KEY, []);
  return Array.isArray(saved) ? saved : [];
}

/** Seed lịch sử sử dụng mẫu cho màn hình Quản lý / Admin khi chưa có dữ liệu demo. */
export function ensureSeededVoucherUsageHistory(): VoucherUsageRecord[] {
  const existing = readVoucherUsageHistory();
  const seeded = readJsonStorage<boolean>(VOUCHER_USAGE_SEEDED_KEY, false);
  if (existing.length > 0 || seeded) {
    return existing;
  }
  writeJsonStorage(VOUCHER_USAGE_HISTORY_KEY, INITIAL_SEED_USAGE_HISTORY);
  writeJsonStorage(VOUCHER_USAGE_SEEDED_KEY, true);
  return INITIAL_SEED_USAGE_HISTORY;
}

export function hasCustomerUsedVoucher(
  voucherCode: string,
  currentUser?: UserAccount | null,
  customerPhone?: string | null
): boolean {
  const code = voucherCode.trim().toUpperCase();
  const normPhone = normalizeVoucherPhone(customerPhone || currentUser?.phone);
  const customerKey = currentUser?.role === 'owner'
    ? resolveCustomerUsageKey(currentUser, customerPhone)
    : normPhone
    ? `phone:${normPhone}`
    : '';

  if (!customerKey && !normPhone) return false;

  const history = readVoucherUsageHistory();
  return history.some((entry) => {
    if (entry.voucherCode !== code || entry.usageStatus !== 'Used') return false;
    if (customerKey && entry.customerKey === customerKey) return true;
    if (normPhone && normalizeVoucherPhone(entry.customerPhone) === normPhone) {
      return true;
    }
    return false;
  });
}

export function recordVoucherUsageInStorage(params: {
  voucherCode: string;
  currentUser?: UserAccount | null;
  customerName?: string;
  customerPhone?: string;
  orderCode: string;
  referenceType?: 'shop_order' | 'booking';
  discountAmount: number;
  now?: Date;
}): void {
  const code = params.voucherCode.trim().toUpperCase();
  if (!code) return;

  const history = readVoucherUsageHistory();
  if (
    history.some(
      (h) =>
        h.orderCode.toUpperCase() === params.orderCode.toUpperCase() &&
        h.usageStatus === 'Used'
    )
  ) {
    return;
  }

  const vouchers = readVouchersFromStorage();
  const target = vouchers.find((v) => v.code === code);
  if (target) {
    const updated = vouchers.map((v) =>
      v.code === code
        ? { ...v, usedCount: Math.min(v.maxUsage, v.usedCount + 1) }
        : v
    );
    writeVouchersToStorage(updated);
  }

  const normPhone = normalizeVoucherPhone(
    params.customerPhone || params.currentUser?.phone
  );
  const entry: VoucherUsageRecord = {
    id: `vuh-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    voucherId: target?.id || code,
    voucherCode: code,
    customerKey: resolveCustomerUsageKey(params.currentUser, normPhone),
    customerName: params.customerName || params.currentUser?.fullName || undefined,
    customerPhone: normPhone || undefined,
    orderCode: params.orderCode,
    referenceType: params.referenceType ?? 'shop_order',
    discountAmount: Math.max(0, Math.round(params.discountAmount)),
    usageStatus: 'Used',
    usedAt: formatLocalDateTimeNow(params.now),
  };

  writeJsonStorage(VOUCHER_USAGE_HISTORY_KEY, [entry, ...history]);
  dispatchVouchersSync();
}

export function revertVoucherUsageInStorage(
  orderCode: string,
  reason?: string,
  actorLabel?: string,
  now: Date = new Date()
): boolean {
  const codeKey = String(orderCode || '').trim().toUpperCase();
  if (!codeKey) return false;

  const history = readVoucherUsageHistory();
  let revertedVoucherCode = '';
  let revertedRefType: string = 'shop_order';
  const revertedAt = formatLocalDateTimeNow(now);

  const nextHistory = history.map((entry) => {
    if (entry.orderCode.toUpperCase() === codeKey && entry.usageStatus === 'Used') {
      revertedVoucherCode = entry.voucherCode;
      revertedRefType = entry.referenceType ?? 'shop_order';
      return {
        ...entry,
        usageStatus: 'Reverted' as const,
        revertedAt,
        revertReason: reason || entry.revertReason,
      };
    }
    return entry;
  });

  if (!revertedVoucherCode) return false;

  writeJsonStorage(VOUCHER_USAGE_HISTORY_KEY, nextHistory);

  const vouchers = readVouchersFromStorage();
  const nextVouchers = vouchers.map((v) =>
    v.code === revertedVoucherCode
      ? { ...v, usedCount: Math.max(0, v.usedCount - 1) }
      : v
  );
  writeVouchersToStorage(nextVouchers);

  appendVoucherAuditLog({
    action: 'REVERT',
    voucherCode: revertedVoucherCode,
    actorLabel: actorLabel || 'Hệ thống tự động hoàn lượt',
    detail: `Hoàn lại 1 lượt mã ${revertedVoucherCode} từ ${
      revertedRefType === 'booking' ? 'lịch hẹn' : 'đơn Shop'
    } ${codeKey}${reason ? ` (${reason})` : ''}`,
    oldValues: { orderCode: codeKey, usageStatus: 'Used' },
    newValues: { orderCode: codeKey, usageStatus: 'Reverted' },
    now,
  });

  return true;
}

export function readVoucherAuditLogs(): VoucherAuditLogEntry[] {
  const saved = readJsonStorage<VoucherAuditLogEntry[]>(VOUCHER_AUDIT_LOG_KEY, []);
  return Array.isArray(saved) ? saved : [];
}

export function appendVoucherAuditLog(
  entry: Omit<VoucherAuditLogEntry, 'id' | 'actorLabel' | 'timestamp'> & {
    actorLabel?: string;
    now?: Date;
  }
): VoucherAuditLogEntry[] {
  const existing = readVoucherAuditLogs();
  const { actorLabel, now, ...rest } = entry;
  const nextEntry: VoucherAuditLogEntry = {
    ...rest,
    id: `vlog-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    actorLabel: actorLabel || 'Đã xử lý bởi Quản lý',
    timestamp: formatLocalDateTimeNow(now),
  };
  const next = [nextEntry, ...existing].slice(0, 100);
  writeJsonStorage(VOUCHER_AUDIT_LOG_KEY, next);
  dispatchVouchersSync();
  return next;
}
