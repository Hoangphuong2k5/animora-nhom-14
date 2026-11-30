// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import paymentController from '../../controllers/payment.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  bookingIdParamSchema,
  confirmCashPaymentSchema,
} from '../../validators/booking.validator.js';

const router = express.Router();

// Public webhook từ PayOS
router.post('/payos/webhook', paymentController.payosWebhook); // Webhook tự động nhận thông báo biến động số dư VietQR từ PayOS

// Authenticated routes
router.use(verifyToken);

router.get('/my', paymentController.listMyPayments);

// PayOS VietQR Endpoints
router.post('/payos/create-payment-link', paymentController.createPayosLink);
router.get('/payos/:orderCode', paymentController.getPayosStatus);

router.patch(
  '/:id/confirm-cash',
  authorizeRoles('admin', 'manager', 'staff', 'expert', 'doctor', 'care_staff', 'lt', 'ql'),
  validate({ params: bookingIdParamSchema, body: confirmCashPaymentSchema }),
  paymentController.confirmCashPayment
);

export default router;
