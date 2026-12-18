import express from 'express';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { toDbRoleCode } from '../../utils/constants.js';
import { toUtc7DateKey } from '../../utils/reorderEngine.js';
import asyncHandler from '../../utils/asyncHandler.js';
import { successResponse } from '../../utils/apiResponse.js';
import { readStaffWeek } from '../../repositories/staff-leave.repository.js';
import publicDoctorController from '../../controllers/public_doctor.controller.js';
import { doctorController } from '../../controllers/doctor.controller.js';
import { careStaffController } from '../../controllers/care_staff.controller.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { completeDoctorAppointmentSchema } from '../../validators/doctor.validator.js';

const expertRouter = express.Router();
const goneV15 = (req, res) => res.status(410).json({
  success: false, errorCode: 'FEATURE_REMOVED_V1_5',
  message: 'Animora v1.5 xử lý nhân sự tại Admin, lịch làm việc tại Quản lý và thực hiện ca sau khi Lễ tân check-in.',
});

expertRouter.get('/', publicDoctorController.getPublicDoctors);
expertRouter.get('/me/schedules', verifyToken, authorizeRoles('BS', 'NVCS'), asyncHandler(async (req, res) =>
  successResponse(res, await readStaffWeek(req.user.id, req.query.from || toUtc7DateKey(new Date())))));
expertRouter.get('/me/bookings', verifyToken, authorizeRoles('BS', 'NVCS'), (req, res, next) => (
  toDbRoleCode(req.user.role_code || req.user.role) === 'BS' ? doctorController.getAppointments : careStaffController.getCareTasks
)(req, res, next));
expertRouter.put('/me/bookings/:id/complete', verifyToken, authorizeRoles('BS'), validate(completeDoctorAppointmentSchema),
  doctorController.completeAppointment);

expertRouter.post(['/onboard', '/certificates', '/certificates/presigned-url', '/me/schedules', '/:id/services'], goneV15);
expertRouter.get('/:id/services', goneV15);
expertRouter.patch(['/me/slots/:slotId/status', '/me/bookings/:id/status'], goneV15);
expertRouter.put(['/me/bookings/:id/confirm', '/me/bookings/:id/reject'], goneV15);
expertRouter.get('/:id', publicDoctorController.getPublicDoctorById);

export { expertRouter };
export default expertRouter;
