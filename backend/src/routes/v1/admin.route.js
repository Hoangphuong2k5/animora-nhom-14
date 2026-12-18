// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { adminController } from '../../controllers/admin.controller.js';
import {
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
  resetUserPasswordSchema,
  auditLogFilterSchema,
  updateSettingSchema,
  batchUpdateSettingsSchema,
} from '../../validators/admin.validator.js';

const router = express.Router();

// Tất cả endpoints Admin bắt buộc Token và Role AD/ADMIN
router.use(verifyToken, authorizeRoles(ROLES.AD, ROLES.ADMIN));

// ==========================================
// MODULE 1: USER MANAGEMENT (7 ROLES)
// ==========================================
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserById);
router.post('/users', validate(createUserSchema), adminController.createUser);
router.put('/users/:id', validate(updateUserSchema), adminController.updateUser);
router.patch('/users/:id/status', validate(updateUserStatusSchema), adminController.updateUserStatus);
router.post('/users/:id/reset-password', validate(resetUserPasswordSchema), adminController.resetUserPassword);

// ==========================================
// MODULE 2: SYSTEM AUDIT LOGS (APPEND-ONLY)
// ==========================================
router.get('/audit-logs', validate(auditLogFilterSchema, 'query'), adminController.getAuditLogs);
router.get('/audit-logs/:id', adminController.getAuditLogById);

// ==========================================
// MODULE 3: SYSTEM SETTINGS
// ==========================================
router.get('/settings', adminController.getSettings);
router.get('/settings/schedule-conflicts', adminController.getScheduleConflicts);
router.post('/settings/payos-health', adminController.checkPayosHealth);
router.put('/settings/batch', validate(batchUpdateSettingsSchema), adminController.batchUpdateSettings);
router.get('/settings/:key', adminController.getSettingByKey);
router.put('/settings/:key', validate(updateSettingSchema), adminController.updateSetting);

export default router;
