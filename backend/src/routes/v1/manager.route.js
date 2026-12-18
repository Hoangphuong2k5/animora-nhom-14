// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import Joi from 'joi';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { managerController } from '../../controllers/manager.controller.js';
import shopCommerceController from '../../controllers/shop_commerce.controller.js';
import {
  updateSalarySchema,
  reviewLeaveSchema,
  createEmergencyLeaveSchema,
  resolveReassignmentSchema,
  createExtraShiftSchema,
  reviewProposalSchema,
  createPurchaseOrderSchema,
  cancelPurchaseOrderSchema,
  restorePetSchema,
  addCustomerNoteSchema,
  managerAuditLogQuerySchema,
  stockPurchaseOrderSchema,
  manualStockAdjustmentSchema,
  dashboardFilterSchema,
  inventoryReorderFilterSchema,
  adoptSupplierProductSchema,
  updateManagerProductSchema,
  createBatchPurchaseOrdersSchema,
} from '../../validators/manager.validator.js';

const router = express.Router();

// Tất cả các endpoints quản lý bắt buộc phải có Token & thuộc role Quản lý (QL) hoặc Admin (AD)
// Admin (AD) chỉ có quyền xem (GET - mode="readonly"), mọi thao tác ghi bắt buộc ROLES.QL
router.use(verifyToken, authorizeRoles(ROLES.QL, ROLES.AD));

// ==========================================
// MODULE 1: SUBORDINATE STAFF & SALARY
// ==========================================
router.get('/staff', managerController.getSubordinateStaff);
router.get('/staff/salary-history', managerController.getAllSalaryAuditLogs);
router.put('/staff/:userId/salary', authorizeRoles(ROLES.QL), validate(updateSalarySchema), managerController.updateStaffSalary);
router.get('/staff/:userId/salary-history', managerController.getSalaryAuditLogs);

// ==========================================
// MODULE 2: SCHEDULE EXTRA SHIFTS, LEAVE & EMERGENCY REASSIGNMENT
// ==========================================
router.get('/schedules/extra-shifts', managerController.getExtraShifts);
router.post('/schedules/extra-shifts', authorizeRoles(ROLES.QL), validate(createExtraShiftSchema), managerController.createExtraShift);
router.delete('/schedules/extra-shifts/:id', authorizeRoles(ROLES.QL), managerController.deleteExtraShift);

router.get('/leaves', managerController.getLeaveRequests);
router.get('/leaves/reassignments', managerController.getEmergencyReassignments);
router.put('/leaves/:id/review', authorizeRoles(ROLES.QL), validate(reviewLeaveSchema), managerController.reviewPlannedLeave);
router.post('/leaves/emergency', authorizeRoles(ROLES.QL), validate(createEmergencyLeaveSchema), managerController.createEmergencyLeave);
router.post('/leaves/reassignments/:id/resolve', authorizeRoles(ROLES.QL), validate(resolveReassignmentSchema), managerController.resolveReassignment);

// ==========================================
// MODULE 3: PETS DIRECTORY & RESTORE HIDDEN PETS + BOOKINGS + SUPPLIERS + INVOICES + CUSTOMER NOTES + AUDIT LOGS
// ==========================================
router.get('/bookings', managerController.getAllBookings);
router.get('/pets', managerController.getAllPets);
router.get('/pets/hidden', managerController.getHiddenPets);
router.post('/pets/:id/restore', authorizeRoles(ROLES.QL), validate(restorePetSchema), managerController.restorePet);
router.get('/customers/:id/notes', managerController.getCustomerNotes);
router.post('/customers/:id/notes', authorizeRoles(ROLES.QL), validate(addCustomerNoteSchema), managerController.addCustomerNote);
router.get('/audit-logs', validate(managerAuditLogQuerySchema, 'query'), managerController.getAuditLogs);
router.get('/suppliers', managerController.getSuppliers);
router.get('/invoices', managerController.getInvoices);
router.get('/manual-ledgers', managerController.getManualLedgers);

