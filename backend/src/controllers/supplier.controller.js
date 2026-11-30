// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import { supplierService, SupplierService } from '../services/supplier.service.js';

export class SupplierController {
  constructor(service = supplierService) {
    this.service = service;
  }

  // ==========================================
  // MODULE 1: PROFILE MANAGEMENT
  // ==========================================

  getProfile = async (req, res, next) => {
    try {
      const data = await this.service.getProfile(req.user.id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  updateProfile = async (req, res, next) => {
    try {
      const data = await this.service.updateProfile(req.user.id, req.body);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Cập nhật thông tin nhà cung cấp thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  // ==========================================
  // MODULE 2: PURCHASE ORDERS MANAGEMENT
  // ==========================================

  getPurchaseOrders = async (req, res, next) => {
    try {
      const data = await this.service.getPurchaseOrders(req.user.id, req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getPurchaseOrderDetail = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getPurchaseOrderDetail(req.user.id, Number(id));
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  // ==========================================
  // MODULE 3: PO CONFIRMATION & ADJUSTMENT
  // ==========================================

  respondPurchaseOrder = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.respondPurchaseOrder(req.user.id, Number(id), req.body);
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
  // MODULE 4: DISPATCH / SHIPPING
  // ==========================================

  shipPurchaseOrder = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.shipPurchaseOrder(req.user.id, Number(id), req.body);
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
  // MODULE 5: PRODUCTS & STATISTICS
  // ==========================================

  getAvailableProducts = async (req, res, next) => {
    try {
      const data = await this.service.getAvailableProducts(req.query);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getStatistics = async (req, res, next) => {
    try {
      const data = await this.service.getStatistics(req.user.id);
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };
}

export const supplierController = new SupplierController();
