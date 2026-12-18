// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import adminServiceInstance, { AdminService } from '../services/admin.service.js';

export class AdminController {
  constructor(service = adminServiceInstance) {
    this.service = service;
  }

  // ==========================================
  // MODULE 1: USER MANAGEMENT (7 ROLES)
  // ==========================================

  getUsers = async (req, res, next) => {
    try {
      const data = await this.service.getUsers(req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getUserById = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getUserById(id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  createUser = async (req, res, next) => {
    try {
      const currentUserId = req.user?.id;
      const data = await this.service.createUser(req.body, currentUserId);
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Khởi tạo tài khoản người dùng thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  updateUser = async (req, res, next) => {
    try {
      const { id } = req.params;
      const currentUserId = req.user?.id;
      const data = await this.service.updateUser(id, req.body, currentUserId);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Cập nhật thông tin tài khoản thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  updateUserStatus = async (req, res, next) => {
    try {
      const { id } = req.params;
      const currentUserId = req.user?.id;
      const data = await this.service.updateUserStatus(id, req.body, currentUserId);
      res.status(StatusCodes.OK).json({
        success: true,
        message: `Thay đổi trạng thái tài khoản sang ${req.body.accountStatus} thành công`,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  resetUserPassword = async (req, res, next) => {
    try {
      const { id } = req.params;
      const currentUserId = req.user?.id;
      const data = await this.service.resetUserPassword(id, req.body, currentUserId);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Đặt lại mật khẩu tài khoản và thu hồi phiên đăng nhập cũ thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  // ==========================================
  // MODULE 2: SYSTEM AUDIT LOGS (APPEND-ONLY)
  // ==========================================

  getAuditLogs = async (req, res, next) => {
    try {
      const data = await this.service.getAuditLogs(req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getAuditLogById = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getAuditLogById(id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  // ==========================================
  // MODULE 3: SYSTEM SETTINGS
  // ==========================================

  getSettings = async (req, res, next) => {
    try {
      const data = await this.service.getSettings();
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getSettingByKey = async (req, res, next) => {
    try {
      const { key } = req.params;
      const data = await this.service.getSettingByKey(key);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  updateSetting = async (req, res, next) => {
    try {
      const { key } = req.params;
      const currentUserId = req.user?.id;
      const data = await this.service.updateSetting(key, req.body, currentUserId);
      res.status(StatusCodes.OK).json({
        success: true,
        message: `Cập nhật tham số cấu hình [${key}] thành công`,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  batchUpdateSettings = async (req, res, next) => {
    try {
      const currentUserId = req.user?.id;
      const data = await this.service.batchUpdateSettings(req.body, currentUserId);
      res.status(StatusCodes.OK).json({
        success: true,
        message: `Đã cập nhật đồng bộ ${data.updatedCount} tham số cấu hình hệ thống`,
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getScheduleConflicts = async (req, res, next) => {
    try {
      const data = await this.service.getScheduleConflicts(req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  checkPayosHealth = async (req, res, next) => {
    try {
      const data = await this.service.checkPayosHealth();
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };
}

export const adminController = new AdminController();
export default adminController;
