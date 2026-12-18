import express from 'express';
import productController from '../../controllers/product.controller.js';
import shopCommerceController from '../../controllers/shop_commerce.controller.js';

const router = express.Router();

router.get('/categories', productController.getProductCategories);
router.get('/', productController.getProducts);
router.get('/:id/reviews', shopCommerceController.getProductReviews);
router.get('/:idOrSlug', productController.getProductDetail);

export default router;
