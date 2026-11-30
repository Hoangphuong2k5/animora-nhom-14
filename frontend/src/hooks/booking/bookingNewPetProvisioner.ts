import type {
  BookingPetTypeId,
  Language,
  PetSpecies,
  UserAccount,
} from '@/types/animora.type';
import {
  formatWeightNumber,
  offsetDaysIso,
  toLocalIsoDate,
  translateSpecies,
  type PetProfileEntity,
  type WeightLog,
} from '@/data/petProfilesData';

const DEFAULT_PHOTO_BY_SPECIES: Record<PetSpecies, string> = {
  Chó: '/assets/images/hero_golden_retriever_1793177482877.jpg',
  Mèo: '/assets/images/about_fluffy_cat_1793177483392.jpg',
  Thỏ: '/assets/images/pet_rabbit_holland_lop.jpg',
  Chuột: '/assets/images/pet_hamster_golden.jpg',
};

export interface BookingNewPetDraftSlice {
  selectedSavedPetId: string | 'new';
  petName: string;
  petType: BookingPetTypeId;
  petBreed: string;
  petAge: string;
  petWeight: string;
  petAllergies: string;
  note: string;
  fullName: string;
  phoneDigits: string;
}

export function mapBookingPetTypeToSpecies(
  petType: BookingPetTypeId | string
): PetSpecies {
  const lower = String(petType || '').trim().toLowerCase();
  if (lower.includes('mèo') || lower.includes('cat')) return 'Mèo';
  if (lower.includes('chuột') && !lower.includes('thỏ')) return 'Chuột';
  if (lower.includes('thỏ') || lower.includes('rabbit') || lower.includes('rodent')) {
    return 'Thỏ';
  }
  return 'Chó';
}

export function parsePetWeightKg(weightStr?: string): number | null {
  if (!weightStr) return null;
  const match = weightStr.replace(',', '.').match(/(\d+(\.\d+)?)/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  return Number.isFinite(val) && val > 0 && val <= 500 ? val : null;
}

export function buildPetProfileFromBookingDraft(
  draft: BookingNewPetDraftSlice,
  currentUser: UserAccount | null,
  lang: Language = 'vi',
  overrideId?: string,
  now = new Date()
): { profile: PetProfileEntity; initialWeightLog: WeightLog } {
  const species = mapBookingPetTypeToSpecies(draft.petType);
  const petId = overrideId || `pet-${now.getTime()}`;
  const weightKg = parsePetWeightKg(draft.petWeight) ?? 3;
  const formattedWeight = `${formatWeightNumber(weightKg, lang)} kg`;
  const cleanName = draft.petName.trim() || (lang === 'vi' ? 'Bé cưng mới' : 'New pet');
  const cleanBreed = draft.petBreed.trim();
  const cleanAllergies = draft.petAllergies.trim();
  const cleanNote = draft.note.trim();

  const profile: PetProfileEntity = {
    id: petId,
    name: cleanName,
    species,
    breed: cleanBreed || species,
    breedEn: cleanBreed || translateSpecies(species, 'en'),
    gender: 'Đực',
    birthDate: toLocalIsoDate(now),
    age: draft.petAge.trim() || '1 tuổi',
    ageEn: draft.petAge.trim() || '1 year old',
    weight: formattedWeight,
    coatColor: '',
    coatColorEn: '',
    allergies: cleanAllergies || 'Không có',
    allergiesEn: cleanAllergies || 'None',
    note: cleanNote || undefined,
    photo: DEFAULT_PHOTO_BY_SPECIES[species],
    neutered: false,
    vaccinated: false,
    medicalLocked: false,
    customerNotes: [],
    nextCheckupDate: offsetDaysIso(30, now),
    owner: draft.fullName.trim() || currentUser?.fullName || 'Chủ nuôi Animora',
    ownerPhone: draft.phoneDigits || currentUser?.phone || undefined,
  };

  const initialWeightLog: WeightLog = {
    id: `w-${now.getTime()}`,
    pet: petId,
    date: toLocalIsoDate(now),
    kg: weightKg,
  };

  return { profile, initialWeightLog };
}
