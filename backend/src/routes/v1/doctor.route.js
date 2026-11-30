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
  healthScheduleSchema,
  warehouseProposalSchema,
  doctorLeaveSchema,
} from '../../validators/doctor.validator.js';

const router = express.Router();

// Tất cả endpoints Doctor yêu cầu Token và Role BS (hoặc QL, AD có quyền giám sát)
router.use(verifyToken, authorizeRoles(ROLES.BS, ROLES.DOCTOR, ROLES.VET, ROLES.QL, ROLES.AD));

// ==========================================
// MODULE 1: SHIFT & APPOINTMENTS
// ==========================================
router.get('/appointments', doctorController.getAppointments);
router.get('/appointments/:id', doctorController.getAppointmentById);
router.post('/appointments/:id/start', doctorController.startAppointment);

// ==========================================
// MODULE 2: MEDICAL RECORDS (SOAP)
// ==========================================
router.get('/medical-records/appointment/:appointmentId', doctorController.getMedicalRecordByAppointment);
router.get('/medical-records/pet/:petId', doctorController.getMedicalRecordsByPet);
router.post('/medical-records', validate(medicalRecordSchema), doctorController.createMedicalRecord);
router.put('/medical-records/:id', validate(updateMedicalRecordSchema), doctorController.updateMedicalRecord);

// ==========================================
// MODULE 3: PRESCRIPTIONS & CLINICAL SUPPLIES
// ==========================================
router.post('/prescriptions', validate(prescriptionSchema), doctorController.createPrescription);
router.get('/prescriptions/:id', doctorController.getPrescriptionById);
router.post(
  '/appointments/:appointmentId/consume-supplies',
  validate(consumeSuppliesSchema),
  doctorController.consumeSupplies
);

// ==========================================
// MODULE 4: PET HEALTH SCHEDULES
// ==========================================
router.post('/health-schedules', validate(healthScheduleSchema), doctorController.createHealthSchedule);
router.get('/health-schedules/pet/:petId', doctorController.getHealthSchedulesByPet);

// ==========================================
// MODULE 5: WAREHOUSE PROPOSALS & LEAVES
// ==========================================
router.post('/proposals', validate(warehouseProposalSchema), doctorController.createWarehouseProposal);
router.get('/proposals', doctorController.getWarehouseProposals);
router.post('/leaves', validate(doctorLeaveSchema), doctorController.createLeaveRequest);
router.get('/leaves', doctorController.getLeaveRequests);

export default router;
