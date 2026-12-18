import { DataSource } from 'typeorm';
import { env } from './environment.js';
import {
  RoleEntity,
  UserEntity,
  CustomerEntity,
  StaffProfileEntity,
  AddressEntity,
  UserSessionEntity,
  OtpVerificationEntity,
} from '../entities/user.entity.js';
import {
  ServiceCategoryEntity,
  ServiceEntity,
  ServicePriceEntity,
  WeightTierEntity,
} from '../entities/service.entity.js';
import {
  NotificationEntity,
  AuditLogEntity,
} from '../entities/notification.entity.js';
import {
  AiConversationEntity,
  AiMessageEntity,
} from '../entities/ai.entity.js';
import {
  AppointmentEntity,
  AppointmentItemEntity,
  AppointmentCareStepLogEntity,
  AppointmentPaymentEntity,
} from '../entities/booking.entity.js';
import {
  PetSpeciesEntity,
  PetBreedEntity,
  PetEntity,
  PetCustomerNoteEntity,
  PetWeightLogEntity,
  PetHealthScheduleEntity,
} from '../entities/pet.entity.js';
import {
  VoucherEntity,
  UserVoucherEntity,
} from '../entities/voucher.entity.js';
// --- Phương (22 UC, ghép lại 18/12/2026) ---
import { SystemAuditLogEntity } from '../entities/pet-phuong.entity.js';
import { MedicalRecordEntity } from '../entities/medical.entity.js';
import { PrescriptionEntity, PrescriptionItemEntity } from '../entities/prescription.entity.js';
import { ReviewEntity } from '../entities/review.entity.js';
import { InvoiceEntity } from '../entities/payment.entity.js';
import { WarehouseProposalEntity } from '../entities/medicine-suggestion.entity.js';

const AppDataSource = new DataSource({
  type: 'mssql',
  host: env.DB_HOST,
  port: env.DB_PORT,
  username: env.DB_USERNAME,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  synchronize: false,
  logging: false,
  connectionTimeout: env.DB_CONNECTION_TIMEOUT_MS,
  pool: { max: env.DB_POOL_MAX },
  options: {
    encrypt: env.DB_ENCRYPT,
    trustServerCertificate: env.DB_TRUST_SERVER_CERT,
  },
  entities: [
    RoleEntity,
    UserEntity,
    CustomerEntity,
    StaffProfileEntity,
    AddressEntity,
    UserSessionEntity,
    OtpVerificationEntity,
    ServiceCategoryEntity,
    ServiceEntity,
    ServicePriceEntity,
    WeightTierEntity,
    NotificationEntity,
    AuditLogEntity,
    AiConversationEntity,
    AiMessageEntity,
    AppointmentEntity,
    AppointmentItemEntity,
    AppointmentCareStepLogEntity,
    AppointmentPaymentEntity,
    PetSpeciesEntity,
    PetBreedEntity,
    PetEntity,
    PetCustomerNoteEntity,
    PetWeightLogEntity,
    PetHealthScheduleEntity,
    VoucherEntity,
    UserVoucherEntity,
    // --- Phương (22 UC, ghép lại 18/12/2026) ---
    SystemAuditLogEntity,
    MedicalRecordEntity,
    PrescriptionEntity,
    PrescriptionItemEntity,
    ReviewEntity,
    InvoiceEntity,
    WarehouseProposalEntity,
  ],
});

export { AppDataSource };
export default { AppDataSource };
