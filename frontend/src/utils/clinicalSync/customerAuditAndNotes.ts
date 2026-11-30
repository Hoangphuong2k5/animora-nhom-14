import { safeGetStorage, safeSetStorage } from "@/utils/cartLogic";
import {
  canAddCustomerInternalNote,
  canRestoreHiddenPet,
  canToggleCustomerAccountLock,
  type CustomerAuditLogEntry,
  type CustomerInternalNote,
  type CustomerLockMetadata,
  type CustomerWorkspaceMode,
  type UnifiedCustomerPet,
  type UnifiedCustomerProfile,
} from "@/utils/customerPolicy";
import {
  INITIAL_CUSTOMERS,
  type CustomerProfile,
} from "@/components/admin/customers/customersData";
import type { PetProfileEntity } from "@/data/petProfilesData";
import { normalizeVietnamPhone } from "@/data/receptionist/customerPetOps";
import {
  dispatchReceptionistSync,
  loadWalkInPets,
  saveWalkInPets,
} from "@/data/receptionist/storage";
import {
  createSyncEntityId,
  PET_SYNC_EVENT,
} from "./expertStorage";
import { syncCustomerPetToExpertRegistry } from "./customerClinicalBridge";

export const CUSTOMER_AUDIT_LOG_STORAGE_KEY = "animora_customer_audit_logs_v1";
export const CUSTOMER_INTERNAL_NOTES_STORAGE_KEY =
  "animora_customer_internal_notes_v1";
export const CUSTOMER_LOCK_META_STORAGE_KEY = "animora_customer_lock_meta_v1";
export const CUSTOMER_DIRECTORY_SYNC_EVENT = "animora_customer_directory_sync";

const CUSTOMERS_STORAGE_KEY = "animora_customers_v2";
const PET_PROFILES_STORAGE_KEY = "animora_pet_profiles_v3";

