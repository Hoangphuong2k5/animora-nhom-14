import type { Pet, UserAccount, Vaccination } from '@/types/animora.type';
import type { CareRecord, PetProfileEntity, WeightLog } from '@/data/petProfilesData';
import { safeGetStorage, safeSetStorage } from '@/policies/cartLogic';

const OFFICIAL_DEMO_EMAILS = new Set([
  'user@animora.vn',
  'phanthidinhthuy6@gmail.com',
]);

/**
 * Trả về khóa định danh duy nhất & ổn định cho từng tài khoản người dùng.
 * Ưu tiên email chuẩn hóa -> SĐT -> id để đảm bảo 2 tài khoản khác nhau
 * không bao giờ dùng chung bucket dữ liệu.
 */
export function getAccountScopeId(user: UserAccount | null | undefined): string | null {
  if (!user) return null;
  const email = String(user.email || '').trim().toLowerCase();
  if (email) return email;
  const phone = String(user.phone || '').replace(/\s+/g, '').trim();
  if (phone) return phone;
  const id = String(user.id || '').trim().toLowerCase();
  return id || null;
}

/**
 * Chỉ 2 tài khoản demo có sẵn (`user@animora.vn` - Quick User chính thức,
 * và `phanthidinhthuy6@gmail.com`) được seed dữ liệu thú cưng mẫu vào
 * bucket RIÊNG của từng tài khoản khi khởi tạo lần đầu.
 * Mọi tài khoản khác (`minhanh@animora.vn`, tài khoản Google khác, tài khoản đăng ký mới)
 * luôn bắt đầu với 0 thú cưng.
 */
export function isDemoSeededOwner(user: UserAccount | null | undefined): boolean {
  if (!user) return false;
  const email = String(user.email || '').trim().toLowerCase();
  if (email) {
    return OFFICIAL_DEMO_EMAILS.has(email);
  }
  const id = String(user.id || '').trim().toLowerCase();
  return id === 'user-demo' || id === 'user-demo-owner';
}

export function getScopedPetsStorageKey(user: UserAccount | null | undefined): string {
  const scopeId = getAccountScopeId(user);
  return scopeId ? `animora_pets_u_${scopeId}` : 'animora_pets_guest';
}

export function getScopedPetProfilesStorageKey(
  user: UserAccount | null | undefined
): string {
  const scopeId = getAccountScopeId(user);
  return scopeId ? `animora_pet_profiles_u_${scopeId}` : 'animora_pet_profiles_guest';
}

export function getScopedPetWeightsStorageKey(
  user: UserAccount | null | undefined
): string {
  const scopeId = getAccountScopeId(user);
  return scopeId ? `animora_pet_weights_u_${scopeId}` : 'animora_pet_weights_guest';
}

export function getScopedCareRecordsStorageKey(
  user: UserAccount | null | undefined
): string {
  const scopeId = getAccountScopeId(user);
  return scopeId
    ? `animora_pet_care_records_u_${scopeId}`
    : 'animora_pet_care_records_guest';
}

export function getScopedEmailRemindersStorageKey(
  user: UserAccount | null | undefined
): string {
  const scopeId = getAccountScopeId(user);
  return scopeId
    ? `animora_pet_email_reminders_u_${scopeId}`
    : 'animora_pet_email_reminders_guest';
}

export function getScopedVaccinationsStorageKey(
  user: UserAccount | null | undefined
): string {
  const scopeId = getAccountScopeId(user);
  return scopeId
    ? `animora_vaccinations_u_${scopeId}`
    : 'animora_vaccinations_guest';
}

export function getScopedBookingDraftStorageKey(
  user: UserAccount | null | undefined
): string {
  const scopeId = getAccountScopeId(user);
  return scopeId
    ? `animora_booking_draft_u_${scopeId}`
    : 'animora_booking_draft_guest';
}

export function sanitizeSupportedPets<T extends { species?: string }>(list: T[]): T[] {
  return list.filter((pet) => {
    const species = String(pet.species || '').trim().toLowerCase();
    return species !== 'chim' && species !== 'bird' && species !== 'parrot';
  });
}

export function loadScopedPetsForUser(
  user: UserAccount | null | undefined,
  demoFallback: Pet[]
): Pet[] {
  if (!user) return [];
  const key = getScopedPetsStorageKey(user);
  const stored = safeGetStorage<Pet[] | null>(key, null);
  if (Array.isArray(stored)) {
    return sanitizeSupportedPets(stored);
  }
  return isDemoSeededOwner(user) ? sanitizeSupportedPets(demoFallback) : [];
}

