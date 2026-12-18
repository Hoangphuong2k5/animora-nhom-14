import express from 'express';
import Joi from 'joi';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import asyncHandler from '../../utils/asyncHandler.js';
import { successResponse } from '../../utils/apiResponse.js';
import { toDbRoleCode } from '../../utils/constants.js';
import ApiError from '../../utils/ApiError.js';
import {
  cancelStaffLeave,
  readStaffLeaveQuota,
  readStaffReviews,
  readStaffWeek,
  reportStaffReview,
} from '../../repositories/staff-leave.repository.js';
import { confirmEmergencyRefund, listEmergencyRefunds } from '../../repositories/leave-coordination.repository.js';
import { managerController } from '../../controllers/manager.controller.js';
import { resolveReassignmentSchema } from '../../validators/manager.validator.js';

const router = express.Router();
const staffId = Joi.number().integer().positive();
const readSelfOrManager = authorizeRoles('BS', 'NVCS', 'LT', 'QL');

function allowedUser(req) {
  const { userId = req.user.id } = req.validated.query;
  const roleCode = toDbRoleCode(req.user.role_code || req.user.role);
  if (Number(userId) !== Number(req.user.id) && roleCode !== 'QL' && roleCode !== 'AD') {
    throw new ApiError(403, 'Chỉ có thể xem thông tin của chính mình', 'FORBIDDEN');
  }
  return userId;
}

router.get('/schedule', verifyToken, readSelfOrManager, validate(Joi.object({
  from: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  userId: staffId,
}), 'query'), asyncHandler(async (req, res) =>
  successResponse(res, await readStaffWeek(allowedUser(req), req.validated.query.from))));

router.get('/leave-quota', verifyToken, readSelfOrManager, validate(Joi.object({
  month: Joi.string().pattern(/^\d{4}-(?:0[1-9]|1[0-2])$/),
  userId: staffId,
}), 'query'), asyncHandler(async (req, res) =>
  successResponse(res, await readStaffLeaveQuota(allowedUser(req), req.validated.query.month))));

router.delete('/leaves/:id', verifyToken, authorizeRoles('BS', 'NVCS', 'LT'),
  validate(Joi.object({ id: staffId.required() }), 'params'), asyncHandler(async (req, res) =>
    successResponse(res, await cancelStaffLeave(req.user.id, req.params.id))));

router.get('/reviews', verifyToken, authorizeRoles('BS', 'NVCS', 'QL', 'AD'),
  validate(Joi.object({ userId: staffId }), 'query'), asyncHandler(async (req, res) => {
    const roleCode = toDbRoleCode(req.user.role_code || req.user.role);
    const requestedUserId = req.validated.query.userId;
    const targetUserId =
      (roleCode === 'QL' || roleCode === 'AD') && !requestedUserId
        ? null
        : allowedUser(req);
    return successResponse(res, await readStaffReviews(targetUserId));
  }));

router.post('/reviews/:reviewId/report', verifyToken, authorizeRoles('BS', 'NVCS'),
  validate({
    params: Joi.object({ reviewId: staffId.required() }),
    body: Joi.object({ reason: Joi.string().trim().min(3).max(500).required() }),
  }), asyncHandler(async (req, res) =>
    successResponse(
      res,
      await reportStaffReview(
        req.user.id,
        req.params.reviewId,
        req.body.reason,
        toDbRoleCode(req.user.role_code || req.user.role)
      ),
      'Đã gửi báo cáo đánh giá vi phạm tới Quản lý'
    )));

router.get('/emergency-reassignments', verifyToken, authorizeRoles('QL', 'LT'), managerController.getEmergencyReassignments);
router.post('/emergency-reassignments/:id/resolve', verifyToken, authorizeRoles('QL', 'LT'),
  validate({ params: Joi.object({ id: staffId.required() }), body: resolveReassignmentSchema }), managerController.resolveReassignment);
router.get('/emergency-refunds', verifyToken, authorizeRoles('QL', 'LT'), asyncHandler(async (req, res) =>
  successResponse(res, await listEmergencyRefunds())));
router.patch('/emergency-refunds/:id/complete', verifyToken, authorizeRoles('LT'), validate({
  params: Joi.object({ id: staffId.required() }),
  body: Joi.object({ reason: Joi.string().trim().min(1).max(500).required(), transactionRef: Joi.string().trim().min(1).max(150) }),
}), asyncHandler(async (req, res) =>
  successResponse(res, await confirmEmergencyRefund({ ...req.body, paymentId: req.params.id, userId: req.user.id }))));

export default router;