export const SEED_CUSTOMER_AUDIT_LOGS: CustomerAuditLogEntry[] = [
  {
    id: "cus-aud-seed-1",
    category: "postpaid_policy",
    actionLabel: "Hệ thống tự động khóa quyền Trả sau (2/2 vi phạm 90 ngày)",
    actorId: "system",
    actorName: "Hệ thống Chính sách",
    actorRole: "system",
    customerPhone: "0988123990",
    customerName: "Đặng Quốc Minh",
    targetRef: "DL-2026-1010",
    beforeState: "Trả sau bình thường (1/2 vi phạm)",
    afterState:
      "Khóa quyền Trả sau — cần hoàn thành 2 ca Trả trước (paid) để tự mở khóa",
    reason:
      "Chạm mốc 2 lỗi trong 90 ngày: DL-2026-1011 (Hủy muộn < 3h) & DL-2026-1010 (Không đến quá 15p)",
    createdAt: "2026-11-22T08:50:00.000Z",
  },
  {
    id: "cus-aud-seed-2",
    category: "walk_in_ops",
    actionLabel: "Tạo hồ sơ khách vãng lai tại quầy",
    actorId: "rec-01",
    actorName: "LT. Trần Ngọc Bảo Trâm",
    actorRole: "receptionist",
    customerPhone: "0984111222",
    customerName: "Chú Lê Văn Hòa",
    targetRef: "cus-walkin-4",
    beforeState: "Chưa có hồ sơ trên hệ thống",
    afterState: "Khách vãng lai (0984 111 222) • Kèm hồ sơ bé Mướp (Mèo Ta)",
    reason: "Khách lớn tuổi đến trực tiếp không dùng smartphone",
    createdAt: "2026-11-21T09:15:00.000Z",
  },
  {
    id: "cus-aud-seed-3",
    category: "internal_note",
    actionLabel: "Gắn ghi chú chăm sóc nội bộ (QL → LT)",
    actorId: "manager-01",
    actorName: "Animora Manager",
    actorRole: "manager",
    customerPhone: "0915888999",
    customerName: "Cô Nguyễn Thị Bạch Tuyết",
    targetRef: "note-seed-2",
    beforeState: "Chưa có lưu ý tiếp đón",
    afterState:
      "Ghi nhận lưu ý: Bé Lu nhạy cảm tiếng máy sấy, ưu tiên phòng yên tĩnh",
    reason: "Đồng bộ lưu ý chăm sóc sang quầy Lễ tân & NVCS",
    createdAt: "2026-11-20T10:20:00.000Z",
  },
  {
    id: "cus-aud-seed-4",
    category: "walk_in_ops",
    actionLabel: "Tạo hồ sơ khách vãng lai tại quầy",
    actorId: "rec-01",
    actorName: "LT. Trần Ngọc Bảo Trâm",
    actorRole: "receptionist",
    customerPhone: "0915888999",
    customerName: "Cô Nguyễn Thị Bạch Tuyết",
    targetRef: "cus-walkin-3",
    beforeState: "Chưa có hồ sơ trên hệ thống",
    afterState: "Khách vãng lai (0915 888 999) • Kèm hồ sơ bé Lu (Poodle)",
    reason: "Khách vãng lai đặt dịch vụ Spa tại quầy",
    createdAt: "2026-11-20T08:30:00.000Z",
  },
  {
    id: "cus-aud-seed-5",
    category: "pet_restore",
    actionLabel: "Khôi phục hồ sơ thú cưng đã ẩn",
    actorId: "manager-01",
    actorName: "Animora Manager",
    actorRole: "manager",
    customerPhone: "0337203332",
    customerName: "Phan Thị Đinh Thùy",
    targetRef: "p2",
    beforeState: "Bé Sữa (Mèo) — Đang ẩn khỏi danh sách đặt lịch",
    afterState: "Bé Sữa (Mèo) — Hoạt động trở lại (bảo toàn 100% bệnh án cũ)",
    reason: "Khách bấm nhầm ẩn hồ sơ trên điện thoại, gọi hotline nhờ QL mở lại",
    createdAt: "2026-11-15T14:10:00.000Z",
  },
  {
    id: "cus-aud-seed-6",
    category: "account_lock",
    actionLabel: "Khóa tài khoản Web khách hàng",
    actorId: "admin-01",
    actorName: "Animora Admin",
    actorRole: "admin",
    customerPhone: "0912348899",
    customerName: "Lê Thị Thảo Linh",
    targetRef: "cus-4",
    beforeState: "Tài khoản Web đang hoạt động",
    afterState: "Tài khoản Web bị khóa đăng nhập",
    reason: "Tài khoản tạo nhiều đơn đặt lịch ảo liên tiếp gây ảnh hưởng lịch bác sĩ",
    createdAt: "2026-10-05T11:30:00.000Z",
  },
];

export const SEED_CUSTOMER_INTERNAL_NOTES: CustomerInternalNote[] = [
  {
    id: "note-seed-1",
    customerPhone: "0988123990",
    customerName: "Đặng Quốc Minh",
    content:
      "Khách đang bị khóa quyền Trả sau (2/2 vi phạm 90 ngày). Khi khách gọi đặt lịch, Lễ tân giải thích rõ chính sách thanh toán Trả trước 2 ca hoàn thành để hệ thống tự mở khóa.",
    createdBy: "Animora Manager",
    createdByRole: "manager",
    createdAt: "2026-11-22T09:05:00.000Z",
  },
  {
    id: "note-seed-2",
    customerPhone: "0915888999",
    customerName: "Cô Nguyễn Thị Bạch Tuyết",
    content:
      "Bé Lu rất sợ tiếng máy sấy công suất lớn — ưu tiên NVCS sấy chế độ êm và gọi xác nhận trước 30 phút vì cô ít xem tin nhắn.",
    createdBy: "Animora Manager",
    createdByRole: "manager",
    createdAt: "2026-11-20T10:20:00.000Z",
  },
  {
    id: "note-seed-3",
    customerPhone: "0337203332",
    customerName: "Phan Thị Đinh Thùy",
    content:
      "Khách thân thiết sử dụng cả dịch vụ Spa lẫn mua hạt định kỳ hằng tháng. Đã xác nhận cân nặng bé Bơ tại phòng khám.",
    createdBy: "Animora Manager",
    createdByRole: "manager",
    createdAt: "2026-11-16T08:45:00.000Z",
  },
];

