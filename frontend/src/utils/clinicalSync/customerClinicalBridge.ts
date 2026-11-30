import {
  SEED_EXPERTS,
  SEED_HEALTH_ENTRIES,
  SEED_MEDICAL_RECORDS,
  SEED_PETS,
  SEED_PRESCRIPTIONS,
} from "@/data/expertPortalData";
import { MEDICINE_CATALOG } from "@/data/medicineCatalog";
import { SHOP_PRODUCTS } from "@/data/shopData";
import { getTodayLocalIso } from "@/utils/dateFormat";
import type { CareRecord, WeightLog as CustomerWeightLog } from "@/data/petProfilesData";
import type { CustomerPetNote, Product } from "@/types/animora.type";
import type {
  ExpertPet,
  ExpertStoreState,
  HealthEntry,
  MedicalRecord,
  PetSpeciesCode,
  Prescription,
} from "@/types/expert.type";
import {
  EXPERT_IDS,
  readAllVetStores,
  readExpertPetsRegistry,
  readExpertStore,
  upsertExpertOwnerRegistry,
  writeExpertPetsRegistry,
  writeExpertStore,
} from "./expertStorage";

/**
 * Cầu nối ánh xạ 1-1 giữa ID thú cưng mẫu Portal Khách hàng (pet-1..pet-6)
 * và Portal Chuyên viên (pet-001..pet-004), KHÔNG trộn thú cưng của các chủ nuôi khác nhau.
 */
const CUSTOMER_TO_EXPERT_PET_IDS: Record<string, string[]> = {
  "pet-1": ["pet-002"],
  "pet-2": ["pet-001"],
  "pet-3": ["pet-004"],
  "pet-6": ["pet-003"],
};

export function resolveExpertPetIdsForCustomerPet(
  customerPetId: string,
  customerPetName?: string,
  ownerId?: string
): string[] {
  const mapped = new Set<string>(
    ownerId ? [] : CUSTOMER_TO_EXPERT_PET_IDS[customerPetId] ?? []
  );
  mapped.add(customerPetId);

  if (customerPetName) {
    const clean = customerPetName.trim().toLowerCase();
    for (const sp of SEED_PETS) {
      if (
        sp.name.trim().toLowerCase() === clean &&
        (!ownerId || sp.ownerId === ownerId)
      ) {
        mapped.add(sp.id);
      }
    }
    for (const ep of readExpertPetsRegistry()) {
      const idMatches = ep.id === customerPetId && (!ownerId || ep.ownerId === ownerId);
      const nameMatches =
        ep.name.trim().toLowerCase() === clean && (!ownerId || ep.ownerId === ownerId);
      if (idMatches || nameMatches) {
        mapped.add(ep.id);
      }
    }
  }

  return Array.from(mapped);
}

function resolveCatalogPriceAndName(medicineId: string): { name: string; price: number } {
  const staticMed = MEDICINE_CATALOG.find((m) => m.id === medicineId);
  if (staticMed) {
    return { name: staticMed.name, price: staticMed.price };
  }
  let shopProducts: Product[] = SHOP_PRODUCTS;
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem("animora_shop_products_v2");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          shopProducts = parsed as Product[];
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  const prod = shopProducts.find((p) => p.id === medicineId);
  if (prod) {
    return { name: prod.name, price: prod.price };
  }
  return { name: medicineId, price: 0 };
}

/**
 * Lấy bệnh án gần nhất của một thú cưng từ TẤT CẢ các Bác sĩ (exp-vet-01, exp-vet-02, exp-vet-03)
 * để hiển thị "Lưu ý Y khoa" cho Nhân viên chăm sóc khi mở Drawer lịch hẹn.
 */
export function getLatestVetMedicalRecordForPet(petId: string): MedicalRecord | undefined {
  const recordMap = new Map<string, MedicalRecord>();
  for (const { store } of readAllVetStores()) {
    for (const r of store.medicalRecords) {
      if (r.petId === petId) {
        recordMap.set(r.id, r);
      }
    }
  }
  const list =
    recordMap.size > 0
      ? Array.from(recordMap.values())
      : SEED_MEDICAL_RECORDS.filter((r) => r.petId === petId);
  return list.sort((a, b) => b.date.localeCompare(a.date))[0];
}

