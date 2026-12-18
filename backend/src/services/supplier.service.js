// Author: ToanNgoDev & Animora Team (Group 14)
import dayjs from 'dayjs';
import { StatusCodes } from 'http-status-codes';
import ApiError from '../utils/ApiError.js';
import { AppDataSource } from '../config/data-source.js';
import { supplierRepository, SupplierRepository } from '../repositories/supplier.repository.js';

export class SupplierService {
  constructor(repo = supplierRepository, dataSource = AppDataSource) {
    this.repo = repo;
    this.dataSource = dataSource;
  }

  // ==========================================
  // MODULE 1: PROFILE MANAGEMENT
  // ==========================================

  /**
   * Lấy hồ sơ nhà cung cấp gắn với tài khoản đang đăng nhập
   */
  async getProfile(userId) {
    const supplier = await this.repo.findSupplierByUserId(userId);
    if (!supplier) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Tài khoản không được liên kết với nhà cung cấp nào trong hệ thống!');
    }
    if (supplier.account_status && supplier.account_status !== 'ACTIVE') {
      throw new ApiError(StatusCodes.FORBIDDEN, 'Tài khoản nhà cung cấp không hoạt động', 'SUPPLIER_ACCOUNT_INACTIVE');
    }
    return supplier;
  }

  /**
   * Chặn thao tác ghi nếu tài khoản NCC đang bị tạm ngưng hoạt động (is_active = 0)
   */
  assertSupplierActive(supplier) {
    if (supplier && (supplier.is_active === 0 || supplier.is_active === false)) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        'Tài khoản Nhà cung cấp hiện đang tạm ngưng hợp tác, không thể thực hiện thao tác ghi!'
      );
    }
  }

  /**
   * Cập nhật thông tin liên hệ nhà cung cấp
   */
  async updateProfile(userId, updateData) {
    const supplier = await this.getProfile(userId);
    this.assertSupplierActive(supplier);
    return await this.repo.updateSupplierProfile(supplier.supplier_id, updateData);
  }

  // ==========================================
  // MODULE 2: PURCHASE ORDERS MANAGEMENT
  // ==========================================

  /**
   * Lấy danh sách đơn đặt hàng PO gửi tới Nhà cung cấp
   */
  async getPurchaseOrders(userId, query = {}, roleCode = null) {
    const { status, fromDate, toDate, limit, offset, supplierId } = query;
    const normalizedRole = String(roleCode || '').toUpperCase();
    const isOversightRole = normalizedRole === 'AD' || normalizedRole === 'QL';

    let targetSupplierId = supplierId ? Number(supplierId) : null;
    if (!isOversightRole) {
      const supplier = await this.getProfile(userId);
      targetSupplierId = supplier.supplier_id;
    } else if (!targetSupplierId) {
      const ownSupplier = await this.repo.findSupplierByUserId(userId);
      targetSupplierId = ownSupplier ? ownSupplier.supplier_id : null;
    }

    let normalizedStatus = status ? String(status).trim().toUpperCase() : undefined;
    if (normalizedStatus === 'DELIVERING') {
      normalizedStatus = 'SHIPPING';
    }

    return await this.repo.findPurchaseOrders({
      supplierId: targetSupplierId,
      excludeDraft: !isOversightRole,
      status: normalizedStatus,
      fromDate,
      toDate,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  /**
   * Xem chi tiết đơn PO kèm danh sách mặt hàng và lịch sử
   */
  async getPurchaseOrderDetail(userId, poId, roleCode = null) {
    const normalizedRole = String(roleCode || '').toUpperCase();
    const isOversightRole = normalizedRole === 'AD' || normalizedRole === 'QL';
    const supplier = isOversightRole ? null : await this.getProfile(userId);
    const po = await this.repo.findPurchaseOrderById(
      Number(poId),
      supplier ? supplier.supplier_id : null,
      null,
      { excludeDraft: !isOversightRole }
    );
    if (!po) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn đặt hàng với ID: ${poId}`);
    }
    return po;
  }

  // ==========================================
  // MODULE 3: PO CONFIRMATION & ADJUSTMENT
  // ==========================================

  /**
   * Phản hồi đơn đặt hàng (Xác nhận số lượng & ngày giao dự kiến)
   */
  async respondPurchaseOrder(userId, poId, { items, expectedDeliveryDate, supplierNote }) {
    const supplier = await this.getProfile(userId);
    this.assertSupplierActive(supplier);
    const po = await this.repo.findPurchaseOrderById(
      Number(poId),
      supplier.supplier_id,
      null,
      { excludeDraft: true }
    );
    if (!po) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn đặt hàng với ID: ${poId}`);
    }

    if (po.po_status !== 'SENT') {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Chỉ có thể phản hồi đơn đặt hàng đang ở trạng thái SENT! (Trạng thái hiện tại: ${po.po_status})`
      );
    }

    // Kiểm tra tính hợp lệ của items phản hồi so với items trong PO
    const poItemsMap = new Map(po.items.map((it) => [Number(it.product_id), it]));
    let hasQuantityAdjustment = false;
    let allZeroConfirmed = true;

    for (const item of items) {
      const origItem = poItemsMap.get(Number(item.productId));
      if (!origItem) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          `Sản phẩm ID ${item.productId} không nằm trong danh sách mặt hàng của đơn PO này!`
        );
      }
      const confQty = Number(item.confirmedQuantity);
      if (confQty > 0) allZeroConfirmed = false;
      if (confQty !== Number(origItem.ordered_quantity)) {
        hasQuantityAdjustment = true;
      }
    }
    if (items.length !== poItemsMap.size || new Set(items.map((item) => Number(item.productId))).size !== items.length) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Phải phản hồi đúng một lần cho từng dòng sản phẩm trong PO');
    }

    // Nếu NCC từ chối toàn bộ (tất cả confirmedQuantity = 0) -> SUPPLIER_REJECTED
    const isRejected = allZeroConfirmed;

    // Kiểm tra điều chỉnh ngày giao (chuẩn hóa YYYY-MM-DD, tránh lệch UTC -1 ngày từ SQL DATE)
    let hasDateAdjustment = false;
    if (!isRejected && expectedDeliveryDate) {
      const normalizedIncoming = String(expectedDeliveryDate).trim().slice(0, 10);
      const origDateStr = po.expected_delivery_date
        ? typeof po.expected_delivery_date === 'string'
          ? po.expected_delivery_date.slice(0, 10)
          : dayjs(po.expected_delivery_date).format('YYYY-MM-DD')
        : null;
      if (origDateStr && normalizedIncoming && normalizedIncoming !== origDateStr) {
        hasDateAdjustment = true;
      }
    }

    const hasAdjustment = !isRejected && (hasQuantityAdjustment || hasDateAdjustment);
    const poStatus = isRejected
      ? 'SUPPLIER_REJECTED'
      : hasAdjustment
        ? 'SUPPLIER_ADJUSTED'
        : 'SUPPLIER_CONFIRMED';

    // Cập nhật phản hồi trong Transaction
    await this.dataSource.transaction(async (manager) => {
      await this.repo.updatePurchaseOrderResponse({
        poId: Number(poId),
        supplierId: supplier.supplier_id,
        supplierUserId: userId,
        items,
        expectedDeliveryDate,
        supplierNote,
        hasAdjustment,
        isRejected,
      }, manager);
    });

    return {
      success: true,
      message: isRejected
        ? 'Nhà cung cấp đã từ chối đơn đặt hàng.'
        : hasAdjustment
          ? 'Đã ghi nhận điều chỉnh số lượng hoặc ngày giao. Vui lòng chờ Quản lý chấp nhận trước khi giao.'
          : 'Đã xác nhận cung ứng 100% số lượng đơn đặt hàng thành công.',
      poId: Number(poId),
      hasAdjustment,
      poStatus,
      po_status: poStatus,
    };
  }

  // ==========================================
  // MODULE 4: DISPATCH / SHIPPING
  // ==========================================

  /**
   * Xác nhận xuất kho & giao hàng (SHIPPING)
   */
  async shipPurchaseOrder(userId, poId, { trackingNumber, shippingNote }) {
    const supplier = await this.getProfile(userId);
    this.assertSupplierActive(supplier);
    const po = await this.repo.findPurchaseOrderById(
      Number(poId),
      supplier.supplier_id,
      null,
      { excludeDraft: true }
    );
    if (!po) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn đặt hàng với ID: ${poId}`);
    }

    if (!['SUPPLIER_CONFIRMED', 'SUPPLIER_ADJUSTED', 'PARTIALLY_STOCKED'].includes(po.po_status)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Đơn hàng không ở trạng thái hợp lệ để xuất kho giao hàng! (Trạng thái hiện tại: ${po.po_status})`
      );
    }
    if (po.po_status === 'SUPPLIER_ADJUSTED' && !po.ql_accepted_adjustment_at) {
      throw new ApiError(StatusCodes.CONFLICT, 'Quản lý chưa chấp nhận số lượng hoặc ngày giao điều chỉnh', 'PO_ADJUSTMENT_PENDING');
    }

    await this.dataSource.transaction(async (manager) => {
      await this.repo.shipPurchaseOrder({
        poId: Number(poId),
        supplierId: supplier.supplier_id,
        supplierUserId: userId,
        trackingNumber,
        shippingNote,
        oldStatus: po.po_status,
      }, manager);
    });

    return {
      success: true,
      message:
        po.po_status === 'PARTIALLY_STOCKED'
          ? 'Đã xuất kho giao bù đợt tiếp theo cho đơn hàng thành công'
          : 'Đã xuất kho và kích hoạt trạng thái vận chuyển cho đơn hàng thành công',
      poId: Number(poId),
      poStatus: 'SHIPPING',
      po_status: 'SHIPPING',
    };
  }

  // ==========================================
  // MODULE 5: PRODUCTS & STATISTICS
  // ==========================================

  /**
   * Danh mục sản phẩm kho thuộc Nhà cung cấp (cô lập tenant theo default_supplier_id)
   */
  async getAvailableProducts(query = {}, userId = null, roleCode = null) {
    const { search, limit, offset, supplierId: querySupplierId } = query;
    const normalizedRole = String(roleCode || '').toUpperCase();
    const isOversightRole = normalizedRole === 'AD' || normalizedRole === 'QL';

    let supplierId = isOversightRole && querySupplierId ? Number(querySupplierId) : null;
    if (!isOversightRole && userId) {
      const supplier = await this.getProfile(userId);
      supplierId = supplier.supplier_id;
    }

    return await this.repo.findAvailableProducts({
      supplierId,
      search,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  /**
   * SUP khai báo sản phẩm cung ứng mới (chưa nhập vào kho Animora: in_clinic_catalog = 0)
   */
  async createCatalogProduct(userId, payload) {
    const supplier = await this.getProfile(userId);
    this.assertSupplierActive(supplier);
    return await this.dataSource.transaction(async (manager) => {
      return await this.repo.createSupplierCatalogProduct(
        {
          supplierId: supplier.supplier_id,
          payload,
          userId,
        },
        manager
      );
    });
  }

  /**
   * SUP cập nhật tồn sẵn có, đơn giá nhập, lead time & trạng thái cung ứng của chính mình (BR-RST-05)
   */
  async updateCatalogItem(userId, productId, payload) {
    const supplier = await this.getProfile(userId);
    this.assertSupplierActive(supplier);
    const existing = await this.repo.findSupplierProductById(supplier.supplier_id, Number(productId));
    if (!existing) {
      throw new ApiError(
        StatusCodes.NOT_FOUND,
        'Không tìm thấy sản phẩm trong danh mục cung ứng của nhà cung cấp này!'
      );
    }

    const availableStock = Math.max(0, Math.trunc(Number(payload.availableStock)));
    let supplyStatus = String(payload.supplyStatus || 'AVAILABLE').toUpperCase();
    if (availableStock === 0 && supplyStatus === 'AVAILABLE') {
      supplyStatus = 'LOW_STOCK';
    }

    return await this.dataSource.transaction(async (manager) => {
      return await this.repo.upsertSupplierCatalogItem(
        {
          supplierId: supplier.supplier_id,
          productId: Number(productId),
          availableStock,
          supplierUnitCost: Number(payload.supplierUnitCost),
          leadTimeDays: Math.trunc(Number(payload.leadTimeDays)),
          supplyStatus,
          supplierNote: payload.supplierNote || null,
          userId,
          oldValues: {
            available_stock: Number(existing.available_stock ?? 0),
            supplier_unit_cost: Number(existing.supplier_unit_cost ?? 0),
            lead_time_days: Number(existing.lead_time_days ?? 3),
            supply_status: existing.supply_status || 'AVAILABLE',
          },
        },
        manager
      );
    });
  }

  /**
   * Thống kê hiệu suất và đơn hàng của Nhà cung cấp
   */
  async getStatistics(userId, query = {}, roleCode = null) {
    const normalizedRole = String(roleCode || '').toUpperCase();
    const isOversightRole = normalizedRole === 'AD' || normalizedRole === 'QL';
    if (isOversightRole && query?.supplierId) {
      return await this.repo.getSupplierStatistics(Number(query.supplierId));
    }
    const supplier = await this.getProfile(userId);
    return await this.repo.getSupplierStatistics(supplier.supplier_id);
  }
}

export const supplierService = new SupplierService();