const SEED_LOCK_META: Record<string, CustomerLockMetadata> = {
  "0912348899": {
    status: "locked",
    reason:
      "Tài khoản tạo nhiều đơn đặt lịch ảo liên tiếp gây ảnh hưởng lịch bác sĩ",
    updatedBy: "Animora Admin",
    updatedAt: "2026-10-05T11:30:00.000Z",
  },
};

export function dispatchCustomerDirectorySync(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CUSTOMER_DIRECTORY_SYNC_EVENT));
}

export function readCustomerAuditLogs(): CustomerAuditLogEntry[] {
  const saved = safeGetStorage<CustomerAuditLogEntry[]>(
    CUSTOMER_AUDIT_LOG_STORAGE_KEY,
    []
  );
  if (!Array.isArray(saved) || saved.length === 0) {
    return SEED_CUSTOMER_AUDIT_LOGS;
  }
  return saved;
}

export function appendCustomerAuditLog(
  input: Omit<CustomerAuditLogEntry, "id" | "createdAt"> & {
    createdAt?: string;
  }
): CustomerAuditLogEntry {
  const entry: CustomerAuditLogEntry = {
    id: createSyncEntityId("cus-aud"),
    category: input.category,
    actionLabel: input.actionLabel,
    actorId: input.actorId,
    actorName: input.actorName,
    actorRole: input.actorRole,
    customerPhone: normalizeVietnamPhone(input.customerPhone),
    customerName: input.customerName,
    targetRef: input.targetRef,
    beforeState: input.beforeState,
    afterState: input.afterState,
    reason: input.reason?.trim() || undefined,
    createdAt: input.createdAt || new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    const current = readCustomerAuditLogs();
    safeSetStorage(CUSTOMER_AUDIT_LOG_STORAGE_KEY, [entry, ...current]);
    dispatchCustomerDirectorySync();
  }

  return entry;
}

export function readCustomerInternalNotes(): CustomerInternalNote[] {
  const saved = safeGetStorage<CustomerInternalNote[]>(
    CUSTOMER_INTERNAL_NOTES_STORAGE_KEY,
    []
  );
  if (!Array.isArray(saved) || saved.length === 0) {
    return SEED_CUSTOMER_INTERNAL_NOTES;
  }
  return saved;
}