export function getSyncedMedicalRecordsForCustomerPet(
  customerPetId: string,
  customerPetName?: string
): MedicalRecord[] {
  const targetIds = new Set(
    resolveExpertPetIdsForCustomerPet(customerPetId, customerPetName)
  );
  const recordMap = new Map<string, MedicalRecord>();
  for (const { store } of readAllVetStores()) {
    for (const r of store.medicalRecords) {
      if (targetIds.has(r.petId)) {
        recordMap.set(r.id, r);
      }
    }
  }
  const records =
    recordMap.size > 0
      ? Array.from(recordMap.values())
      : SEED_MEDICAL_RECORDS.filter((r) => targetIds.has(r.petId));
  return records.sort((a, b) => b.date.localeCompare(a.date));
}

export function getSyncedPrescriptionsForCustomerPet(
  customerPetId: string,
  customerPetName?: string
): Prescription[] {
  const targetIds = new Set(
    resolveExpertPetIdsForCustomerPet(customerPetId, customerPetName)
  );
  const rxMap = new Map<string, Prescription>();
  for (const { store } of readAllVetStores()) {
    for (const rx of store.prescriptions) {
      if (targetIds.has(rx.petId)) {
        rxMap.set(rx.id, rx);
      }
    }
  }
  const prescriptions =
    rxMap.size > 0
      ? Array.from(rxMap.values())
      : SEED_PRESCRIPTIONS.filter((rx) => targetIds.has(rx.petId));
  return prescriptions.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
}

function mapHealthEntryToCareRecord(
  entry: HealthEntry,
  customerPetId: string
): CareRecord {
  const type: CareRecord["type"] =
    entry.kind === "vaccine"
      ? "vaccine"
      : entry.kind === "deworm"
        ? "deworm"
        : entry.kind === "illness"
          ? "checkup"
          : "spa";

  return {
    id: `vet-sync-${entry.id}`,
    pet: customerPetId,
    type,
    name: entry.title,
    date: entry.date,
    nextDueDate: entry.nextDueDate,
    notes: entry.authorName
      ? `${entry.detail ? `${entry.detail} • ` : ""}Cập nhật bởi ${entry.authorName}`
      : entry.detail,
    status: entry.nextDueDate ? "upcoming" : "done",
  };
}

function mapMedicalRecordToCareRecord(
  record: MedicalRecord,
  customerPetId: string
): CareRecord {
  const doctorName =
    SEED_EXPERTS[record.expertId]?.fullName || "Bác sĩ thú y Animora";
  return {
    id: `vet-med-${record.id}`,
    pet: customerPetId,
    type: "checkup",
    name: `Khám bệnh: ${record.diagnosis}`,
    date: record.date,
    nextDueDate: record.revisitDate,
    notes: `Triệu chứng: ${record.symptoms} • Nhiệt độ: ${record.temperatureC}°C • Cân nặng: ${record.weightKg}kg (${doctorName})`,
    status: record.revisitDate ? "upcoming" : "done",
  };
}

export function getDoctorCareRecordsForCustomerPet(
  customerPetId: string,
  customerPetName?: string
): CareRecord[] {
  const targetIds = new Set(
    resolveExpertPetIdsForCustomerPet(customerPetId, customerPetName)
  );

  const entryMap = new Map<string, HealthEntry>();
  for (const h of SEED_HEALTH_ENTRIES) {
    if (targetIds.has(h.petId)) entryMap.set(h.id, h);
  }
  for (const expertId of EXPERT_IDS) {
    const st = readExpertStore(expertId);
    for (const h of st.healthEntries) {
      if (targetIds.has(h.petId)) entryMap.set(h.id, h);
    }
  }

  const recordMap = new Map<string, MedicalRecord>();
  for (const { store } of readAllVetStores()) {
    for (const m of store.medicalRecords) {
      if (targetIds.has(m.petId)) {
        recordMap.set(m.id, m);
      }
    }
  }
  const medicalRecords =
    recordMap.size > 0
      ? Array.from(recordMap.values())
      : SEED_MEDICAL_RECORDS.filter((m) => targetIds.has(m.petId));

  const mappedEntries = Array.from(entryMap.values()).map((h) =>
    mapHealthEntryToCareRecord(h, customerPetId)
  );
  const mappedRecords = medicalRecords.map((m) =>
    mapMedicalRecordToCareRecord(m, customerPetId)
  );

  return [...mappedRecords, ...mappedEntries];
}

