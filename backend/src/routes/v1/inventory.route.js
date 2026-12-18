import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { toDbRoleCode } from '../../utils/constants.js';
import managerController from '../../controllers/manager.controller.js';
import { supplierController } from '../../controllers/supplier.controller.js';
import { createPurchaseOrderSchema, inventoryReorderFilterSchema, manualStockAdjustmentSchema, stockPurchaseOrderSchema } from '../../validators/manager.validator.js';
import { respondPurchaseOrderSchema, shipPurchaseOrderSchema } from '../../validators/supplier.validator.js';

const router = express.Router();
const dispatch = (manager, supplier) => (req, res, next) => (
  toDbRoleCode(req.user.role_code || req.user.role) === 'SUP' ? supplier : manager
)(req, res, next);

router.get('/suppliers', verifyToken, authorizeRoles('AD', 'QL'), managerController.getSuppliers);
router.get('/stock', verifyToken, authorizeRoles('QL', 'AD'), managerController.getManagerProducts);
router.get('/stock-movements', verifyToken, authorizeRoles('QL', 'AD'), managerController.getStockMovements);
router.get('/dashboard', verifyToken, authorizeRoles('QL', 'AD'), validate(inventoryReorderFilterSchema, 'query'),
  managerController.getInventoryReorderDashboard);
router.post('/adjustments', verifyToken, authorizeRoles('QL'), validate(manualStockAdjustmentSchema), managerController.adjustWarehouseStock);

router.get('/purchase-orders', verifyToken, authorizeRoles('AD', 'QL', 'SUP'),
  dispatch(managerController.getPurchaseOrders, supplierController.getPurchaseOrders));
router.get('/purchase-orders/:id', verifyToken, authorizeRoles('AD', 'QL', 'SUP'),
  dispatch(managerController.getPurchaseOrderById, supplierController.getPurchaseOrderDetail));
router.post('/purchase-orders', verifyToken, authorizeRoles('QL'), validate(createPurchaseOrderSchema), managerController.createPurchaseOrder);
router.post('/purchase-orders/:id/send', verifyToken, authorizeRoles('QL'), managerController.sendPurchaseOrder);
router.post('/purchase-orders/:id/accept-adjustment', verifyToken, authorizeRoles('QL'), managerController.acceptSupplierAdjustment);
router.post('/purchase-orders/:id/receive', verifyToken, authorizeRoles('QL'), managerController.receivePurchaseOrder);
router.post('/purchase-orders/:id/stock', verifyToken, authorizeRoles('QL'), validate(stockPurchaseOrderSchema), managerController.stockPurchaseOrder);
router.patch('/purchase-orders/:id/respond', verifyToken, authorizeRoles('SUP'), validate(respondPurchaseOrderSchema), supplierController.respondPurchaseOrder);
router.patch('/purchase-orders/:id/shipping', verifyToken, authorizeRoles('SUP'), validate(shipPurchaseOrderSchema), supplierController.shipPurchaseOrder);

router.use(['/batches', '/goods-receipts', '/suppliers/:id/prices', '/purchase-orders/:id/status'], (req, res) => {
  res.status(410).json({ success: false, errorCode: 'FEATURE_REMOVED_V1_5',
    message: 'Sử dụng luồng kho chung và các mốc PO tại /api/v1/manager hoặc /api/v1/supplier.' });
});

export default router;