export function readCustomerInternalNotesByPhone(
  rawPhone: string
): CustomerInternalNote[] {
  const norm = normalizeVietnamPhone(rawPhone);
  if (!norm) return [];
  return readCustomerInternalNotes()
    .filter((n) => normalizeVietnamPhone(n.customerPhone) === norm)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function readCustomerLockMetaMap(): Record<
  string,
  CustomerLockMetadata
> {
  const saved = safeGetStorage<Record<string, CustomerLockMetadata>>(
    CUSTOMER_LOCK_META_STORAGE_KEY,
    {}
  );
  if (!saved || typeof saved !== "object" || Object.keys(saved).length === 0) {
    return SEED_LOCK_META;
  }
  return { ...SEED_LOCK_META, ...saved };
}

/**
 * BR-CUS-01 / BR-CUS-09 / EC-CUS-02:
 * Admin Khóa / Mở khóa tài khoản Web khách hàng — bắt buộc lý do ≥ 5 ký tự & ghi Audit Log bất biến.
 */
export function toggleWebAccountLockWithAudit(params: {
  mode: CustomerWorkspaceMode;
  customer: UnifiedCustomerProfile;
  reason: string;
  actorId?: string | number | null;
  actorName: string;
}): { ok: boolean; error?: string; nextStatus?: "active" | "locked" } {
  const guard = canToggleCustomerAccountLock(params.mode, params.customer);
  if (!guard.allowed) {
    return { ok: false, error: guard.reason };
  }

  const trimmedReason = (params.reason || "").trim();
  if (trimmedReason.length < 5) {
    return {
      ok: false,
      error: "Vui lòng nhập lý do rõ ràng (tối thiểu 5 ký tự) để lưu Audit Log.",
    };
  }

  const nextStatus: "active" | "locked" =
    params.customer.status === "active" ? "locked" : "active";
  const nowIso = new Date().toISOString();
  const normPhone = normalizeVietnamPhone(params.customer.phone);

  if (typeof window !== "undefined") {
    // 1. Lưu lock metadata theo SĐT chuẩn hóa (áp dụng cho cả khách sống không nằm trong seed)
    const metaMap = readCustomerLockMetaMap();
    metaMap[normPhone] = {
      status: nextStatus,
      reason: trimmedReason,
      updatedBy: params.actorName,
      updatedAt: nowIso,
    };
    safeSetStorage(CUSTOMER_LOCK_META_STORAGE_KEY, metaMap);

    // 2. Đồng bộ trạng thái vào animora_customers_v2 nếu bản ghi tồn tại
    const savedCustomers = safeGetStorage<CustomerProfile[]>(
      CUSTOMERS_STORAGE_KEY,
      INITIAL_CUSTOMERS
    );
    const updatedCustomers = savedCustomers.map((c) =>
      normalizeVietnamPhone(c.phone) === normPhone || c.id === params.customer.id
        ? { ...c, status: nextStatus }
        : c
    );
    safeSetStorage(CUSTOMERS_STORAGE_KEY, updatedCustomers);
  }

  appendCustomerAuditLog({
    category: "account_lock",
    actionLabel:
      nextStatus === "locked"
        ? "Khóa tài khoản Web khách hàng"
        : "Mở khóa tài khoản Web khách hàng",
    actorId:
      params.actorId !== undefined && params.actorId !== null
        ? String(params.actorId)
        : "admin-01",
    actorName: params.actorName,
    actorRole: "admin",
    customerPhone: normPhone,
    customerName: params.customer.fullName,
    targetRef: params.customer.id,
    beforeState:
      params.customer.status === "active"
        ? "Tài khoản Web đang hoạt động"
        : "Tài khoản Web đang bị khóa",
    afterState:
      nextStatus === "locked"
        ? "Tài khoản Web bị khóa đăng nhập"
        : "Tài khoản Web được mở khóa hoạt động trở lại",
    reason: trimmedReason,
    createdAt: nowIso,
  });

  return { ok: true, nextStatus };
}

/**
 * BR-CUS-06 / EC-CUS-05:
 * Quản lý khôi phục thú cưng đã ẩn (isHidden = false) đồng bộ 2 chiều sang kho Pet KH & Lễ tân + Audit Log.
 */
export function restoreHiddenPetWithAudit(params: {
  mode: CustomerWorkspaceMode;
  customer: Pick<UnifiedCustomerProfile, "phone" | "fullName">;
  pet: UnifiedCustomerPet;
  reason: string;
  actorId?: string | number | null;
  actorName: string;
}): { ok: boolean; error?: string } {
  const guard = canRestoreHiddenPet(params.mode, params.pet);
  if (!guard.allowed) {
    return { ok: false, error: guard.reason };
  }

  const trimmedReason = (params.reason || "").trim();
  if (trimmedReason.length < 5) {
    return {
      ok: false,
      error:
        "Bắt buộc nhập lý do khôi phục thú cưng (tối thiểu 5 ký tự) để lưu Audit Log.",
    };
  }

  const nowIso = new Date().toISOString();
  const normPhone = normalizeVietnamPhone(params.customer.phone);
  const targetNameLower = params.pet.name.trim().toLowerCase();

  if (typeof window !== "undefined") {
    // 1. Cập nhật kho animora_receptionist_pets_v1
    const walkInPets = loadWalkInPets();
    let walkInChanged = false;
    const nextWalkInPets = walkInPets.map((wp) => {
      const samePet =
        wp.id === params.pet.id ||
        (normalizeVietnamPhone(wp.ownerPhone) === normPhone &&
          wp.name.trim().toLowerCase() === targetNameLower);
      if (!samePet) return wp;
      walkInChanged = true;
      return {
        ...wp,
        isHidden: false,
        hiddenAt: undefined,
        hiddenReason: undefined,
        restoredAt: nowIso,
        restoredBy: params.actorName,
        restoredReason: trimmedReason,
      };
    });
    if (walkInChanged) {
      saveWalkInPets(nextWalkInPets);
      dispatchReceptionistSync();
    }

    // 2. Cập nhật kho animora_pet_profiles_v3 & tất cả bucket scoped tài khoản (`animora_pet_profiles_u_*`, `animora_pets_u_*`)
    const petStorageKeys: string[] = [PET_PROFILES_STORAGE_KEY];
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (
          k &&
          (k.startsWith("animora_pet_profiles_u_") ||
            k.startsWith("animora_pets_u_"))
        ) {
          petStorageKeys.push(k);
        }
      }
    } catch {
      // ignore storage key scan errors
    }

    let anyProfileChanged = false;
    for (const storageKey of petStorageKeys) {
      const savedProfiles = safeGetStorage<PetProfileEntity[]>(storageKey, []);
      if (!Array.isArray(savedProfiles) || savedProfiles.length === 0) continue;
      let bucketChanged = false;
      const nextProfiles = savedProfiles.map((pp) => {
        const samePet =
          pp.id === params.pet.id ||
          (pp.name.trim().toLowerCase() === targetNameLower &&
            ((normPhone && normalizeVietnamPhone(pp.ownerPhone || "") === normPhone) ||
              (pp.owner || "").trim().toLowerCase() ===
                params.customer.fullName.trim().toLowerCase()));
        if (!samePet) return pp;
        bucketChanged = true;
        return {
          ...pp,
          isHidden: false,
          hiddenAt: undefined,
          hiddenReason: undefined,
          restoredAt: nowIso,
          restoredBy: params.actorName,
          restoredReason: trimmedReason,
        };
      });
      if (bucketChanged) {
        safeSetStorage(storageKey, nextProfiles);
        anyProfileChanged = true;
      }
    }
    if (anyProfileChanged) {
      window.dispatchEvent(new Event(PET_SYNC_EVENT));
    }

    // 3. Cập nhật kho animora_customers_v2 nếu có bản ghi pet ẩn trong seed
    const savedCustomers = safeGetStorage<CustomerProfile[]>(
      CUSTOMERS_STORAGE_KEY,
      INITIAL_CUSTOMERS
    );
    let seedChanged = false;
    const nextCustomers = savedCustomers.map((c) => {
      if (normalizeVietnamPhone(c.phone) !== normPhone) return c;
      const nextPets = (c.pets || []).map((p) => {
        if (
          p.id === params.pet.id ||
          p.name.trim().toLowerCase() === targetNameLower
        ) {
          seedChanged = true;
          return {
            ...p,
            isHidden: false,
            hiddenAt: undefined,
            hiddenReason: undefined,
            restoredAt: nowIso,
            restoredBy: params.actorName,
            restoredReason: trimmedReason,
          };
        }
        return p;
      });
      return { ...c, pets: nextPets };
    });
    if (seedChanged) {
      safeSetStorage(CUSTOMERS_STORAGE_KEY, nextCustomers);
    }

    // 4. Đồng bộ trạng thái bỏ ẩn về animora_expert_pets_v2 qua hàm SSOT (bảo toàn 4 trường y tế BS đã khóa)
    syncCustomerPetToExpertRegistry({
      id: params.pet.id,
      name: params.pet.name,
      species: params.pet.species,
      breed: params.pet.breed,
      isHidden: false,
    });
  }

  appendCustomerAuditLog({
    category: "pet_restore",
    actionLabel: "Khôi phục hồ sơ thú cưng đã ẩn",
    actorId:
      params.actorId !== undefined && params.actorId !== null
        ? String(params.actorId)
        : "manager-01",
    actorName: params.actorName,
    actorRole: "manager",
    customerPhone: normPhone,
    customerName: params.customer.fullName,
    targetRef: params.pet.id,
    beforeState: `Bé ${params.pet.name} (${params.pet.species}) — Đã ẩn${
      params.pet.hiddenReason ? ` (${params.pet.hiddenReason})` : ""
    }`,
    afterState: `Bé ${params.pet.name} (${params.pet.species}) — Đã khôi phục hoạt động & hiện lại ở luồng đặt lịch`,
    reason: trimmedReason,
    createdAt: nowIso,
  });

  return { ok: true };
}