// ==========================================
// MODULE 4: PRODUCTS, WAREHOUSE PROPOSALS, ADJUSTMENTS & PURCHASE ORDERS
// ==========================================
router.get('/products', managerController.getManagerProducts);
router.get('/supplier-offerings', managerController.getSupplierOfferings);
router.post('/products/adopt', authorizeRoles(ROLES.QL), validate(adoptSupplierProductSchema), managerController.adoptSupplierProduct);
router.put('/products/:id', authorizeRoles(ROLES.QL), validate(updateManagerProductSchema), managerController.updateManagerProduct);

router.get('/proposals', managerController.getProposals);
router.put('/proposals/:id/review', authorizeRoles(ROLES.QL), validate(reviewProposalSchema), managerController.reviewProposal);

router.get('/warehouse/movements', managerController.getStockMovements);
router.get('/warehouse/usage-by-doctor', validate(Joi.object({
  doctorId: Joi.number().integer().positive(),
  productId: Joi.number().integer().positive(),
  limit: Joi.number().integer().min(1).max(100),
  offset: Joi.number().integer().min(0),
}), 'query'), managerController.getWarehouseUsageByDoctor);
router.post('/warehouse/adjustments', authorizeRoles(ROLES.QL), validate(manualStockAdjustmentSchema), managerController.adjustWarehouseStock);

router.get('/purchase-orders', managerController.getPurchaseOrders);
router.get('/purchase-orders/:id', managerController.getPurchaseOrderById);
router.post('/purchase-orders', authorizeRoles(ROLES.QL), validate(createPurchaseOrderSchema), managerController.createPurchaseOrder);
router.post('/purchase-orders/batch-from-suggestions', authorizeRoles(ROLES.QL), validate(createBatchPurchaseOrdersSchema), managerController.createBatchPurchaseOrders);
router.delete('/purchase-orders/:id', authorizeRoles(ROLES.QL), managerController.deleteDraftPurchaseOrder);
router.post('/purchase-orders/:id/cancel', authorizeRoles(ROLES.QL), validate(cancelPurchaseOrderSchema), managerController.cancelPurchaseOrder);
router.post('/purchase-orders/:id/send', authorizeRoles(ROLES.QL), managerController.sendPurchaseOrder);
router.post('/purchase-orders/:id/accept-adjustment', authorizeRoles(ROLES.QL), managerController.acceptSupplierAdjustment);
router.post('/purchase-orders/:id/receive', authorizeRoles(ROLES.QL), managerController.receivePurchaseOrder);
router.post('/purchase-orders/:id/stock', authorizeRoles(ROLES.QL), validate(stockPurchaseOrderSchema), managerController.stockPurchaseOrder);

// ==========================================
// MODULE 5: 3 CORE DASHBOARDS
// ==========================================
router.get('/dashboards/service-revenue', validate(dashboardFilterSchema, 'query'), managerController.getServiceRevenueDashboard);
router.get('/dashboards/doctor-performance', validate(dashboardFilterSchema, 'query'), managerController.getDoctorPerformanceDashboard);
router.get('/dashboards/inventory-reorder', validate(inventoryReorderFilterSchema, 'query'), managerController.getInventoryReorderDashboard);

// ==========================================
// MODULE 6: SHOP ORDERS, RETURNS & REVIEW MODERATION (QL operational / AD read-only)
// ==========================================
router.get('/orders', shopCommerceController.listOrders);
router.post('/orders/:id/pack', authorizeRoles(ROLES.QL), shopCommerceController.packOrderByManager);
router.patch('/orders/:id/status', authorizeRoles(ROLES.QL), shopCommerceController.updateOrderStatusByManager);
router.get('/returns', shopCommerceController.listReturns);
router.put('/returns/:id/review', authorizeRoles(ROLES.QL), shopCommerceController.reviewReturnByManager);
router.patch('/reviews/:id/moderate', authorizeRoles(ROLES.QL), shopCommerceController.moderateReviewByManager);

export default router;
