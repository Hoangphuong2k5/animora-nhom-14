// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { ROLES } from '../../utils/constants.js';
import { receptionistController } from '../../controllers/receptionist.controller.js';
import {
  customerLookupSchema,
  createWalkInCustomerSchema,
  quickCreatePetSchema,
  createCounterBookingSchema,
  appointmentIdParamSchema,
  delay30mSchema,
  noShowSchema,
  revertNoShowSchema,
  adjustWeightSchema,
  cashCollectionSchema,
  counterPayosSchema,
  upgradeCustomerSchema,
  receptionistLeaveSchema,
  createManualLedgerSchema,
} from '../../validators/receptionist.validator.js';

const router = express.Router();

// Tất cả các endpoints của quầy Lễ tân bắt buộc phải có Token & thuộc role Lễ tân (LT), Quản lý (QL) hoặc Admin (AD)
router.use(verifyToken, authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST, ROLES.QL, ROLES.AD));

// 0. Tra cứu danh sách vận hành quầy (Lịch hẹn, Khách hàng, Hóa đơn, Nghỉ phép, Nhật ký)
router.get('/appointments', receptionistController.listAppointments);
router.get('/customers', receptionistController.listCustomers);
router.get('/leaves', receptionistController.listMyLeaves);
router.get('/invoices', receptionistController.listInvoices);
router.get('/manual-ledgers', receptionistController.listManualLedgers);
router.post('/manual-ledgers', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(createManualLedgerSchema), receptionistController.createManualLedger);
router.get('/audit-logs', receptionistController.listAuditLogs);

// 1. Tiếp nhận & Tra cứu khách vãng lai (Mọi thao tác ghi chỉ dành cho Lễ tân - AD/QL chỉ xem)
router.get('/customers/lookup', receptionistController.lookupCustomer);
router.post('/customers/walk-in', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(createWalkInCustomerSchema), receptionistController.createWalkInCustomer);

// 2. Tạo nhanh thú cưng tại quầy
router.post('/pets/quick-create', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(quickCreatePetSchema), receptionistController.quickCreatePet);

// 3. Đặt lịch POS tại quầy ("Làm ngay" vs "Hẹn giờ")
router.post('/bookings', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(createCounterBookingSchema), receptionistController.createCounterBooking);

// 4. Điều phối tại quầy (Check-in, Dời 30p, Không đến, Hoàn tác Không đến)
router.post('/appointments/:id/check-in', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), receptionistController.checkInOnlineBooking);
router.post('/appointments/:id/delay-30m', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), validate(delay30mSchema), receptionistController.delay30Minutes);
router.post('/appointments/:id/no-show', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), validate(noShowSchema), receptionistController.markNoShow);
router.post('/appointments/:id/revert-no-show', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), validate(revertNoShowSchema), receptionistController.revertNoShow);

// 5. Cân thực tế tại quầy & Điều chỉnh giá theo ma trận cân nặng
router.post('/appointments/:id/adjust-weight', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), validate(adjustWeightSchema), receptionistController.adjustWeight);

// 6. Thu tiền tại quầy (Tiền mặt, Chuyển khoản ngân hàng & PayOS VietQR)
router.post('/appointments/:id/cash-collection', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), validate(cashCollectionSchema), receptionistController.collectCashPayment);
router.post('/appointments/:id/payos-qr', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), validate(counterPayosSchema), receptionistController.createCounterPayosLink);

// 7. Nâng cấp khách vãng lai lên tài khoản Web
router.post('/customers/:id/upgrade-to-web', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), validate(upgradeCustomerSchema), receptionistController.upgradeCustomerToWeb);

// 8. Xin nghỉ phép Lễ tân gọn nhẹ & Tự hủy
router.post('/leave', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(receptionistLeaveSchema), receptionistController.requestLeave);
router.delete('/leave/:id', authorizeRoles(ROLES.LT, ROLES.RECEPTIONIST), validate(appointmentIdParamSchema, 'params'), receptionistController.cancelLeave);

export const receptionistRoute = router;
export default router;