/**
 * BR-PET-04:
 * Wrapper khôi phục thú cưng đã ẩn dùng trực tiếp từ `/manager/pets`,
 * tái sử dụng cùng 1 luồng đồng bộ 4 kho & Audit Log bất biến với `/manager/customers`.
 */
export function restoreHiddenPetFromPetDirectory(params: {
  mode: "manager" | "readonly";
  pet: {
    id: string;
    name: string;
    species: "Chó" | "Mèo" | "Chuột" | "Thỏ";
    breed: string;
    age: string;
    isHidden: boolean;
    hiddenReason?: string;
    ownerName: string;
    ownerPhone: string;
  };
  reason: string;
  actorId?: string | number | null;
  actorName: string;
}): { ok: boolean; error?: string } {
  if (params.mode !== "manager") {
    return {
      ok: false,
      error: "Chỉ Quản lý phòng khám mới có quyền khôi phục thú cưng đã ẩn.",
    };
  }
  return restoreHiddenPetWithAudit({
    mode: "manager",
    customer: {
      fullName: params.pet.ownerName,
      phone: params.pet.ownerPhone,
    },
    pet: {
      id: params.pet.id,
      name: params.pet.name,
      species: params.pet.species,
      breed: params.pet.breed,
      age: params.pet.age,
      weightSource: "customer_declared",
      isHidden: params.pet.isHidden,
      hiddenReason: params.pet.hiddenReason,
      sourceStore: "pet_profiles",
    },
    reason: params.reason,
    actorId: params.actorId,
    actorName: params.actorName,
  });
}

