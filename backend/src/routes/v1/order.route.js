import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import shopCommerceController from '../../controllers/shop_commerce.controller.js';

const router = express.Router();

router.use(verifyToken);

router.post('/', authorizeRoles(ROLES.KH), shopCommerceController.createOrder);
router.get('/', authorizeRoles(ROLES.KH, ROLES.QL, ROLES.AD), shopCommerceController.listOrders);
router.get('/:id', authorizeRoles(ROLES.KH, ROLES.QL, ROLES.AD), shopCommerceController.getOrderDetail);
router.post('/:id/cancel', authorizeRoles(ROLES.KH, ROLES.QL), shopCommerceController.cancelOrder);
router.post('/:id/receive', authorizeRoles(ROLES.KH), shopCommerceController.confirmReceiveOrder);

export default router;
