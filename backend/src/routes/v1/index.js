// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import { StatusCodes } from 'http-status-codes';
import authRoute from './auth.route.js';
import userRoute from './user.route.js';
import serviceRoute from './service.route.js';
import { expertRouter } from './expert.route.js';
import inventoryRoute from './inventory.route.js';
import aiRoute from './ai.route.js';
import notificationRoute from './notification.route.js';
import petRoute from './pet.route.js';
import bookingRoute from './booking.route.js';
import paymentRoute from './payment.route.js';
import voucherRoute from './voucher.route.js';
import customerRoute from './customer.route.js';
import receptionistRoute from './receptionist.route.js';
import managerRoute from './manager.route.js';
import adminRoute from './admin.route.js';
import doctorRoute from './doctor.route.js';
import careStaffRoute from './care_staff.route.js';
import supplierRoute from './supplier.route.js';
import staffRoute from './staff.route.js';
import weightTierRoute from './weight_tier.route.js';
import settingsRoute from './settings.route.js';
import holidayRoute from './holiday.route.js';
import publicDoctorRoute from './public_doctor.route.js';
import productRoute from './product.route.js';
import productCategoryRoute from './product_category.route.js';
import cartRoute from './cart.route.js';
import orderRoute from './order.route.js';
import returnRoute from './return.route.js';
import reviewRoute from './review.route.js';
import petPhuongRoute from './pet-phuong.route.js';
import medicalRoute from './medical.route.js';
import prescriptionRoute from './prescription.route.js';
import reviewPhuongRoute from './review-phuong.route.js';
import cashPaymentRoute from './cash-payment.route.js';
import medicineSuggestionRoute from './medicine-suggestion.route.js';
import petController from '../../controllers/pet.controller.js';
import userController from '../../controllers/user.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  adminCreateUserSchema,
  adminUpdateUserSchema,
  adminUpdateStatusSchema,
} from '../../validators/user.validator.js';
import { ROLES } from '../../utils/constants.js';
import { AppDataSource } from '../../config/data-source.js';

const Router = express.Router();

/** Check APIs v1/status (Chuẩn phong cách ToanNgoDev) */
Router.get('/status', (req, res) => {
  res.status(StatusCodes.OK).json({ message: 'APIs V1 are ready to use.' });
});

// Health-check endpoint: Kiểm tra trạng thái server & DB thực tế
Router.get('/health', async (req, res) => {
  let isDbConnected = false;
  if (AppDataSource.isInitialized) {
    try {
      await AppDataSource.query('SELECT 1 AS ok');
      isDbConnected = true;
    } catch {
      isDbConnected = false;
    }
  }
  const timestamp = new Date().toISOString();
  const dbStatus = isDbConnected ? 'connected' : 'disconnected';
  return res.status(StatusCodes.OK).json({
    success: true,
    message: 'Animora API V1 Server is running',
    database: dbStatus,
    timestamp,
    data: {
      status: isDbConnected ? 'ok' : 'degraded',
      database: dbStatus,
      timestamp,
    },
  });
});

// [ACC-01, 02, 03, 06, 07] Authentication Routes
Router.use('/auth', authRoute);

// [ACC-04, 05] User Profile & Address Routes
Router.use('/users', userRoute);

// [SVC-01] Services Routes: /api/v1/services
Router.use('/services', serviceRoute);

// [M2-CATALOG] Public Weight Tiers, Species, Settings, Holidays, Doctors & Products
Router.use('/weight-tiers', weightTierRoute);
Router.get('/pet-species', petController.listSpecies);
Router.use('/settings', settingsRoute);
Router.use('/holidays', holidayRoute);
Router.use('/clinic-holidays', holidayRoute);
Router.use('/doctors', publicDoctorRoute);
Router.use('/product-categories', productCategoryRoute);
Router.use('/products', productRoute);
Router.use('/cart', cartRoute);
Router.use('/orders', orderRoute);
Router.use('/returns', returnRoute);
Router.use('/reviews', reviewRoute);

// [EXP-01..05, SVC-02, BKG-05..09] Expert Routes: /api/v1/experts
Router.use('/experts', expertRouter);

// [v1.5 OUT-OF-SCOPE] Explicitly return 410 Gone for retired v1.0 routes (diploma approval & adoptions)
Router.use('/admin/experts', (req, res) => {
  res.status(StatusCodes.GONE).json({
    success: false,
    message: 'Tính năng phê duyệt chứng chỉ trực tuyến không thuộc phạm vi Animora v1.5',
    errorCode: 'FEATURE_REMOVED_V1_5',
  });
});
Router.use('/adoptions', (req, res) => {
  res.status(StatusCodes.GONE).json({
    success: false,
    message: 'Phân hệ nhận nuôi thú cưng không thuộc phạm vi Animora v1.5',
    errorCode: 'FEATURE_REMOVED_V1_5',
  });
});

// [SUP-01..03, PUR-01..04, INV-01..04] Inventory Routes
Router.use('/admin/inventory', inventoryRoute);

// [AI-01..05] AI Assistant Routes: /api/v1/ai
Router.use('/ai', aiRoute);

// [NTF-01] Notification Routes: /api/v1/notifications
Router.use('/notifications', notificationRoute);

// [PET-01] Pet Profiles Routes: /api/v1/pets
Router.use('/pets', petRoute);

// [BKG-01..04] Booking & Payment Routes: /api/v1/bookings & /api/v1/payments
Router.use('/bookings', bookingRoute);
Router.use('/payments', paymentRoute);

// [VCH-01..04] Shop Voucher Routes: /api/v1/vouchers
Router.use('/vouchers', voucherRoute);

// [MGR-CUS] Manager & Admin Customer Management Routes: /api/v1/manager/customers & /api/v1/customers
Router.use('/manager/customers', customerRoute);
Router.use('/customers', customerRoute);

// [LT-01..06] Receptionist POS, Check-in, Weight Matrix & Cashier Routes: /api/v1/receptionist
Router.use('/receptionist', receptionistRoute);

// [MGR-01..05] Manager Staff, Salary, Leave & Emergency, PO 5-Stage & Dashboards: /api/v1/manager
Router.use('/manager', managerRoute);

// [AD-01..04] Admin User Management (7 Roles), 5-Group Audit Logs & System Settings: /api/v1/admin
Router.use('/admin', adminRoute);

// [BS-01..05] Doctor Clinical SOAP, Prescriptions, Clinical Supplies, Health Schedules & Proposals: /api/v1/doctor
Router.use('/doctor', doctorRoute);

// [NVCS-01..04] Care Staff Grooming 4-Stage Workflow, Doctor Notes & Leave Requests: /api/v1/care-staff
Router.use('/care-staff', careStaffRoute);

// [SUP-01..05] Supplier PO 5-Stage Tracking, Response, Adjustment, Shipping & Catalog: /api/v1/supplier
Router.use('/supplier', supplierRoute);
Router.use('/staff', staffRoute);

// --- Phương (22 UC, ghép lại 18/12/2026 trên snapshot nhóm 16/12) ---
Router.use('/pets', petPhuongRoute);
Router.use(medicalRoute);
Router.use(prescriptionRoute);
Router.use(reviewPhuongRoute);
Router.use(cashPaymentRoute);
Router.use(medicineSuggestionRoute);

export const APIs_V1 = Router;
export default Router;