/**
 * BR-CUS-07:
 * Quản lý gắn ghi chú chăm sóc nội bộ append-only (đồng bộ hiển thị sang /receptionist/customers & /admin/customers).
 */
export function addCustomerInternalNoteWithAudit(params: {
  mode: CustomerWorkspaceMode;
  customer: UnifiedCustomerProfile;
  content: string;
  actorId?: string | number | null;
  actorName: string;
}): { ok: boolean; error?: string; note?: CustomerInternalNote } {
  const guard = canAddCustomerInternalNote(params.mode);
  if (!guard.allowed) {
    return { ok: false, error: guard.reason };
  }

  const trimmed = (params.content || "").trim();
  if (trimmed.length < 3) {
    return {
      ok: false,
      error: "Nội dung ghi chú chăm sóc nội bộ phải có tối thiểu 3 ký tự.",
    };
  }

  const nowIso = new Date().toISOString();
  const normPhone = normalizeVietnamPhone(params.customer.phone);
  const note: CustomerInternalNote = {
    id: createSyncEntityId("cus-note"),
    customerPhone: normPhone,
    customerName: params.customer.fullName,
    content: trimmed,
    createdBy: params.actorName,
    createdByRole: "manager",
    createdAt: nowIso,
  };

  if (typeof window !== "undefined") {
    const existing = readCustomerInternalNotes();
    safeSetStorage(CUSTOMER_INTERNAL_NOTES_STORAGE_KEY, [note, ...existing]);
  }

  appendCustomerAuditLog({
    category: "internal_note",
    actionLabel: "Gắn ghi chú chăm sóc nội bộ (QL → LT)",
    actorId:
      params.actorId !== undefined && params.actorId !== null
        ? String(params.actorId)
        : "manager-01",
    actorName: params.actorName,
    actorRole: "manager",
    customerPhone: normPhone,
    customerName: params.customer.fullName,
    targetRef: note.id,
    beforeState: `${params.customer.internalNotes.length} ghi chú trước đó`,
    afterState:
      trimmed.length > 90 ? `${trimmed.slice(0, 90)}…` : trimmed,
    reason: "Lưu ý phối hợp tiếp đón & chăm sóc giữa Quản lý và Lễ tân",
    createdAt: nowIso,
  });

  return { ok: true, note };
}
