// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { managerController } from '../../controllers/manager.controller.js';
import {
  updateSalarySchema,
  reviewLeaveSchema,
  createEmergencyLeaveSchema,
  resolveReassignmentSchema,
  reviewProposalSchema,
  createPurchaseOrderSchema,
  stockPurchaseOrderSchema,
  dashboardFilterSchema,
} from '../../validators/manager.validator.js';

const router = express.Router();

// Tất cả các endpoints quản lý bắt buộc phải có Token & thuộc role Quản lý (QL) hoặc Admin (AD)
router.use(verifyToken, authorizeRoles(ROLES.QL, ROLES.AD));

// ==========================================
// MODULE 1: SUBORDINATE STAFF & SALARY
// ==========================================
router.get('/staff', managerController.getSubordinateStaff);
router.put('/staff/:userId/salary', validate(updateSalarySchema), managerController.updateStaffSalary);
router.get('/staff/:userId/salary-history', managerController.getSalaryAuditLogs);

// ==========================================
// MODULE 2: LEAVE & EMERGENCY REASSIGNMENT
// ==========================================
router.get('/leaves', managerController.getLeaveRequests);
router.put('/leaves/:id/review', validate(reviewLeaveSchema), managerController.reviewPlannedLeave);
router.post('/leaves/emergency', validate(createEmergencyLeaveSchema), managerController.createEmergencyLeave);
router.post('/leaves/reassignments/:id/resolve', validate(resolveReassignmentSchema), managerController.resolveReassignment);

// ==========================================
// MODULE 3: RESTORE HIDDEN PETS
// ==========================================
router.get('/pets/hidden', managerController.getHiddenPets);
router.post('/pets/:id/restore', managerController.restorePet);

// ==========================================
// MODULE 4: WAREHOUSE PROPOSALS & PURCHASE ORDERS
// ==========================================
router.get('/proposals', managerController.getProposals);
router.put('/proposals/:id/review', validate(reviewProposalSchema), managerController.reviewProposal);

router.post('/purchase-orders', validate(createPurchaseOrderSchema), managerController.createPurchaseOrder);
router.post('/purchase-orders/:id/send', managerController.sendPurchaseOrder);
router.post('/purchase-orders/:id/accept-adjustment', managerController.acceptSupplierAdjustment);
router.post('/purchase-orders/:id/receive', managerController.receivePurchaseOrder);
router.post('/purchase-orders/:id/stock', validate(stockPurchaseOrderSchema), managerController.stockPurchaseOrder);

// ==========================================
// MODULE 5: 3 CORE DASHBOARDS
// ==========================================
router.get('/dashboards/service-revenue', validate(dashboardFilterSchema, 'query'), managerController.getServiceRevenueDashboard);
router.get('/dashboards/doctor-performance', validate(dashboardFilterSchema, 'query'), managerController.getDoctorPerformanceDashboard);
router.get('/dashboards/inventory-reorder', managerController.getInventoryReorderDashboard);

export default router;
