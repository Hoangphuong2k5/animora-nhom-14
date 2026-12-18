// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { careStaffController } from '../../controllers/care_staff.controller.js';
import {
  careStepSchema,
  completeCareTaskSchema,
  updateStaffNotesSchema,
  careStaffLeaveSchema,
} from '../../validators/care_staff.validator.js';

const router = express.Router();

// Tất cả endpoints Care Staff yêu cầu Token và Role NVCS (hoặc QL, AD có quyền giám sát)
router.use(verifyToken, authorizeRoles(ROLES.NVCS, ROLES.CARE_STAFF, ROLES.QL, ROLES.AD));

// ==========================================
// MODULE 1: CARE TASKS & 4-STAGE WORKFLOW
// ==========================================
router.get('/tasks', careStaffController.getCareTasks);
router.get('/tasks/:id', careStaffController.getCareTaskDetail);
router.post('/tasks/:id/step', authorizeRoles(ROLES.NVCS, ROLES.CARE_STAFF), validate(careStepSchema), careStaffController.updateCareStep);
router.post('/tasks/:id/complete', authorizeRoles(ROLES.NVCS, ROLES.CARE_STAFF), validate(completeCareTaskSchema), careStaffController.completeCareTask);
router.put('/tasks/:id/notes', authorizeRoles(ROLES.NVCS, ROLES.CARE_STAFF), validate(updateStaffNotesSchema), careStaffController.updateStaffNotes);

// ==========================================
// MODULE 2: LEAVE REQUESTS
// ==========================================
router.get('/leaves', careStaffController.getLeaves);
router.post('/leaves', authorizeRoles(ROLES.NVCS, ROLES.CARE_STAFF), validate(careStaffLeaveSchema), careStaffController.requestLeave);

export default router;
