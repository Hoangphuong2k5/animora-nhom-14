// Author: ToanNgoDev & Animora Team (Group 14)
import { jest } from '@jest/globals';
import { SupplierService } from '../../src/services/supplier.service.js';
import {
  createSupplierCatalogProductSchema,
  updateSupplierCatalogItemSchema,
  updateSupplierProfileSchema,
} from '../../src/validators/supplier.validator.js';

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
      findSupplierProductById: jest.fn(),
      createSupplierCatalogProduct: jest.fn(),
      upsertSupplierCatalogItem: jest.fn(),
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
        excludeDraft: true,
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
      expect(res.message).toContain('chờ Quản lý');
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

    test('TC-13: shipPurchaseOrder() chặn giao khi QL chưa chấp nhận điều chỉnh', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 10,
        supplier_id: 1,
        po_status: 'SUPPLIER_ADJUSTED',
        supplier_has_adjustment: 1,
        ql_accepted_adjustment_at: null,
      });

      await expect(service.shipPurchaseOrder(50, 10, { trackingNumber: 'VN-POST-123' })).rejects.toMatchObject({
        statusCode: 409, errorCode: 'PO_ADJUSTMENT_PENDING',
      });
      expect(mockRepo.shipPurchaseOrder).not.toHaveBeenCalled();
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
        supplierId: null,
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

    test('TC-18: createCatalogProduct() khai báo SP mới của NCC với in_clinic_catalog = 0', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 2 });
      mockRepo.createSupplierCatalogProduct.mockResolvedValue({
        product_id: 88,
        sku: 'SKU-SUP-888888',
        product_name: 'Hạt Royal Canin Hairball 2kg',
        in_clinic_catalog: 0,
        stock_quantity: 0,
        available_stock: 120,
      });

      const res = await service.createCatalogProduct(50, {
        productName: 'Hạt Royal Canin Hairball 2kg',
        categoryKey: 'food',
        supplierUnitCost: 310000,
        availableStock: 120,
        leadTimeDays: 3,
      });

      expect(res.product_id).toBe(88);
      expect(res.in_clinic_catalog).toBe(0);
      expect(mockRepo.createSupplierCatalogProduct).toHaveBeenCalledWith(
        expect.objectContaining({ supplierId: 2, userId: 50 }),
        expect.anything()
      );
    });
  });

  // ==========================================
  // MODULE 6: 3-LAYER SYNC GUARDS & VALIDATORS (TC-19..TC-25)
  // ==========================================
  describe('Module 6: Tenant Isolation, Direct Ship, Backorder & Forbidden Fields', () => {
    test('TC-19: respondPurchaseOrder() chuyển SUPPLIER_REJECTED khi toàn bộ confirmedQuantity = 0', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1, is_active: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 12,
        supplier_id: 1,
        po_status: 'SENT',
        expected_delivery_date: '2026-12-01',
        items: [{ product_id: 5, ordered_quantity: 10 }],
      });

      const res = await service.respondPurchaseOrder(50, 12, {
        items: [{ productId: 5, confirmedQuantity: 0 }],
        supplierNote: 'Kho tổng tạm hết hàng',
      });

      expect(res.poStatus).toBe('SUPPLIER_REJECTED');
      expect(res.po_status).toBe('SUPPLIER_REJECTED');
      expect(res.hasAdjustment).toBe(false);
      expect(mockRepo.findPurchaseOrderById).toHaveBeenCalledWith(12, 1, null, { excludeDraft: true });
      expect(mockRepo.updatePurchaseOrderResponse).toHaveBeenCalledWith(
        expect.objectContaining({ isRejected: true, hasAdjustment: false }),
        expect.anything()
      );
    });

    test('TC-20: respondPurchaseOrder() và shipPurchaseOrder() trả 404 với đơn DRAFT (excludeDraft: true)', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 2, is_active: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue(null);

      await expect(
        service.respondPurchaseOrder(46, 7, { items: [{ productId: 5, confirmedQuantity: 10 }] })
      ).rejects.toMatchObject({ statusCode: 404 });
      expect(mockRepo.findPurchaseOrderById).toHaveBeenCalledWith(7, 2, null, { excludeDraft: true });

      await expect(
        service.shipPurchaseOrder(46, 7, { shippingNote: 'Thử ship đơn nháp' })
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    test('TC-21: shipPurchaseOrder() cho phép giao bù từ PARTIALLY_STOCKED -> SHIPPING', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1, is_active: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 15,
        supplier_id: 1,
        po_status: 'PARTIALLY_STOCKED',
      });

      const res = await service.shipPurchaseOrder(45, 15, {
        shippingNote: 'Giao bù đợt 2',
      });

      expect(res.success).toBe(true);
      expect(res.poStatus).toBe('SHIPPING');
      expect(res.po_status).toBe('SHIPPING');
      expect(mockRepo.shipPurchaseOrder).toHaveBeenCalledWith(
        expect.objectContaining({ oldStatus: 'PARTIALLY_STOCKED' }),
        expect.anything()
      );
    });

    test('TC-22: shipPurchaseOrder() chặn nhảy cóc giao hàng trực tiếp từ SENT (400)', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 3, is_active: 1 });
      mockRepo.findPurchaseOrderById.mockResolvedValue({
        po_id: 6,
        supplier_id: 3,
        po_status: 'SENT',
      });

      await expect(
        service.shipPurchaseOrder(47, 6, { shippingNote: 'Giao chưa xác nhận' })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test('TC-23: getPurchaseOrders() chuẩn hóa alias status DELIVERING -> SHIPPING', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValue({ supplier_id: 1, is_active: 1 });
      mockRepo.findPurchaseOrders.mockResolvedValue([]);

      await service.getPurchaseOrders(45, { status: 'delivering' });
      expect(mockRepo.findPurchaseOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          supplierId: 1,
          excludeDraft: true,
          status: 'SHIPPING',
        })
      );
    });

    test('TC-24: updateCatalogItem() tự chuyển availableStock=0 sang LOW_STOCK & chặn NCC is_active=0 (403)', async () => {
      mockRepo.findSupplierByUserId.mockResolvedValueOnce({ supplier_id: 1, is_active: 1 });
      mockRepo.findSupplierProductById.mockResolvedValueOnce({
        product_id: 31,
        available_stock: 50,
        supplier_unit_cost: 300000,
        lead_time_days: 3,
        supply_status: 'AVAILABLE',
      });
      mockRepo.upsertSupplierCatalogItem.mockResolvedValueOnce({
        product_id: 31,
        available_stock: 0,
        supply_status: 'LOW_STOCK',
      });

      const updated = await service.updateCatalogItem(45, 31, {
        availableStock: 0,
        supplierUnitCost: 310000,
        leadTimeDays: 3,
        supplyStatus: 'AVAILABLE',
      });
      expect(updated.supply_status).toBe('LOW_STOCK');
      expect(mockRepo.upsertSupplierCatalogItem).toHaveBeenCalledWith(
        expect.objectContaining({ supplyStatus: 'LOW_STOCK', availableStock: 0 }),
        expect.anything()
      );

      mockRepo.findSupplierByUserId.mockResolvedValueOnce({ supplier_id: 1, is_active: 0 });
      await expect(
        service.updateCatalogItem(45, 31, {
          availableStock: 10,
          supplierUnitCost: 310000,
          leadTimeDays: 3,
          supplyStatus: 'AVAILABLE',
        })
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('TC-25: Joi Validator chặn cứng SUP sửa unit_price, stock_quantity, in_clinic_catalog, email', async () => {
      await expect(
        updateSupplierCatalogItemSchema.validateAsync(
          {
            availableStock: 10,
            supplierUnitCost: 200000,
            leadTimeDays: 3,
            supplyStatus: 'AVAILABLE',
            unit_price: 999999,
          },
          { abortEarly: false, stripUnknown: true }
        )
      ).rejects.toThrow();

      await expect(
        createSupplierCatalogProductSchema.validateAsync(
          {
            productName: 'Test Forbidden',
            categoryKey: 'food',
            availableStock: 10,
            supplierUnitCost: 200000,
            leadTimeDays: 3,
            in_clinic_catalog: 1,
            stock_quantity: 50,
          },
          { abortEarly: false, stripUnknown: true }
        )
      ).rejects.toThrow();

      await expect(
        updateSupplierProfileSchema.validateAsync(
          { contactPerson: 'ABC', email: 'hack@evil.com' },
          { abortEarly: false, stripUnknown: true }
        )
      ).rejects.toThrow();

      const validProfile = await updateSupplierProfileSchema.validateAsync(
        { contact_person: 'Lê Minh Tuấn', phone_number: '0902 822 445' },
        { abortEarly: false, stripUnknown: true }
      );
      expect(validProfile.contactPerson).toBe('Lê Minh Tuấn');
      expect(validProfile.phoneNumber).toBe('0902822445');
    });
  });
});
