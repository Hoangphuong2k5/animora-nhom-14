// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { doctorController } from '../../controllers/doctor.controller.js';
import {
  medicalRecordSchema,
  updateMedicalRecordSchema,
  prescriptionSchema,
  consumeSuppliesSchema,
  completeDoctorAppointmentSchema,
  healthScheduleSchema,
  warehouseProposalSchema,
  doctorLeaveSchema,
  petWeightLogSchema,
  confirmPetNoteSchema,
  doctorUpdatePetMedicalSchema,
} from '../../validators/doctor.validator.js';

const router = express.Router();

// Tất cả endpoints Doctor yêu cầu Token và Role BS (hoặc QL, AD có quyền giám sát)
router.use(verifyToken, authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET, ROLES.QL, ROLES.AD));

// ==========================================
// MODULE 1: SHIFT & APPOINTMENTS
// ==========================================
router.get('/appointments', doctorController.getAppointments);
router.get('/appointments/:id', doctorController.getAppointmentById);
router.post('/appointments/:id/start', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), doctorController.startAppointment);
router.post('/appointments/:id/complete', authorizeRoles(ROLES.BS), validate(completeDoctorAppointmentSchema), doctorController.completeAppointment);

// ==========================================
// MODULE 2: MEDICAL RECORDS (SOAP)
// ==========================================
router.get('/medical-records/appointment/:appointmentId', doctorController.getMedicalRecordByAppointment);
router.get('/medical-records/pet/:petId', doctorController.getMedicalRecordsByPet);
router.post('/medical-records', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(medicalRecordSchema), doctorController.createMedicalRecord);
router.put('/medical-records/:id', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(updateMedicalRecordSchema), doctorController.updateMedicalRecord);

// ==========================================
// MODULE 3: PRESCRIPTIONS & CLINICAL SUPPLIES
// ==========================================
router.get('/prescriptions', doctorController.getPrescriptions);
router.post('/prescriptions', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(prescriptionSchema), doctorController.createPrescription);
router.get('/prescriptions/:id', doctorController.getPrescriptionById);
router.post('/pets/:petId/weight-logs', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(petWeightLogSchema), doctorController.addPetWeightLog);
router.put('/pets/:petId/medical', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(doctorUpdatePetMedicalSchema), doctorController.updatePetMedical);
router.patch('/pet-notes/:noteId/confirm', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(confirmPetNoteSchema), doctorController.confirmPetCustomerNote);
router.post(
  '/appointments/:appointmentId/consume-supplies',
  authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET),
  validate(consumeSuppliesSchema),
  doctorController.consumeSupplies
);

// ==========================================
// MODULE 4: PET HEALTH SCHEDULES
// ==========================================
router.post('/health-schedules', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(healthScheduleSchema), doctorController.createHealthSchedule);
router.get('/health-schedules/pet/:petId', doctorController.getHealthSchedulesByPet);
router.get('/pets/:petId/audit-logs', doctorController.getPetAuditLogs);

// ==========================================
// MODULE 5: WAREHOUSE PROPOSALS & LEAVES
// ==========================================
router.get('/warehouse/medicines', doctorController.getSharedWarehouseMedicines);
router.get('/warehouse/usage-logs', doctorController.getWarehouseUsageLogs);
router.post('/proposals', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(warehouseProposalSchema), doctorController.createWarehouseProposal);
router.get('/proposals', doctorController.getWarehouseProposals);
router.delete('/proposals/:id', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), doctorController.cancelWarehouseProposal);
router.post('/leaves', authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET), validate(doctorLeaveSchema), doctorController.createLeaveRequest);
router.get('/leaves', doctorController.getLeaveRequests);

export default router;
