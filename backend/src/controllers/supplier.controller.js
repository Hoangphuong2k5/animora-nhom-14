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
      const data = await this.service.getPurchaseOrders(
        req.user.id,
        req.query,
        req.user.role_code || req.user.role
      );
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getPurchaseOrderDetail = async (req, res, next) => {
    try {
      const { id } = req.params;
      const data = await this.service.getPurchaseOrderDetail(
        req.user.id,
        Number(id),
        req.user.role_code || req.user.role
      );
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
      const data = await this.service.getAvailableProducts(
        req.query,
        req.user.id,
        req.user.role_code || req.user.role
      );
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  createCatalogProduct = async (req, res, next) => {
    try {
      const data = await this.service.createCatalogProduct(req.user.id, req.body);
      res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Đã thêm sản phẩm cung ứng mới vào danh mục NCC (chờ Quản lý Animora chọn đưa vào kho)',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  updateCatalogItem = async (req, res, next) => {
    try {
      const { productId } = req.params;
      const data = await this.service.updateCatalogItem(req.user.id, Number(productId), req.body);
      res.status(StatusCodes.OK).json({
        success: true,
        message: 'Cập nhật danh mục cung ứng (tồn sẵn có, giá nhập, thời gian giao) thành công',
        data,
      });
    } catch (err) {
      next(err);
    }
  };

  getStatistics = async (req, res, next) => {
    try {
      const data = await this.service.getStatistics(
        req.user.id,
        req.query,
        req.user.role_code || req.user.role
      );
      res.status(StatusCodes.OK).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };
}

export const supplierController = new SupplierController();
