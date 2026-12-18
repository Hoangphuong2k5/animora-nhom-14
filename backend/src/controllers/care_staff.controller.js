// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import { careStaffService, CareStaffService } from '../services/care_staff.service.js';

export class CareStaffController {
  constructor(service = careStaffService) {
    this.service = service;
  }

  // ==========================================
  // MODULE 1: CARE TASKS & WORKFLOW
  // ==========================================

  getCareTasks = async (req, res, next) => {
    try {
      const data = await this.service.getCareTasks(req.user.id, req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getCareTaskDetail = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getCareTaskDetail(Number(id), req.user.id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  updateCareStep = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { stepStage, stepLabel, petConditionNote, photoUrls, idempotencyKey } = req.body;
      const data = await this.service.updateCareStep({
        appointmentItemId: Number(id),
        stepStage,
        stepLabel,
        petConditionNote,
        photoUrls,
        careStaffUserId: req.user.id,
        idempotencyKey,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: data.message,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  completeCareTask = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { petConditionNote, idempotencyKey, appointmentItemIds } = req.body || {};
      const data = await this.service.completeCareTask({
        appointmentItemId: Number(id),
        appointmentItemIds,
        petConditionNote,
        careStaffUserId: req.user.id,
        idempotencyKey,
      });
      res.status(StatusCodes.OK).json({
        success: true,
        message: data.message,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  updateStaffNotes = async (req, res, next) => {
    try {
      const { id } = req.params;
      const { staffNotes } = req.body;
      const data = await this.service.updateStaffNotes(Number(id), req.user.id, staffNotes);
      res.status(StatusCodes.OK).json({
        success: true,
        message: data.message,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  // ==========================================
  // MODULE 2: LEAVE REQUESTS
  // ==========================================

  requestLeave = async (req, res, next) => {
    try {
      const { leaveDate, reason, leaveType, leaveReasonGroup } = req.body;
      const data = await this.service.requestCareStaffLeave({
        careStaffUserId: req.user.id,
        leaveDate,
        reason,
        leaveType,
        leaveReasonGroup,
      });
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: data.message,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getLeaves = async (req, res, next) => {
    try {
      const data = await this.service.getCareStaffLeaves(req.user.id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };
}

export const careStaffController = new CareStaffController();