export function saveScopedPetsForUser(
  user: UserAccount | null | undefined,
  pets: Pet[]
): void {
  if (!user) return;
  safeSetStorage(getScopedPetsStorageKey(user), sanitizeSupportedPets(pets));
}

export function loadScopedPetProfilesForUser(
  user: UserAccount | null | undefined,
  demoFallback: PetProfileEntity[]
): PetProfileEntity[] {
  if (!user) return [];
  const key = getScopedPetProfilesStorageKey(user);
  const stored = safeGetStorage<PetProfileEntity[] | null>(key, null);
  if (Array.isArray(stored)) {
    return sanitizeSupportedPets(stored);
  }
  return isDemoSeededOwner(user) ? sanitizeSupportedPets(demoFallback) : [];
}

export function saveScopedPetProfilesForUser(
  user: UserAccount | null | undefined,
  profiles: PetProfileEntity[]
): void {
  if (!user) return;
  safeSetStorage(
    getScopedPetProfilesStorageKey(user),
    sanitizeSupportedPets(profiles)
  );
}

export function loadScopedWeightLogsForUser(
  user: UserAccount | null | undefined,
  demoFallback: WeightLog[]
): WeightLog[] {
  if (!user) return [];
  const stored = safeGetStorage<WeightLog[] | null>(
    getScopedPetWeightsStorageKey(user),
    null
  );
  if (Array.isArray(stored)) return stored;
  return isDemoSeededOwner(user) ? demoFallback : [];
}

export function saveScopedWeightLogsForUser(
  user: UserAccount | null | undefined,
  logs: WeightLog[]
): void {
  if (!user) return;
  safeSetStorage(getScopedPetWeightsStorageKey(user), logs);
}

export function loadScopedCareRecordsForUser(
  user: UserAccount | null | undefined,
  demoFallback: CareRecord[]
): CareRecord[] {
  if (!user) return [];
  const stored = safeGetStorage<CareRecord[] | null>(
    getScopedCareRecordsStorageKey(user),
    null
  );
  if (Array.isArray(stored)) return stored;
  return isDemoSeededOwner(user) ? demoFallback : [];
}

export function saveScopedCareRecordsForUser(
  user: UserAccount | null | undefined,
  records: CareRecord[]
): void {
  if (!user) return;
  safeSetStorage(getScopedCareRecordsStorageKey(user), records);
}

export function loadScopedEmailRemindersForUser(
  user: UserAccount | null | undefined,
  demoFallback: Record<string, boolean>
): Record<string, boolean> {
  if (!user) return {};
  const stored = safeGetStorage<Record<string, boolean> | null>(
    getScopedEmailRemindersStorageKey(user),
    null
  );
  if (stored && typeof stored === 'object') return stored;
  return isDemoSeededOwner(user) ? demoFallback : {};
}

export function saveScopedEmailRemindersForUser(
  user: UserAccount | null | undefined,
  reminders: Record<string, boolean>
): void {
  if (!user) return;
  safeSetStorage(getScopedEmailRemindersStorageKey(user), reminders);
}

export function loadScopedVaccinationsForUser(
  user: UserAccount | null | undefined,
  demoFallback: Vaccination[]
): Vaccination[] {
  if (!user) return [];
  const stored = safeGetStorage<Vaccination[] | null>(
    getScopedVaccinationsStorageKey(user),
    null
  );
  if (Array.isArray(stored)) return stored;
  return isDemoSeededOwner(user) ? demoFallback : [];
}

export function saveScopedVaccinationsForUser(
  user: UserAccount | null | undefined,
  vaccinations: Vaccination[]
): void {
  if (!user) return;
  safeSetStorage(getScopedVaccinationsStorageKey(user), vaccinations);
}

export function appendScopedPetProfile(
  user: UserAccount | null | undefined,
  created: PetProfileEntity,
  initialWeightLog: WeightLog,
  demoProfilesFallback: PetProfileEntity[],
  demoWeightsFallback: WeightLog[]
): void {
  if (!user) return;
  const currentProfiles = loadScopedPetProfilesForUser(user, demoProfilesFallback);
  const nextProfiles = [
    ...currentProfiles.filter((p) => p.id !== created.id),
    created,
  ];
  saveScopedPetProfilesForUser(user, nextProfiles);

  const currentWeights = loadScopedWeightLogsForUser(user, demoWeightsFallback);
  saveScopedWeightLogsForUser(user, [...currentWeights, initialWeightLog]);
}
