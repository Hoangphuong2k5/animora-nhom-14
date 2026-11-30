// Author: ToanNgoDev & Animora Team (Group 14)

/**
 * 📌 CHỖ NÀY LÀM GÌ: Chuyển đổi dữ liệu thú cưng từ CSDL Animora v1.5 sang DTO chuẩn
 * Hỗ trợ cả camelCase và snake_case cho Frontend tương thích mượt mà
 */
const toPetDTO = (pet) => {
  if (!pet) return null;
  const id = Number(pet.pet_id ?? pet.PetID ?? pet.id);
  const name = pet.pet_name ?? pet.PetName ?? pet.name ?? '';
  const speciesCode = pet.species_code ?? pet.SpeciesCode ?? null;
  const speciesName = pet.species_name ?? pet.SpeciesName ?? pet.species ?? null;
  const breedName = pet.breed_name ?? pet.BreedName ?? pet.breed ?? null;
  const customBreedName = pet.custom_breed_name ?? pet.CustomBreedName ?? null;
  const weight =
    pet.weight_kg !== null && pet.weight_kg !== undefined
      ? Number(pet.weight_kg)
      : pet.WeightKg !== null && pet.WeightKg !== undefined
        ? Number(pet.WeightKg)
        : null;

  return Object.freeze({
    id,
    pet_id: id,
    petId: id,
    pet_code: pet.pet_code ?? pet.PetCode ?? null,
    petCode: pet.pet_code ?? pet.PetCode ?? null,
    customer_id: pet.customer_id ? Number(pet.customer_id) : pet.CustomerID ? Number(pet.CustomerID) : null,
    customerId: pet.customer_id ? Number(pet.customer_id) : pet.CustomerID ? Number(pet.CustomerID) : null,
    owner_user_id: pet.owner_user_id ? Number(pet.owner_user_id) : pet.OwnerUserID ? Number(pet.OwnerUserID) : null,
    ownerUserId: pet.owner_user_id ? Number(pet.owner_user_id) : pet.OwnerUserID ? Number(pet.OwnerUserID) : null,
    name,
    pet_name: name,
    petName: name,
    species_id: Number(pet.species_id ?? pet.SpeciesID),
    speciesId: Number(pet.species_id ?? pet.SpeciesID),
    species_code: speciesCode,
    speciesCode: speciesCode,
    species: speciesName,
    species_name: speciesName,
    speciesName: speciesName,
    breed_id: pet.breed_id !== null && pet.breed_id !== undefined ? Number(pet.breed_id) : pet.BreedID !== null && pet.BreedID !== undefined ? Number(pet.BreedID) : null,
    breedId: pet.breed_id !== null && pet.breed_id !== undefined ? Number(pet.breed_id) : pet.BreedID !== null && pet.BreedID !== undefined ? Number(pet.BreedID) : null,
    breed: breedName || customBreedName,
    breed_name: breedName,
    breedName: breedName,
    custom_breed_name: customBreedName,
    customBreedName: customBreedName,
    gender: (pet.gender ?? pet.Gender ?? 'UNKNOWN').toUpperCase(),
    birth_date: pet.birth_date ?? pet.BirthDate ?? null,
    birthDate: pet.birth_date ?? pet.BirthDate ?? null,
    estimated_age_months: pet.estimated_age_months !== null && pet.estimated_age_months !== undefined ? Number(pet.estimated_age_months) : null,
    estimatedAgeMonths: pet.estimated_age_months !== null && pet.estimated_age_months !== undefined ? Number(pet.estimated_age_months) : null,
    color: pet.coat_color ?? pet.Color ?? null,
    coat_color: pet.coat_color ?? pet.Color ?? null,
    coatColor: pet.coat_color ?? pet.Color ?? null,
    avatar: pet.avatar_url ?? pet.ImageUrl ?? pet.avatar ?? null,
    avatar_url: pet.avatar_url ?? pet.ImageUrl ?? pet.avatar ?? null,
    avatarUrl: pet.avatar_url ?? pet.ImageUrl ?? pet.avatar ?? null,

    // 4 trường y tế trọng yếu
    weight_kg: weight,
    weightKg: weight,
    weight: weight,
    weight_source: pet.weight_source ?? 'CUSTOMER_DECLARED',
    weightSource: pet.weight_source ?? 'CUSTOMER_DECLARED',
    allergies: pet.allergies ?? null,
    special_behaviors: pet.special_behaviors ?? null,
    specialBehaviors: pet.special_behaviors ?? null,
    neutered_status: pet.neutered_status ?? 'UNKNOWN',
    neuteredStatus: pet.neutered_status ?? 'UNKNOWN',
    is_neutered: pet.neutered_status === 'NEUTERED',
    isNeutered: pet.neutered_status === 'NEUTERED',
    medical_locked: Boolean(pet.medical_locked),
    medicalLocked: Boolean(pet.medical_locked),
    medical_locked_by: pet.medical_locked_by ? Number(pet.medical_locked_by) : null,
    medicalLockedBy: pet.medical_locked_by ? Number(pet.medical_locked_by) : null,
    medical_locked_at: pet.medical_locked_at ?? null,
    medicalLockedAt: pet.medical_locked_at ?? null,

    // Trạng thái hiển thị
    is_hidden: Boolean(pet.is_hidden),
    isHidden: Boolean(pet.is_hidden),
    hidden_reason: pet.hidden_reason ?? null,
    hiddenReason: pet.hidden_reason ?? null,

    created_at: pet.created_at ?? pet.CreatedAt ?? null,
    createdAt: pet.created_at ?? pet.CreatedAt ?? null,
    updated_at: pet.updated_at ?? pet.UpdatedAt ?? null,
    updatedAt: pet.updated_at ?? pet.UpdatedAt ?? null,

    // Danh sách bổ trợ
    customer_notes: Array.isArray(pet.customer_notes)
      ? pet.customer_notes.map((n) => ({
          note_id: Number(n.note_id),
          content: n.content,
          created_at: n.created_at,
          is_confirmed_by_doctor: Boolean(n.is_confirmed_by_doctor),
          merged_target_field: n.merged_target_field ?? null,
        }))
      : undefined,
    weight_logs: Array.isArray(pet.weight_logs)
      ? pet.weight_logs.map((w) => ({
          weight_log_id: Number(w.weight_log_id),
          weight_kg: Number(w.weight_kg),
          measurement_source: w.measurement_source,
          recorded_by_role: w.recorded_by_role,
          note: w.note,
          recorded_at: w.recorded_at,
        }))
      : undefined,
    health_schedules: Array.isArray(pet.health_schedules)
      ? pet.health_schedules.map((s) => ({
          health_schedule_id: Number(s.health_schedule_id),
          schedule_type: s.schedule_type,
          title: s.title,
          performed_date: s.performed_date,
          next_due_date: s.next_due_date,
          reminder_status: s.reminder_status,
          notes: s.notes,
        }))
      : undefined,
  });
};

/**
 * 📌 CHỖ NÀY LÀM GÌ: Chuyển đổi loài & giống thú cưng sang DTO
 */
const toSpeciesDTO = (species) =>
  Object.freeze({
    id: Number(species.species_id ?? species.SpeciesID),
    species_id: Number(species.species_id ?? species.SpeciesID),
    species_code: species.species_code ?? species.SpeciesCode,
    name: String(species.species_name ?? species.SpeciesName),
    species_name: String(species.species_name ?? species.SpeciesName),
    description: species.description || null,
    breeds: Array.isArray(species.breeds)
      ? species.breeds.map((b) => ({
          id: Number(b.breed_id ?? b.BreedID),
          breed_id: Number(b.breed_id ?? b.BreedID),
          species_id: Number(b.species_id ?? b.SpeciesID),
          name: String(b.breed_name ?? b.BreedName),
          breed_name: String(b.breed_name ?? b.BreedName),
        }))
      : [],
  });

export { toPetDTO, toSpeciesDTO };
export default { toPetDTO, toSpeciesDTO };
