// Author: ToanNgoDev & Animora Team (Group 14)
import { jest } from '@jest/globals';
import { SupplierService } from '../../src/services/supplier.service.js';

describe('Supplier Service Unit Tests (Animora v1.5 Specification)', () => {
  let mockRepo;
  let mockDataSource;
  let service;

  beforeEach(() => {
    mockRepo = {
      findSupplierByUserId: jest.fn(),
      findSupplierById: jest.fn(),
      updateSupplierProfile: jest.fn(),
      findPurchaseOrders: jest.fn(),
      findPurchaseOrderById: jest.fn(),
      updatePurchaseOrderResponse: jest.fn(),
      shipPurchaseOrder: jest.fn(),
      findAvailableProducts: jest.fn(),
      getSupplierStatistics: jest.fn(),
    };

    mockDataSource = {
      transaction: jest.fn(async (cb) => await cb({ query: jest.fn() })),
    };

    service = new SupplierService(mockRepo, mockDataSource);
  });

  // ==========================================
  // MODULE 1: PROFILE MANAGEMENT
  // ==========================================
  describe('Module 1: Profile Management', () => {
    test('TC-1: getProfile() trả về thông tin nhà cung cấp của tài khoản', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({
        supplier_id: 1,
        supplier_code: 'SUP-001',
        supplier_name: 'Dược Thú Y Vemedim',
        email: 'vemedim@animora.vn',
      });

      const res = await service.getProfile(50);
      expect(res.supplier_code).toBe('SUP-001');
      expect(mockRepo.findSupplierByUserId).toHaveBeenCalledWith(50);
    });

    test('TC-2: getProfile() ném 404 nếu tài khoản chưa được gán nhà cung cấp', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue(null);

      await expect(service.getProfile(999)).rejects.toMatchObject({
        statusCode: 404,
        message: expect.stringContaining('không được liên kết với nhà cung cấp nào'),
      });
    });

    test('TC-3: updateProfile() cập nhật thành công thông tin liên hệ', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.updateSupplierProfile.mockResolvedValue({
        supplier_id: 1,
        contact_person: 'Nguyễn Văn Phục',
        phone_number: '0905123456',
      });

      const res = await service.updateProfile(50, {
        contactPerson: 'Nguyễn Văn Phục',
        phoneNumber: '0905123456',
      });
      expect(res.contact_person).toBe('Nguyễn Văn Phục');
      expect(mockRepo.updateSupplierProfile).toHaveBeenCalledWith(1, {
        contactPerson: 'Nguyễn Văn Phục',
        phoneNumber: '0905123456',
      });
    });
  });

  // ==========================================
  // MODULE 2: PURCHASE ORDERS MANAGEMENT
  // ==========================================
  describe('Module 2: Purchase Orders Management', () => {
    test('TC-4: getPurchaseOrders() trả về danh sách PO của nhà cung cấp', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrders.mockResolvedValue([
        { po_id: 10, po_code: 'PO-202611-001', po_status: 'SENT' },
        { po_id: 11, po_code: 'PO-202611-002', po_status: 'SHIPPED' },
      ]);

      const res = await service.getPurchaseOrders(50, { status: 'SENT' });
      expect(res).toHaveLength(2);
      expect(mockRepo.findPurchaseOrders).toHaveBeenCalledWith({
        supplierId: 1,
        status: 'SENT',
        fromDate: undefined,
        toDate: undefined,
        limit: 50,
        offset: 0,
      });
    });

    test('TC-5: getPurchaseOrderDetail() trả về chi tiết PO kèm items và history', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        po_code: 'PO-202611-001',
        supplier_id: 1,
        items: [{ product_id: 5, ordered_quantity: 100 }],
        history: [{ new_status: 'SENT' }],
      });

      const res = await service.getPurchaseOrderDetail(50, 10);
      expect(res.po_code).toBe('PO-202611-001');
      expect(res.items).toHaveLength(1);
    });

    test('TC-6: getPurchaseOrderDetail() ném 404 nếu không tìm thấy đơn PO', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue(null);

      await expect(service.getPurchaseOrderDetail(50, 999)).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  // ==========================================
  // MODULE 3: PO CONFIRMATION & ADJUSTMENT
  // ==========================================
  describe('Module 3: PO Confirmation & Adjustment', () => {
    test('TC-7: respondPurchaseOrder() ném 400 nếu PO không ở trạng thái SENT', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'DRAFT', // Chưa gửi
      });

      await expect(
        service.respondPurchaseOrder(50, 10, {
          items: [{ productId: 5, confirmedQuantity: 100 }],
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Chỉ có thể phản hồi đơn đặt hàng đang ở trạng thái SENT'),
      });
    });

    test('TC-8: respondPurchaseOrder() ném 400 nếu sản phẩm phản hồi không có trong PO', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'SENT',
        items: [{ product_id: 5, ordered_quantity: 50 }],
      });

      await expect(
        service.respondPurchaseOrder(50, 10, {
          items: [{ productId: 99, confirmedQuantity: 50 }],
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('không nằm trong danh sách mặt hàng của đơn PO này'),
      });
    });

    test('TC-9: respondPurchaseOrder() phản hồi đủ 100% (hasAdjustment = false)', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'SENT',
        expected_delivery_date: '2026-11-30',
        items: [
          { product_id: 5, ordered_quantity: 50 },
          { product_id: 6, ordered_quantity: 20 },
        ],
      });

      const res = await service.respondPurchaseOrder(50, 10, {
        items: [
          { productId: 5, confirmedQuantity: 50 },
          { productId: 6, confirmedQuantity: 20 },
        ],
        expectedDeliveryDate: '2026-11-30',
        supplierNote: 'Hàng có sẵn đầy đủ',
      });

      expect(res.success).toBe(true);
      expect(res.hasAdjustment).toBe(false);
      expect(res.poStatus).toBe('SUPPLIER_CONFIRMED');
      expect(res.message).toContain('Đã xác nhận cung ứng 100%');
      expect(mockRepo.updatePurchaseOrderResponse).toHaveBeenCalledWith(
        expect.objectContaining({
          hasAdjustment: false,
        }),
        expect.anything()
      );
    });

    test('TC-10: respondPurchaseOrder() phản hồi điều chỉnh số lượng (hasAdjustment = true)', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'SENT',
        expected_delivery_date: '2026-11-30',
        items: [{ product_id: 5, ordered_quantity: 100 }],
      });

      const res = await service.respondPurchaseOrder(50, 10, {
        items: [{ productId: 5, confirmedQuantity: 80 }], // Giảm từ 100 xuống 80
        expectedDeliveryDate: '2026-11-30',
        supplierNote: 'Kho chỉ còn 80 hộp',
      });

      expect(res.success).toBe(true);
      expect(res.hasAdjustment).toBe(true);
      expect(res.poStatus).toBe('SUPPLIER_ADJUSTED');
      expect(res.message).toContain('chờ Quản lý phê duyệt điều chỉnh');
      expect(mockRepo.updatePurchaseOrderResponse).toHaveBeenCalledWith(
        expect.objectContaining({
          hasAdjustment: true,
        }),
        expect.anything()
      );
    });

    test('TC-11: respondPurchaseOrder() phản hồi điều chỉnh ngày giao (hasAdjustment = true)', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'SENT',
        expected_delivery_date: '2026-11-28',
        items: [{ product_id: 5, ordered_quantity: 100 }],
      });

      const res = await service.respondPurchaseOrder(50, 10, {
        items: [{ productId: 5, confirmedQuantity: 100 }],
        expectedDeliveryDate: '2026-12-02', // Đổi ngày
        supplierNote: 'Lùi ngày giao do vận chuyển',
      });

      expect(res.success).toBe(true);
      expect(res.hasAdjustment).toBe(true);
      expect(res.poStatus).toBe('SUPPLIER_ADJUSTED');
    });
  });

  // ==========================================
  // MODULE 4: DISPATCH / SHIPPING
  // ==========================================
  describe('Module 4: Dispatch / Shipping', () => {
    test('TC-12: shipPurchaseOrder() ném 400 nếu trạng thái không hợp lệ (ví dụ: DRAFT hoặc STOCKED)', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'STOCKED',
      });

      await expect(
        service.shipPurchaseOrder(50, 10, { trackingNumber: 'VN-POST-123' })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Đơn hàng không ở trạng thái hợp lệ để xuất kho giao hàng'),
      });
    });

    test('TC-13: shipPurchaseOrder() chặn xuất hàng nếu có điều chỉnh chưa được Quản lý duyệt', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'SUPPLIER_ADJUSTED',
        supplier_has_adjustment: 1,
        ql_accepted_adjustment_at: null, // Chưa duyệt
      });

      await expect(
        service.shipPurchaseOrder(50, 10, { trackingNumber: 'VN-POST-123' })
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('đang chờ Quản lý phê duyệt (ql_accepted_adjustment)'),
      });
    });

    test('TC-14: shipPurchaseOrder() xuất kho thành công khi không có điều chỉnh', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'SUPPLIER_CONFIRMED',
        supplier_has_adjustment: 0,
      });

      const res = await service.shipPurchaseOrder(50, 10, {
        trackingNumber: 'VN-POST-123',
        shippingNote: 'Giao trong ngày mai',
      });

      expect(res.success).toBe(true);
      expect(res.poStatus).toBe('SHIPPING');
      expect(mockRepo.shipPurchaseOrder).toHaveBeenCalled();
    });

    test('TC-15: shipPurchaseOrder() xuất kho thành công khi điều chỉnh ĐÃ ĐƯỢC Quản lý duyệt', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'SUPPLIER_ADJUSTED',
        supplier_has_adjustment: 1,
        ql_accepted_adjustment_at: '2026-11-26 10:00:00', // Đã duyệt!
      });

      const res = await service.shipPurchaseOrder(50, 10, {
        trackingNumber: 'GHN-998877',
      });

      expect(res.success).toBe(true);
      expect(res.poStatus).toBe('SHIPPING');
    });
  });

  // ==========================================
  // MODULE 5: PRODUCTS & STATISTICS
  // ==========================================
  describe('Module 5: Products & Statistics', () => {
    test('TC-16: getAvailableProducts() trả về danh mục sản phẩm kho', async () => {
      mockRepo.findAvailableProducts.mockResolvedValue([
        { product_id: 1, product_name: 'Vắc xin dại Rabisin' },
      ]);

      const res = await service.getAvailableProducts({ search: 'Rabisin' });
      expect(res).toHaveLength(1);
      expect(mockRepo.findAvailableProducts).toHaveBeenCalledWith({
        search: 'Rabisin',
        limit: 50,
        offset: 0,
      });
    });

    test('TC-17: getStatistics() trả về số liệu tổng quan của Nhà cung cấp', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.getSupplierStatistics.mockResolvedValue({
        total_pos: 15,
        pending_response_count: 2,
        shipping_count: 3,
        completed_count: 10,
        total_revenue: 50000000,
      });

      const res = await service.getStatistics(50);
      expect(res.total_pos).toBe(15);
      expect(res.total_revenue).toBe(50000000);
      expect(mockRepo.getSupplierStatistics).toHaveBeenCalledWith(1);
    });
  });
});
