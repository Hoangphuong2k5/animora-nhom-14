// Author: ToanNgoDev & Animora Team (Group 14)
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
    return supplier;
  }

  /**
   * Cập nhật thông tin liên hệ nhà cung cấp
   */
  async updateProfile(userId, updateData) {
    const supplier = await this.getProfile(userId);
    return await this.repo.updateSupplierProfile(supplier.supplier_id, updateData);
  }

  // ==========================================
  // MODULE 2: PURCHASE ORDERS MANAGEMENT
  // ==========================================

  /**
   * Lấy danh sách đơn đặt hàng PO gửi tới Nhà cung cấp
   */
  async getPurchaseOrders(userId, query = {}) {
    const supplier = await this.getProfile(userId);
    const { status, fromDate, toDate, limit, offset } = query;

    return await this.repo.findPurchaseOrders({
      supplierId: supplier.supplier_id,
      status,
      fromDate,
      toDate,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  /**
   * Xem chi tiết đơn PO kèm danh sách mặt hàng và lịch sử
   */
  async getPurchaseOrderDetail(userId, poId) {
    const supplier = await this.getProfile(userId);
    const po = await this.repo.findPurchaseOrderById(Number(poId), supplier.supplier_id);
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
    const po = await this.repo.findPurchaseOrderById(Number(poId), supplier.supplier_id);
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

    for (const item of items) {
      const origItem = poItemsMap.get(Number(item.productId));
      if (!origItem) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          `Sản phẩm ID ${item.productId} không nằm trong danh sách mặt hàng của đơn PO này!`
        );
      }
      if (Number(item.confirmedQuantity) !== Number(origItem.ordered_quantity)) {
        hasQuantityAdjustment = true;
      }
    }

    // Kiểm tra điều chỉnh ngày giao
    let hasDateAdjustment = false;
    if (expectedDeliveryDate) {
      const origDateStr = po.expected_delivery_date
        ? new Date(po.expected_delivery_date).toISOString().slice(0, 10)
        : null;
      if (expectedDeliveryDate !== origDateStr) {
        hasDateAdjustment = true;
      }
    }

    const hasAdjustment = hasQuantityAdjustment || hasDateAdjustment;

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
      }, manager);
    });

    return {
      success: true,
      message: hasAdjustment
        ? 'Đã gửi phản hồi có điều chỉnh số lượng hoặc ngày giao. Đơn hàng đang chờ Quản lý phê duyệt điều chỉnh.'
        : 'Đã xác nhận cung ứng 100% số lượng đơn đặt hàng thành công.',
      poId: Number(poId),
      hasAdjustment,
      poStatus: hasAdjustment ? 'SUPPLIER_ADJUSTED' : 'SUPPLIER_CONFIRMED',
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
    const po = await this.repo.findPurchaseOrderById(Number(poId), supplier.supplier_id);
    if (!po) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn đặt hàng với ID: ${poId}`);
    }

    if (!['SENT', 'SUPPLIER_CONFIRMED', 'SUPPLIER_ADJUSTED', 'SUPPLIER_RESPONDED'].includes(po.po_status)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Đơn hàng không ở trạng thái hợp lệ để xuất kho giao hàng! (Trạng thái hiện tại: ${po.po_status})`
      );
    }

    // Ràng buộc quy chuẩn Animora v1.5:
    // Nếu có điều chỉnh số lượng/ngày giao (supplier_has_adjustment = 1), bắt buộc Quản lý phải duyệt trước!
    if (po.supplier_has_adjustment && !po.ql_accepted_adjustment_at) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Đơn hàng có điều chỉnh số lượng/ngày giao đang chờ Quản lý phê duyệt (ql_accepted_adjustment). Bạn chưa thể xuất kho giao hàng!'
      );
    }

    // Thực hiện chuyển trạng thái sang SHIPPING trong Transaction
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
      message: 'Đã xuất kho và kích hoạt trạng thái vận chuyển cho đơn hàng thành công',
      poId: Number(poId),
      poStatus: 'SHIPPING',
    };
  }

  // ==========================================
  // MODULE 5: PRODUCTS & STATISTICS
  // ==========================================

  /**
   * Danh mục sản phẩm kho để Nhà cung cấp tham chiếu
   */
  async getAvailableProducts(query = {}) {
    const { search, limit, offset } = query;
    return await this.repo.findAvailableProducts({
      search,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0,
    });
  }

  /**
   * Thống kê hiệu suất và đơn hàng của Nhà cung cấp
   */
  async getStatistics(userId) {
    const supplier = await this.getProfile(userId);
    return await this.repo.getSupplierStatistics(supplier.supplier_id);
  }
}

export const supplierService = new SupplierService();
