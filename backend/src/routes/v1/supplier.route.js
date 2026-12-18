// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { supplierController } from '../../controllers/supplier.controller.js';
import {
  updateSupplierProfileSchema,
  respondPurchaseOrderSchema,
  shipPurchaseOrderSchema,
  createSupplierCatalogProductSchema,
  updateSupplierCatalogItemSchema,
} from '../../validators/supplier.validator.js';

const router = express.Router();

// Tất cả endpoints Supplier yêu cầu Token và Role SUP (hoặc QL, AD có quyền giám sát)
router.use(verifyToken, authorizeRoles(ROLES.SUP, ROLES.SUPPLIER, ROLES.QL, ROLES.AD));

// ==========================================
// MODULE 1: PROFILE MANAGEMENT
// ==========================================
router.get('/profile', supplierController.getProfile);
router.put(
  '/profile',
  authorizeRoles(ROLES.SUP, ROLES.SUPPLIER),
  validate(updateSupplierProfileSchema),
  supplierController.updateProfile
);

// ==========================================
// MODULE 2: PURCHASE ORDERS MANAGEMENT
// ==========================================
router.get('/purchase-orders', supplierController.getPurchaseOrders);
router.get('/purchase-orders/:id', supplierController.getPurchaseOrderDetail);

// ==========================================
// MODULE 3: PO CONFIRMATION & ADJUSTMENT
// ==========================================
router.post(
  '/purchase-orders/:id/respond',
  authorizeRoles(ROLES.SUP, ROLES.SUPPLIER),
  validate(respondPurchaseOrderSchema),
  supplierController.respondPurchaseOrder
);

// ==========================================
// MODULE 4: DISPATCH / SHIPPING
// ==========================================
router.post(
  '/purchase-orders/:id/ship',
  authorizeRoles(ROLES.SUP, ROLES.SUPPLIER),
  validate(shipPurchaseOrderSchema),
  supplierController.shipPurchaseOrder
);

// ==========================================
// MODULE 5: PRODUCTS & STATISTICS
// ==========================================
router.get('/products', supplierController.getAvailableProducts);
router.post(
  '/products',
  authorizeRoles(ROLES.SUP, ROLES.SUPPLIER),
  validate(createSupplierCatalogProductSchema),
  supplierController.createCatalogProduct
);
router.put(
  '/products/:productId',
  authorizeRoles(ROLES.SUP, ROLES.SUPPLIER),
  validate(updateSupplierCatalogItemSchema),
  supplierController.updateCatalogItem
);
router.get('/statistics', supplierController.getStatistics);

export default router;