export function getDoctorWeightLogsForCustomerPet(
  customerPetId: string,
  customerPetName?: string
): CustomerWeightLog[] {
  const targetIds = new Set(
    resolveExpertPetIdsForCustomerPet(customerPetId, customerPetName)
  );
  const dedup = new Map<string, CustomerWeightLog>();
  for (const { store } of readAllVetStores()) {
    store.weightLogs
      .filter((w) => targetIds.has(w.petId))
      .forEach((w, idx) => {
        const key = `${w.petId}|${w.date}|${w.weightKg}`;
        if (!dedup.has(key)) {
          dedup.set(key, {
            id: `vet-wt-${w.petId}-${w.date}-${idx}`,
            pet: customerPetId,
            date: w.date,
            kg: w.weightKg,
          });
        }
      });
  }
  return Array.from(dedup.values());
}

/**
 * Công thức SSOT tính số đơn vị thuốc theo số ngày chỉ định (dùng chung BS / KH / Lễ tân).
 */
export function computePrescriptionLineUnits(days?: number): number {
  return Math.max(1, Math.ceil((days || 1) / 7));
}

export function computePrescriptionOrderAmount(rx: Prescription): number {
  return rx.lines.reduce((sum, line) => {
    const { price } = resolveCatalogPriceAndName(line.medicineId);
    const units = computePrescriptionLineUnits(line.days);
    return sum + price * units;
  }, 0);
}

