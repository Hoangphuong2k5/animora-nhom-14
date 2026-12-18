import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import { ShopCommerceService } from '../../src/services/shop_commerce.service.js';

describe('[SHOP-MGR] Unit Tests - Quản lý chuyển trạng thái đơn hàng & duyệt đổi trả', () => {
  let mockRepo;
  let mockDataSource;
  let service;
  const managerUser = { id: 5, role: 'QL', role_code: 'QL' };

  beforeEach(() => {
    jest.clearAllMocks();
    mockRepo = {
      findOrderById: jest.fn(),
      findReturnRequestById: jest.fn(),
    };
    mockDataSource = {
      query: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (fn) => {
        const trx = { query: jest.fn().mockResolvedValue([]) };
        return await fn(trx);
      }),
    };
    service = new ShopCommerceService(mockRepo, mockDataSource);
  });

  describe('updateOrderStatusByManager()', () => {
    test('TC-1: Cho phép chuyển PACKING -> SHIPPING khi gửi orderStatus hoặc alias status', async () => {
      mockRepo.findOrderById
        .mockResolvedValueOnce({ shop_order_id: 10, order_status: 'PACKING' })
        .mockResolvedValueOnce({ shop_order_id: 10, order_status: 'SHIPPING' })
        .mockResolvedValueOnce({ shop_order_id: 11, order_status: 'PACKING' })
        .mockResolvedValueOnce({ shop_order_id: 11, order_status: 'SHIPPING' });

      const res1 = await service.updateOrderStatusByManager(managerUser, 10, {
        orderStatus: 'SHIPPING',
      });
      expect(res1.order_status).toBe('SHIPPING');

      const res2 = await service.updateOrderStatusByManager(managerUser, 11, {
        status: 'SHIPPING',
      });
      expect(res2.order_status).toBe('SHIPPING');
      expect(mockDataSource.query).toHaveBeenCalledTimes(2);
    });

    test('TC-2: Cho phép chuyển SHIPPING -> DELIVERED', async () => {
      mockRepo.findOrderById
        .mockResolvedValueOnce({ shop_order_id: 12, order_status: 'SHIPPING' })
        .mockResolvedValueOnce({ shop_order_id: 12, order_status: 'DELIVERED' });

      const res = await service.updateOrderStatusByManager(managerUser, 12, {
        orderStatus: 'DELIVERED',
      });
      expect(res.order_status).toBe('DELIVERED');
    });

    test('TC-2b: Giao thành công đơn COD (SHIPPING -> DELIVERED) phải tự động chuyển payment_status sang PAID', async () => {
      mockRepo.findOrderById
        .mockResolvedValueOnce({
          shop_order_id: 13,
          order_status: 'SHIPPING',
          payment_method: 'COD',
          payment_status: 'UNPAID',
        })
        .mockResolvedValueOnce({
          shop_order_id: 13,
          order_status: 'DELIVERED',
          payment_method: 'COD',
          payment_status: 'PAID',
        });

      const res = await service.updateOrderStatusByManager(managerUser, 13, {
        orderStatus: 'DELIVERED',
      });

      expect(res.payment_status).toBe('PAID');
      expect(mockDataSource.query.mock.calls[0][0]).toContain(
        "CASE WHEN payment_method = N'COD' THEN N'PAID'"
      );
    });

    test('TC-3: Cho phép Quản lý hủy đơn từ trạng thái PACKING kèm lý do hủy (ủy quyền sang cancelOrder)', async () => {
      mockRepo.findOrderById.mockResolvedValueOnce({
        shop_order_id: 15,
        order_status: 'PACKING',
      });
      const spyCancel = jest
        .spyOn(service, 'cancelOrder')
        .mockResolvedValue({ shop_order_id: 15, order_status: 'CANCELLED' });

      const res = await service.updateOrderStatusByManager(managerUser, 15, {
        orderStatus: 'CANCELLED',
        reason: 'Khách yêu cầu hủy trước khi bàn giao',
      });

      expect(spyCancel).toHaveBeenCalledWith(
        managerUser,
        15,
        'Khách yêu cầu hủy trước khi bàn giao'
      );
      expect(res.order_status).toBe('CANCELLED');
    });

    test('TC-4: Chặn chuyển trạng thái không hợp lệ (DELIVERED -> SHIPPING)', async () => {
      mockRepo.findOrderById.mockResolvedValueOnce({
        shop_order_id: 20,
        order_status: 'DELIVERED',
      });

      await expect(
        service.updateOrderStatusByManager(managerUser, 20, { orderStatus: 'SHIPPING' })
      ).rejects.toMatchObject({
        statusCode: 400,
        errorCode: 'INVALID_ORDER_TRANSITION',
      });
    });
  });

  describe('reviewReturnByManager()', () => {
    const buildReturnFixture = (itemCondition = 'INTACT') => ({
      return_request_id: 50,
      return_code: 'RET-20261128-001',
      shop_order_id: 100,
      return_status: 'PENDING',
      items: [
        {
          return_request_item_id: 501,
          product_id: 9,
          return_quantity: 2,
          item_condition: itemCondition,
        },
      ],
    });

    test('TC-5: Duyệt đổi trả nhận cả returnStatus lẫn alias decision và áp stockDisposition=defective_writeoff -> DEFECTIVE_RETURN', async () => {
      const executedSql = [];
      mockDataSource.transaction = jest.fn(async (fn) => {
        const trx = {
          query: jest.fn(async (sql) => {
            executedSql.push(sql);
            if (sql.includes('FROM dbo.shop_orders')) {
              return [{ delivered_at: new Date().toISOString() }];
            }
            if (sql.includes('FROM dbo.products')) {
              return [{ product_id: 9, stock_quantity: 10, defective_quantity: 0 }];
            }
            return [];
          }),
        };
        return await fn(trx);
      });

      mockRepo.findReturnRequestById
        .mockResolvedValueOnce(buildReturnFixture('INTACT'))
        .mockResolvedValueOnce({ ...buildReturnFixture('DEFECTIVE'), return_status: 'APPROVED' });

      const res = await service.reviewReturnByManager(managerUser, 50, {
        decision: 'APPROVED',
        stockDisposition: 'defective_writeoff',
        reviewNote: 'Hàng móp méo không nhập lại kho bán',
      });

      expect(res.return_status).toBe('APPROVED');
      expect(executedSql.some((s) => s.includes("N'DEFECTIVE_RETURN'"))).toBe(true);
      expect(executedSql.some((s) => s.includes("N'SALE_RETURN'"))).toBe(false);
    });

    test('TC-6: Duyệt đổi trả với returnStatus=APPROVED & stockDisposition=restock_sellable -> ghi SALE_RETURN (+)', async () => {
      const executedSql = [];
      mockDataSource.transaction = jest.fn(async (fn) => {
        const trx = {
          query: jest.fn(async (sql) => {
            executedSql.push(sql);
            if (sql.includes('FROM dbo.shop_orders')) {
              return [{ delivered_at: new Date().toISOString() }];
            }
            if (sql.includes('FROM dbo.products')) {
              return [{ product_id: 9, stock_quantity: 10, defective_quantity: 0 }];
            }
            return [];
          }),
        };
        return await fn(trx);
      });

      mockRepo.findReturnRequestById
        .mockResolvedValueOnce(buildReturnFixture('DEFECTIVE'))
        .mockResolvedValueOnce({ ...buildReturnFixture('INTACT'), return_status: 'APPROVED' });

      const res = await service.reviewReturnByManager(managerUser, 50, {
        returnStatus: 'APPROVED',
        stockDisposition: 'restock_sellable',
      });

      expect(res.return_status).toBe('APPROVED');
      expect(executedSql.some((s) => s.includes("N'SALE_RETURN'"))).toBe(true);
    });

    test('TC-6b: Duyệt đổi trả quá 7 ngày bắt buộc lý do ngoại lệ >= 5 ký tự và hoàn lượt voucher nếu đơn có áp mã', async () => {
      const oldDeliveredAt = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
      mockDataSource.transaction = jest.fn(async (fn) => {
        const trx = {
          query: jest.fn(async (sql) => {
            if (sql.includes('FROM dbo.shop_orders')) {
              return [{ delivered_at: oldDeliveredAt, voucher_id: 7, user_voucher_id: 11, customer_id: 3 }];
            }
            return [];
          }),
        };
        return await fn(trx);
      });

      mockRepo.findReturnRequestById.mockResolvedValueOnce(buildReturnFixture('INTACT'));

      await expect(
        service.reviewReturnByManager(managerUser, 50, {
          returnStatus: 'APPROVED',
          exceptionReason: 'abc',
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        errorCode: 'RETURN_OVER_7_DAYS_REQUIRES_EXCEPTION',
      });

      const executedSql = [];
      mockDataSource.transaction = jest.fn(async (fn) => {
        const trx = {
          query: jest.fn(async (sql) => {
            executedSql.push(sql);
            if (sql.includes('FROM dbo.shop_orders')) {
              return [{ delivered_at: oldDeliveredAt, voucher_id: 7, user_voucher_id: 11, customer_id: 3 }];
            }
            if (sql.includes('FROM dbo.products')) {
              return [{ product_id: 9, stock_quantity: 10, defective_quantity: 0 }];
            }
            return [];
          }),
        };
        return await fn(trx);
      });

      mockRepo.findReturnRequestById
        .mockResolvedValueOnce(buildReturnFixture('INTACT'))
        .mockResolvedValueOnce({ ...buildReturnFixture('INTACT'), return_status: 'APPROVED' });

      const ok = await service.reviewReturnByManager(managerUser, 50, {
        returnStatus: 'APPROVED',
        exceptionReason: 'Khách VIP phản hồi lỗi nhà sản xuất sau 10 ngày',
      });
      expect(ok.return_status).toBe('APPROVED');
      expect(executedSql.some((s) => s.includes('UPDATE dbo.vouchers'))).toBe(true);
      expect(executedSql.some((s) => s.includes('UPDATE dbo.user_vouchers'))).toBe(true);
    });
  });

  describe('createProductReview()', () => {
    test('TC-7: Cho phép gửi đánh giá sản phẩm không nhập nhận xét (comment rỗng) và tự tìm shop_order_item_id theo (shopOrderId, productId)', async () => {
      const customerUser = { id: 20, role: 'KH', role_code: 'KH' };
      jest.spyOn(service, 'requireCustomer').mockResolvedValue({ customer_id: 7 });

      mockDataSource.query = jest.fn(async (sql) => {
        if (sql.includes('FROM dbo.shop_order_items oi')) {
          return [{ shop_order_item_id: 301, product_id: 14, customer_id: 7, order_status: 'RECEIVED' }];
        }
        if (sql.includes('FROM dbo.product_reviews WHERE shop_order_item_id')) {
          return [];
        }
        if (sql.includes('INSERT INTO dbo.product_reviews')) {
          return [{ product_review_id: 88, shop_order_item_id: 301, rating: 5, comment: null }];
        }
        return [];
      });

      const res = await service.createProductReview(customerUser, {
        shopOrderId: 99,
        productId: 14,
        rating: 5,
      });

      expect(res.review_id).toBe(88);
      expect(res.comment).toBeNull();
    });
  });

  describe('packOrderByManager()', () => {
    test('TC-8: Chặn đóng gói đơn trả trước BANKING_ONLINE chưa thanh toán (UNPAID -> 409 ORDER_PAYMENT_REQUIRED)', async () => {
      mockRepo.findOrderById.mockResolvedValueOnce({
        shop_order_id: 77,
        order_code: 'ORD-20261215-28945A',
        order_status: 'PENDING',
        payment_method: 'BANKING_ONLINE',
        payment_status: 'UNPAID',
        items: [{ shop_order_item_id: 1, product_id: 5, quantity: 1 }],
      });

      await expect(service.packOrderByManager(managerUser, 77)).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'ORDER_PAYMENT_REQUIRED',
      });
    });

    test('TC-9: Cho phép đóng gói đơn BANKING_ONLINE đã PAID hoặc đơn COD', async () => {
      const packedResult = { shop_order_id: 78, order_status: 'PACKING' };
      const trxQuery = jest.fn(async (sql) => {
        if (sql.includes('FROM dbo.products')) {
          return [{ product_id: 5, product_name: 'Pate gà', stock_quantity: 10 }];
        }
        return [];
      });
      mockDataSource.transaction = jest.fn(async (fn) => fn({ query: trxQuery }));

      mockRepo.findOrderById
        .mockResolvedValueOnce({
          shop_order_id: 78,
          order_code: 'ORD-PAID-01',
          order_status: 'PENDING',
          payment_method: 'BANKING_ONLINE',
          payment_status: 'PAID',
          items: [{ shop_order_item_id: 2, product_id: 5, quantity: 1 }],
        })
        .mockResolvedValueOnce(packedResult);

      const res = await service.packOrderByManager(managerUser, 78);
      expect(res.order_status).toBe('PACKING');
    });
  });
});
