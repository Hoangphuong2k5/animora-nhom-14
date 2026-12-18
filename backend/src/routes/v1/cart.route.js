import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import shopCommerceController from '../../controllers/shop_commerce.controller.js';

const router = express.Router();

router.use(verifyToken, authorizeRoles(ROLES.KH));

router.get('/', shopCommerceController.getCart);
router.post('/items', shopCommerceController.addCartItem);
router.patch('/items/:id', shopCommerceController.updateCartItem);
router.delete('/items/:id', shopCommerceController.removeCartItem);
router.delete('/', shopCommerceController.clearCart);

export default router;