export function recordPrescriptionRefillOrder(
  prescriptionId: string,
  orderCode: string,
  amount?: number
): { ok: boolean; reason?: string } {
  let ownerExpertId: string | null = null;
  let ownerStore: ExpertStoreState | null = null;
  let targetRx: Prescription | undefined;

  for (const { expertId, store } of readAllVetStores()) {
    const found = store.prescriptions.find((p) => p.id === prescriptionId);
    if (found) {
      ownerExpertId = expertId;
      ownerStore = store;
      targetRx = found;
      break;
    }
  }

  if (!targetRx || !ownerExpertId || !ownerStore) {
    return { ok: false, reason: "Không tìm thấy đơn thuốc." };
  }
  if (targetRx.severity === "severe" && targetRx.refillsAllowed <= 0) {
    return {
      ok: false,
      reason: "Đơn thuốc bệnh nặng không được phép mua lại từ xa.",
    };
  }
  if (targetRx.refillsUsed >= targetRx.refillsAllowed) {
    return { ok: false, reason: "Đơn thuốc đã hết lượt mua lại." };
  }

  const finalAmount = amount ?? computePrescriptionOrderAmount(targetRx);
  const now = new Date();
  const timestamp = `${getTodayLocalIso(now)} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const nextStore: ExpertStoreState = {
    ...ownerStore,
    prescriptions: ownerStore.prescriptions.map((rx) => {
      if (rx.id !== prescriptionId) return rx;
      return {
        ...rx,
        refillsUsed: rx.refillsUsed + 1,
        refillLog: [
          {
            at: timestamp,
            orderCode,
            amount: finalAmount,
          },
          ...rx.refillLog,
        ],
      };
    }),
  };

  writeExpertStore(ownerExpertId, nextStore);
  return { ok: true };
}

export interface MedicationReminderItem {
  prescriptionId: string;
  prescriptionCode: string;
  diagnosis: string;
  medicineNames: string[];
  dosageSummary: string;
  endDateIso: string;
  daysLeft: number;
}

export function getActiveMedicationReminders(
  prescriptions: Prescription[],
  referenceNow: Date = new Date()
): MedicationReminderItem[] {
  const todayMidnight = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate()
  ).getTime();

  const reminders: MedicationReminderItem[] = [];
  for (const rx of prescriptions) {
    if (!rx.lines || rx.lines.length === 0 || !rx.issuedAt) continue;
    const maxDays = Math.max(...rx.lines.map((l) => l.days || 0), 0);
    if (maxDays <= 0) continue;

    const [y, m, d] = rx.issuedAt.slice(0, 10).split("-").map(Number);
    if (!y || !m || !d) continue;
    const startMs = new Date(y, m - 1, d).getTime();
    const endMs = startMs + maxDays * 24 * 60 * 60 * 1000;
    const daysLeft = Math.ceil((endMs - todayMidnight) / (1000 * 60 * 60 * 24));

    if (daysLeft >= 0) {
      const medicineNames = rx.lines.map(
        (l) => resolveCatalogPriceAndName(l.medicineId).name
      );
      const firstLine = rx.lines[0];
      const endDate = new Date(endMs);
      const endDateIso = getTodayLocalIso(endDate);
      reminders.push({
        prescriptionId: rx.id,
        prescriptionCode: rx.code,
        diagnosis: rx.diagnosis,
        medicineNames,
        dosageSummary: `${firstLine.dosage} — ${firstLine.instruction}`,
        endDateIso,
        daysLeft,
      });
    }
  }
  return reminders;
}

export interface SyncedPetMedicalState {
  medicalLocked: boolean;
  weightKg?: number;
  allergies?: string;
  specialBehavior?: string;
  neutered?: boolean;
  customerNotes: CustomerPetNote[];
}

/**
 * Đọc trạng thái khóa 4 trường y tế (`medicalLocked`) và ghi chú khách gửi Bác sĩ (`customerNotes`)
 * từ kho Expert Store tương ứng với thú cưng của Khách hàng (v1.5 Module 1.2).
 */
export function getSyncedPetMedicalStateForCustomerPet(
  customerPetId: string,
  customerPetName?: string
): SyncedPetMedicalState {
  const targetIds = new Set(
    resolveExpertPetIdsForCustomerPet(customerPetId, customerPetName)
  );
  const notesMap = new Map<string, CustomerPetNote>();
  let medicalLocked = false;
  let weightKg: number | undefined;
  let allergies: string | undefined;
  let specialBehavior: string | undefined;
  let neutered: boolean | undefined;

  for (const p of readExpertPetsRegistry()) {
    if (!targetIds.has(p.id)) continue;
    if (p.medicalLocked) medicalLocked = true;
    if (typeof p.weightKg === "number" && p.weightKg > 0 && weightKg === undefined) {
      weightKg = p.weightKg;
    }
    if (p.allergies && !allergies) allergies = p.allergies;
    if (p.behaviors && !specialBehavior) specialBehavior = p.behaviors;
    if (typeof p.isNeutered === "boolean" && neutered === undefined) {
      neutered = p.isNeutered;
    }
    for (const n of p.customerNotes ?? []) {
      notesMap.set(n.id, { ...n, text: n.content });
    }
  }

  return {
    medicalLocked,
    weightKg,
    allergies,
    specialBehavior,
    neutered,
    customerNotes: Array.from(notesMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
  };
}

/**
 * Thêm ghi chú bổ sung từ Khách hàng (append-only có timestamp) đồng bộ sang Expert Pets Registry
 * để Bác sĩ có thể xác nhận 1-click đưa vào trường Dị ứng / Hành vi chính thức.
 */
export function appendCustomerNoteToExpertPet(
  customerPetId: string,
  customerPetName: string | undefined,
  content: string,
  fallbackPet?: CustomerPetRegistrySyncInput
): CustomerPetNote {
  const now = new Date();
  const createdAt = `${getTodayLocalIso(now)} ${String(now.getHours()).padStart(
    2,
    "0"
  )}:${String(now.getMinutes()).padStart(2, "0")}`;
  const cleanContent = content.trim();
  const note: CustomerPetNote = {
    id: `cnote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    content: cleanContent,
    text: cleanContent,
    createdAt,
    confirmedByExpert: false,
  };

  if (typeof window === "undefined") return note;

  let targetIds = new Set(
    resolveExpertPetIdsForCustomerPet(customerPetId, customerPetName)
  );
  let currentPets = readExpertPetsRegistry();
  let touched = false;
  let nextPets = currentPets.map((p) => {
    if (!targetIds.has(p.id)) return p;
    touched = true;
    return {
      ...p,
      customerNotes: [note, ...(p.customerNotes ?? [])],
    };
  });

  // Nếu bé chưa có trong animora_expert_pets_v2 -> khởi tạo qua hàm SSOT rồi gắn ghi chú để không rơi mất
  if (!touched && fallbackPet && fallbackPet.name.trim()) {
    const syncedId = syncCustomerPetToExpertRegistry(fallbackPet);
    targetIds = new Set([syncedId, ...targetIds]);
    currentPets = readExpertPetsRegistry();
    nextPets = currentPets.map((p) => {
      if (!targetIds.has(p.id)) return p;
      touched = true;
      return {
        ...p,
        customerNotes: [note, ...(p.customerNotes ?? [])],
      };
    });
  }

  if (touched) {
    writeExpertPetsRegistry(nextPets);
  }

  return note;
}

