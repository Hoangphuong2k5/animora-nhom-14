import { EntitySchema } from "typeorm";

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.pet_species (Tầng 1 - CSDL Animora v1.5)
 * Hệ thống cố định chỉ hỗ trợ 4 loài: DOG, CAT, RODENT, RABBIT
 */
export const PetSpeciesEntity = new EntitySchema({
  name: "PetSpecies",
  tableName: "pet_species",
  columns: {
    species_id: { type: "int", primary: true, generated: "increment" },
    species_code: {
      type: "nvarchar",
      length: 20,
      unique: true,
      nullable: false,
    },
    species_name: {
      type: "nvarchar",
      length: 50,
      unique: true,
      nullable: false,
    },
    is_active: { type: "bit", default: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.pet_breeds (Tầng 2 - CSDL Animora v1.5)
 * Giống thú cưng tương ứng theo từng loài
 */
export const PetBreedEntity = new EntitySchema({
  name: "PetBreed",
  tableName: "pet_breeds",
  columns: {
    breed_id: { type: "int", primary: true, generated: "increment" },
    species_id: { type: "int", nullable: false },
    breed_name: { type: "nvarchar", length: 120, nullable: false },
    is_active: { type: "bit", default: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.pets (Tầng 4 - CSDL Animora v1.5)
 * Lưu trữ đầy đủ hồ sơ thú cưng, 4 trường y tế, cờ medical_locked và cơ chế xóa mềm is_hidden
 */
export const PetEntity = new EntitySchema({
  name: "Pet",
  tableName: "pets",
  columns: {
    pet_id: { type: "bigint", primary: true, generated: "increment" },
    pet_code: { type: "nvarchar", length: 30, unique: true, nullable: false },
    customer_id: { type: "bigint", nullable: false },
    species_id: { type: "int", nullable: false },
    breed_id: { type: "int", nullable: true },
    custom_breed_name: { type: "nvarchar", length: 120, nullable: true },
    pet_name: { type: "nvarchar", length: 120, nullable: false },
    gender: { type: "nvarchar", length: 15, default: "UNKNOWN" },
    birth_date: { type: "date", nullable: true },
    estimated_age_months: { type: "int", nullable: true },
    coat_color: { type: "nvarchar", length: 100, nullable: true },
    avatar_url: { type: "nvarchar", length: 1000, nullable: true },

    // 4 trường y tế trọng yếu
    weight_kg: { type: "decimal", precision: 6, scale: 2, nullable: true },
    weight_source: {
      type: "nvarchar",
      length: 30,
      default: "CUSTOMER_DECLARED",
    },
    allergies: { type: "nvarchar", length: "MAX", nullable: true },
    special_behaviors: { type: "nvarchar", length: "MAX", nullable: true },
    neutered_status: { type: "nvarchar", length: 20, default: "UNKNOWN" },
    medical_locked: { type: "bit", default: false },
    medical_locked_by: { type: "bigint", nullable: true },
    medical_locked_at: { type: "datetime2", precision: 0, nullable: true },

    // Xóa mềm: Ẩn thú cưng (chỉ KH) & Khôi phục (chỉ QL)
    is_hidden: { type: "bit", default: false },
    hidden_reason: { type: "nvarchar", length: 500, nullable: true },
    hidden_by_user_id: { type: "bigint", nullable: true },
    hidden_at: { type: "datetime2", precision: 0, nullable: true },
    restored_by_user_id: { type: "bigint", nullable: true },
    restored_at: { type: "datetime2", precision: 0, nullable: true },

    row_version: { type: "int", default: 1 },
    created_by_user_id: { type: "bigint", nullable: false },
    created_at: { type: "datetime2", precision: 0, createDate: true },
    updated_at: { type: "datetime2", precision: 0, updateDate: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.pet_customer_notes (Ghi chú bổ sung từ khách)
 */
export const PetCustomerNoteEntity = new EntitySchema({
  name: "PetCustomerNote",
  tableName: "pet_customer_notes",
  columns: {
    customer_note_id: { type: "bigint", primary: true, generated: "increment" },
    pet_id: { type: "bigint", nullable: false },
    content: { type: "nvarchar", length: 1000, nullable: false },
    created_by_user_id: { type: "bigint", nullable: false },
    created_at: { type: "datetime2", precision: 0, createDate: true },
    is_confirmed_by_doctor: { type: "bit", default: false },
    merged_target_field: { type: "nvarchar", length: 20, nullable: true },
    confirmed_by_doctor_id: { type: "bigint", nullable: true },
    confirmed_at: { type: "datetime2", precision: 0, nullable: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.pet_weight_logs (Nhật ký biến thiên cân nặng)
 */
export const PetWeightLogEntity = new EntitySchema({
  name: "PetWeightLog",
  tableName: "pet_weight_logs",
  columns: {
    weight_log_id: { type: "bigint", primary: true, generated: "increment" },
    pet_id: { type: "bigint", nullable: false },
    appointment_id: { type: "bigint", nullable: true },
    weight_kg: { type: "decimal", precision: 6, scale: 2, nullable: false },
    measurement_source: { type: "nvarchar", length: 30, nullable: false },
    recorded_by_user_id: { type: "bigint", nullable: false },
    recorded_by_role: { type: "nvarchar", length: 10, nullable: false },
    note: { type: "nvarchar", length: 500, nullable: true },
    recorded_at: { type: "datetime2", precision: 0, createDate: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.pet_health_schedules (Sổ sức khỏe, lịch tiêm / tẩy giun / tái khám)
 */
export const PetHealthScheduleEntity = new EntitySchema({
  name: "PetHealthSchedule",
  tableName: "pet_health_schedules",
  columns: {
    health_schedule_id: {
      type: "bigint",
      primary: true,
      generated: "increment",
    },
    pet_id: { type: "bigint", nullable: false },
    medical_record_id: { type: "bigint", nullable: true },
    schedule_type: { type: "nvarchar", length: 20, nullable: false },
    title: { type: "nvarchar", length: 200, nullable: false },
    performed_date: { type: "date", nullable: true },
    next_due_date: { type: "date", nullable: true },
    reminder_status: { type: "nvarchar", length: 20, default: "PENDING" },
    notes: { type: "nvarchar", length: 1000, nullable: true },
    created_by_user_id: { type: "bigint", nullable: false },
    created_at: { type: "datetime2", precision: 0, createDate: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.pet_medical_update_proposals (Đề xuất sửa y tế khi medical_locked = 1)
 */
export const PetMedicalUpdateProposalEntity = new EntitySchema({
  name: "PetMedicalUpdateProposal",
  tableName: "pet_medical_update_proposals",
  columns: {
    proposal_id: { type: "bigint", primary: true, generated: "increment" },
    pet_id: { type: "bigint", nullable: false },
    customer_id: { type: "bigint", nullable: false },
    proposed_field: { type: "nvarchar", length: 30, nullable: false },
    proposed_value: { type: "nvarchar", length: 1000, nullable: false },
    customer_note: { type: "nvarchar", length: 500, nullable: true },
    is_confirmed_by_doctor: { type: "bit", default: false },
    merged_target_field: { type: "nvarchar", length: 30, nullable: true },
    confirmed_by_doctor_id: { type: "bigint", nullable: true },
    confirmed_at: { type: "datetime2", precision: 0, nullable: true },
    rejection_reason: { type: "nvarchar", length: 500, nullable: true },
    rejected_by_doctor_id: { type: "bigint", nullable: true },
    rejected_at: { type: "datetime2", precision: 0, nullable: true },
    created_at: { type: "datetime2", precision: 0, createDate: true },
  },
});

// Alias tương thích ngược
export const PetImageEntity = PetEntity;
export const MedicalRecordEntity = PetHealthScheduleEntity;
export const VaccinationRecordEntity = PetHealthScheduleEntity;
export const DewormingRecordEntity = PetHealthScheduleEntity;
export const PetReminderEntity = PetHealthScheduleEntity;

export default {
  PetSpeciesEntity,
  PetBreedEntity,
  PetEntity,
  PetCustomerNoteEntity,
  PetWeightLogEntity,
  PetHealthScheduleEntity,
  PetMedicalUpdateProposalEntity,
  PetImageEntity,
  MedicalRecordEntity,
  VaccinationRecordEntity,
  DewormingRecordEntity,
  PetReminderEntity,
};
