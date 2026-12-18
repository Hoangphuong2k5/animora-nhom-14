import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../utils/constants.js';
import shopCommerceController from '../../controllers/shop_commerce.controller.js';

const router = express.Router();

router.use(verifyToken);

router.post('/products', authorizeRoles(ROLES.KH), shopCommerceController.createProductReview);
router.post('/services', authorizeRoles(ROLES.KH), shopCommerceController.createServiceReview);

export default router;