function mapCustomerSpeciesToCode(raw?: string): PetSpeciesCode {
  const s = (raw || "").trim().toLowerCase();
  if (s === "cat" || s.includes("mèo")) return "cat";
  if (s === "rabbit" || s.includes("thỏ")) return "rabbit";
  if (s === "hamster" || s.includes("chuột") || s.includes("hamster")) return "hamster";
  return "dog";
}

function parseWeightKgValue(raw?: string | number): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (!raw) return 3;
  const parsed = parseFloat(String(raw).replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3;
}

export interface CustomerPetRegistrySyncInput {
  id: string;
  name: string;
  species?: string;
  breed?: string;
  gender?: string;
  birthDate?: string;
  age?: string;
  weight?: string | number;
  photo?: string;
  ownerId?: string;
  ownerName?: string;
  ownerPhone?: string;
  ownerEmail?: string;
  allergies?: string;
  specialBehavior?: string;
  neutered?: boolean;
  notes?: string;
  isHidden?: boolean;
  hiddenAt?: string;
}

/**
 * Đồng bộ 1 chiều từ Hồ sơ thú cưng Khách hàng sang Kho thú cưng Bác sĩ/NVCS (`animora_expert_pets_v2`).
 * - Bảo đảm mọi thú cưng luôn gắn đúng `ownerId` thực tế (tự upsert chủ nuôi khi có tên/SĐT, không trộn 2 chủ có bé trùng tên).
 * - Tôn trọng khóa `medicalLocked`: không ghi đè 4 trường y tế khi Bác sĩ đã khóa.
 */
export function syncCustomerPetToExpertRegistry(
  input: CustomerPetRegistrySyncInput
): string {
  const cleanName = input.name.trim();
  if (typeof window === "undefined" || !cleanName) return input.id;

  const cleanOwnerName = (input.ownerName || "").trim();
  const cleanOwnerPhone = (input.ownerPhone || "").trim();
  const cleanOwnerEmail = (input.ownerEmail || "").trim();

  let explicitOwnerId: string | undefined = input.ownerId?.trim() || undefined;
  if (explicitOwnerId) {
    if (cleanOwnerName || cleanOwnerPhone) {
      upsertExpertOwnerRegistry({
        id: explicitOwnerId,
        fullName: cleanOwnerName || "Khách hàng Animora",
        phone: cleanOwnerPhone,
        email: cleanOwnerEmail,
      });
    }
  } else if (cleanOwnerName || cleanOwnerPhone) {
    const syncedOwner = upsertExpertOwnerRegistry({
      fullName: cleanOwnerName || "Khách hàng Animora",
      phone: cleanOwnerPhone,
      email: cleanOwnerEmail,
    });
    explicitOwnerId = syncedOwner.id;
  }

  const currentPets = readExpertPetsRegistry();
  const mappedLegacyIds = new Set(CUSTOMER_TO_EXPERT_PET_IDS[input.id] ?? []);
  const cleanNameLower = cleanName.toLowerCase();

  // 1. Khớp đúng ID (và đúng chủ nếu có truyền thông tin chủ)
  const existing =
    currentPets.find(
      (p) => p.id === input.id && (!explicitOwnerId || p.ownerId === explicitOwnerId)
    ) ??
    // 2. Khớp đúng cặp (ownerId + tên thú cưng) để tuyệt đối không gộp nhầm 2 bé trùng tên khác chủ
    (explicitOwnerId
      ? currentPets.find(
          (p) =>
            p.ownerId === explicitOwnerId &&
            p.name.trim().toLowerCase() === cleanNameLower
        )
      : currentPets.find((p) => mappedLegacyIds.has(p.id)));

  const normalizedGender: "male" | "female" =
    input.gender && /cái|female/i.test(input.gender) ? "female" : "male";
  const species = mapCustomerSpeciesToCode(input.species);
  const weightKg = parseWeightKgValue(input.weight);

  if (existing) {
    const nextPets = currentPets.map((p) => {
      if (p.id !== existing.id) return p;
      return {
        ...p,
        name: cleanName,
        species,
        breed: input.breed?.trim() || p.breed,
        gender: normalizedGender,
        photo:
          input.photo && !input.photo.startsWith("blob:") ? input.photo : p.photo,
        ownerId: explicitOwnerId || p.ownerId,
        ownerNote: input.notes?.trim() || p.ownerNote,
        ...(input.isHidden !== undefined
          ? {
              isHidden: input.isHidden,
              hiddenAt: input.isHidden
                ? input.hiddenAt || p.hiddenAt || new Date().toISOString()
                : undefined,
            }
          : {}),
        ...(p.medicalLocked
          ? {}
          : {
              weightKg: input.weight !== undefined ? weightKg : p.weightKg,
              allergies: input.allergies !== undefined ? input.allergies : p.allergies,
              behaviors:
                input.specialBehavior !== undefined
                  ? input.specialBehavior
                  : p.behaviors,
              isNeutered:
                typeof input.neutered === "boolean" ? input.neutered : p.isNeutered,
            }),
      };
    });
    writeExpertPetsRegistry(nextPets);
    return existing.id;
  }

  const approxAgeYears = Math.max(0, parseFloat(String(input.age || "1")) || 1);
  const fallbackBirthDate = `${new Date().getFullYear() - Math.floor(approxAgeYears)}-01-01`;
  const createdPet: ExpertPet = {
    id: input.id,
    name: cleanName,
    species,
    breed: input.breed?.trim() || "Thú cưng Animora",
    gender: normalizedGender,
    birthDate: input.birthDate || fallbackBirthDate,
    weightKg,
    photo:
      input.photo && !input.photo.startsWith("blob:")
        ? input.photo
        : species === "cat"
        ? "/assets/images/about_fluffy_cat_1793177483392.jpg"
        : "/assets/images/hero_golden_retriever_1793177482877.jpg",
    ownerId: explicitOwnerId || "own-001",
    ownerNote: input.notes?.trim() || undefined,
    allergies: input.allergies?.trim() || undefined,
    behaviors: input.specialBehavior?.trim() || undefined,
    isNeutered: Boolean(input.neutered),
    ...(input.isHidden !== undefined
      ? {
          isHidden: input.isHidden,
          hiddenAt: input.isHidden
            ? input.hiddenAt || new Date().toISOString()
            : undefined,
        }
      : {}),
  };

  writeExpertPetsRegistry([createdPet, ...currentPets]);
  return createdPet.id;
}


