import { jest, describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import authService from '../../src/services/auth.service.js';
import authRepository from '../../src/repositories/auth.repository.js';
import mailerProvider from '../../src/providers/mailer.provider.js';
import { AppDataSource } from '../../src/config/data-source.js';
import { JwtProvider } from '../../src/providers/jwt.provider.js';
import { env } from '../../src/config/environment.js';
import {
  verifyToken,
  invalidateUserAuthCache,
} from '../../src/middlewares/auth.middleware.js';
import { ShopCommerceService } from '../../src/services/shop_commerce.service.js';
import {
  processExpiredPrepaidBookings,
  processAutoNoShowBookings,
} from '../../src/jobs/booking-expiry.job.js';

describe('[WAVE-1 P0] Security, Shop Commerce & Booking Lifecycle Cron Jobs', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    invalidateUserAuthCache();
  });

  // =========================================================================
  // 1. AUTH SECURITY, LOCK REVOCATION & WALK-IN MERGE
  // =========================================================================
  describe('Auth P0 Fixes', () => {
    test('TC-W1-01: forgotPassword() không trả resetToken hay resetUrl trong response', async () => {
      jest.spyOn(authRepository, 'findByEmail').mockResolvedValue({
        id: 1,
        email: 'admin@animora.vn',
        full_name: 'Admin Animora',
      });
      const createTokenSpy = jest
        .spyOn(authRepository, 'createPasswordResetToken')
        .mockResolvedValue({});
      jest.spyOn(mailerProvider, 'sendEmail').mockResolvedValue({ messageId: 'ok' });

      const res = await authService.forgotPassword({ email: 'admin@animora.vn' });

      expect(createTokenSpy).toHaveBeenCalledTimes(1);
      expect(res.resetToken).toBeUndefined();
      expect(res.resetUrl).toBeUndefined();
      expect(res.message).toBeTruthy();
    });

    test('TC-W1-02: register() trùng SĐT khách vãng lai (WALK_IN) tự nâng cấp giữ nguyên customer_id', async () => {
      jest.spyOn(authRepository, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(authRepository, 'findByPhone').mockResolvedValue({
        id: 77,
        user_id: 77,
        customer_id: 305,
        phone_number: '0912345678',
        is_walk_in: true,
        account_status: 'WALK_IN',
        role_code: 'KH',
      });
      const upgradeSpy = jest
        .spyOn(authRepository, 'upgradeWalkInUserOnRegister')
        .mockResolvedValue({
          id: 77,
          user_id: 77,
          customer_id: 305,
          email: 'khachvanglai@gmail.com',
          phone_number: '0912345678',
          full_name: 'Nguyễn Vãng Lai',
          role_code: 'KH',
          account_status: 'ACTIVE',
          is_walk_in: false,
        });
      jest.spyOn(authRepository, 'createSession').mockResolvedValue({});

      const result = await authService.register({
        email: 'khachvanglai@gmail.com',
        password: 'Password@123',
        fullName: 'Nguyễn Vãng Lai',
        phone: '+84912345678',
      });

      expect(upgradeSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 77,
          customerId: 305,
          email: 'khachvanglai@gmail.com',
        })
      );
      expect(result.user.customer_id).toBe(305);
      expect(result.user.is_walk_in).toBe(false);
    });

    test('TC-W1-03: register() trùng SĐT tài khoản Web ACTIVE vẫn trả 409 PHONE_ALREADY_EXISTS', async () => {
      jest.spyOn(authRepository, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(authRepository, 'findByPhone').mockResolvedValue({
        id: 88,
        phone_number: '0912345679',
        is_walk_in: false,
        account_status: 'ACTIVE',
      });

      await expect(
        authService.register({
          email: 'new@gmail.com',
          password: 'Password@123',
          fullName: 'Khách Mới',
          phone: '0912345679',
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'PHONE_ALREADY_EXISTS',
      });
    });

    test('TC-W1-04: verifyToken chặn tức thì tài khoản đã bị LOCKED, xóa cookie và tôn trọng invalidateUserAuthCache', async () => {
      const token = await JwtProvider.generateToken(
        { id: 42, user_id: 42, role: 'KH', role_code: 'KH' },
        env.JWT_ACCESS_SECRET,
        '1h'
      );

      const originalInit = AppDataSource.isInitialized;
      Object.defineProperty(AppDataSource, 'isInitialized', {
        value: true,
        configurable: true,
      });

      try {
        const guardSpy = jest
          .spyOn(authRepository, 'findAuthGuardStateByUserId')
          .mockResolvedValueOnce({ user_id: 42, account_status: 'ACTIVE', role_code: 'KH' })
          .mockResolvedValueOnce({ user_id: 42, account_status: 'LOCKED', role_code: 'KH' });

        const req1 = { cookies: { accessToken: token }, headers: {} };
        const res1 = { status: jest.fn().mockReturnThis(), json: jest.fn(), clearCookie: jest.fn() };
        const next1 = jest.fn();
        await verifyToken(req1, res1, next1);
        expect(next1).toHaveBeenCalledTimes(1);

        // Admin khóa tài khoản -> invalidate cache -> request tiếp theo bị chặn 403 ngay lập tức
        invalidateUserAuthCache(42);
        const req2 = { cookies: { accessToken: token }, headers: {} };
        const res2 = { status: jest.fn().mockReturnThis(), json: jest.fn(), clearCookie: jest.fn() };
        const next2 = jest.fn();
        await verifyToken(req2, res2, next2);

        expect(guardSpy).toHaveBeenCalledTimes(2);
        expect(next2).not.toHaveBeenCalled();
        expect(res2.clearCookie).toHaveBeenCalledWith('accessToken', { path: '/' });
        expect(res2.status).toHaveBeenCalledWith(403);
        expect(res2.json).toHaveBeenCalledWith(
          expect.objectContaining({ errorCode: 'ACCOUNT_LOCKED' })
        );
      } finally {
        Object.defineProperty(AppDataSource, 'isInitialized', {
          value: originalInit,
          configurable: true,
        });
      }
    });

    test('TC-W1-05: refreshToken() từ chối làm mới token khi user đã bị LOCKED trên DB', async () => {
      const refresh = await JwtProvider.generateToken(
        { id: 55, user_id: 55, role: 'KH', role_code: 'KH' },
        env.JWT_REFRESH_SECRET,
        '7d'
      );

      const originalInit = AppDataSource.isInitialized;
      Object.defineProperty(AppDataSource, 'isInitialized', {
        value: true,
        configurable: true,
      });

      try {
        jest.spyOn(authRepository, 'findActiveSessionByTokenHash').mockResolvedValue({
          session_id: 'sess-1',
          user_id: 55,
        });
        jest.spyOn(authRepository, 'findById').mockResolvedValue({
          id: 55,
          user_id: 55,
          account_status: 'LOCKED',
          role_code: 'KH',
        });
        const revokeSpy = jest
          .spyOn(authRepository, 'revokeSessionByUserId')
          .mockResolvedValue(true);

        await expect(authService.refreshToken(refresh)).rejects.toMatchObject({
          statusCode: 403,
          errorCode: 'ACCOUNT_LOCKED',
        });
        expect(revokeSpy).toHaveBeenCalledWith(55, 'ACCOUNT_LOCKED');
      } finally {
        Object.defineProperty(AppDataSource, 'isInitialized', {
          value: originalInit,
          configurable: true,
        });
      }
    });
  });

  // =========================================================================
  // 2. SHOP COMMERCE P0 FIXES
  // =========================================================================
  describe('ShopCommerceService P0 Fixes', () => {
    let mockRepo;
    let mockDataSource;
    let service;
    const khUser = { id: 10, role: 'KH', role_code: 'KH' };

    beforeEach(() => {
      mockRepo = {
        resolveCustomerByUserId: jest.fn().mockResolvedValue({
          customer_id: 99,
          user_id: 10,
          full_name: 'Khách A',
          phone_number: '0909123456',
        }),
        findProductById: jest.fn(),
        findVoucherByCode: jest.fn(),
        createShopOrderHeader: jest.fn(),
        createShopOrderItem: jest.fn().mockResolvedValue({}),
        clearCartByCustomer: jest.fn().mockResolvedValue(),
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

    test('TC-W1-06: createReturnRequest() không còn crash ReferenceError, giới hạn hoàn theo tiền thực trả và chặn gửi trùng', async () => {
      mockRepo.findOrderById.mockResolvedValue({
        shop_order_id: 200,
        customer_id: 99,
        order_status: 'DELIVERED',
        subtotal_amount: 300000,
        discount_amount: 50000,
        shipping_fee: 30000,
        total_amount: 280000,
        items: [{ shop_order_item_id: 501, product_id: 7, quantity: 2, unit_price: 150000 }],
      });

      let insertedRefundAmount = null;
      mockDataSource.transaction = jest.fn(async (fn) => {
        const trx = {
          query: jest.fn(async (sql, params) => {
            if (sql.includes('FROM dbo.return_requests')) return [];
            if (sql.includes('INSERT INTO dbo.return_requests')) {
              insertedRefundAmount = params[6];
              return [{ return_request_id: 801 }];
            }
            return [];
          }),
        };
        return await fn(trx);
      });
      mockRepo.findReturnRequestById.mockResolvedValue({
        return_request_id: 801,
        refund_amount: 250000,
        return_status: 'PENDING',
      });

      const created = await service.createReturnRequest(khUser, {
        shopOrderId: 200,
        reasonType: 'DEFECTIVE',
        reasonDetail: 'Bao bì bị rách khi giao',
        items: [{ shopOrderItemId: 501, returnQuantity: 2, itemCondition: 'DEFECTIVE' }],
      });

      expect(created.return_request_id).toBe(801);
      // 300k hàng - 50k voucher = khách thực trả 250k tiền hàng (không hoàn vượt quá 250k)
      expect(insertedRefundAmount).toBe(250000);

      // Lần 2 gửi trùng phải bị chặn 409
      mockDataSource.transaction = jest.fn(async (fn) => {
        const trx = {
          query: jest.fn(async (sql) => {
            if (sql.includes('FROM dbo.return_requests')) {
              return [{ return_request_id: 801, return_status: 'PENDING' }];
            }
            return [];
          }),
        };
        return await fn(trx);
      });

      await expect(
        service.createReturnRequest(khUser, {
          shopOrderId: 200,
          reasonType: 'DEFECTIVE',
          reasonDetail: 'Gửi lại lần 2',
          items: [{ shopOrderItemId: 501, returnQuantity: 1, itemCondition: 'DEFECTIVE' }],
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'RETURN_ALREADY_EXISTS',
      });
    });

    test('TC-W1-07: createOrder() bỏ qua shippingFee âm giả mạo từ client và tính chuẩn theo chính sách server', async () => {
      mockRepo.findProductById.mockResolvedValue({
        product_id: 5,
        product_name: 'Hạt Royal Canin',
        sku: 'RC-01',
        unit_price: 200000,
        stock_quantity: 10,
        is_hidden: false,
        requires_prescription: false,
      });
      mockRepo.createShopOrderHeader.mockImplementation(async (data) => ({
        shop_order_id: 901,
        order_code: 'ORD-TEST-01',
        ...data,
      }));
      mockRepo.findOrderById.mockResolvedValue({
        shop_order_id: 901,
        shipping_fee: 30000,
        total_amount: 230000,
      });

      await service.createOrder(10, {
        deliveryMethod: 'EXTERNAL_SHIPPING',
        paymentMethod: 'COD',
        shippingAddress: '123 Lê Lợi, Q1',
        shippingFee: -500000, // Cố tình tấn công truyền số âm
        items: [{ productId: 5, quantity: 1 }],
      });

      expect(mockRepo.createShopOrderHeader).toHaveBeenCalledWith(
        expect.objectContaining({
          subtotalAmount: 200000,
          shippingFee: 30000,
          totalAmount: 230000,
        }),
        expect.anything()
      );
    });

    test('TC-W1-08: createOrder() chặn khách khác sử dụng Voucher bồi thường PA2 (is_emergency_comp = 1)', async () => {
      mockRepo.findProductById.mockResolvedValue({
        product_id: 5,
        product_name: 'Hạt Royal Canin',
        sku: 'RC-01',
        unit_price: 200000,
        stock_quantity: 10,
        is_hidden: false,
        requires_prescription: false,
      });
      mockRepo.findVoucherByCode.mockResolvedValue({
        voucher_id: 77,
        voucher_code: 'COMP-15-VIP',
        voucher_scope: 'ALL',
        discount_type: 'PERCENTAGE',
        discount_value: 15,
        is_active: true,
        is_emergency_comp: true,
        usage_limit: 1,
        used_count: 0,
        min_order_amount: 0,
      });

      // Không có trong dbo.user_vouchers của khách #99
      mockDataSource.transaction = jest.fn(async (fn) => {
        const trx = {
          query: jest.fn(async () => []),
        };
        return await fn(trx);
      });

      await expect(
        service.createOrder(10, {
          deliveryMethod: 'COUNTER_PICKUP',
          paymentMethod: 'COD',
          voucherCode: 'COMP-15-VIP',
          items: [{ productId: 5, quantity: 1 }],
        })
      ).rejects.toMatchObject({
        statusCode: 403,
        errorCode: 'VOUCHER_OWNER_MISMATCH',
      });
    });

    test('TC-W1-09: cancelOrder() hoàn lại used_refills & khôi phục ISSUED cho đơn thuốc kê đơn', async () => {
      const executedSql = [];
      mockDataSource.transaction = jest.fn(async (fn) => {
        const trx = {
          query: jest.fn(async (sql) => {
            executedSql.push(sql);
            return [];
          }),
        };
        return await fn(trx);
      });

      mockRepo.findOrderById
        .mockResolvedValueOnce({
          shop_order_id: 300,
          order_code: 'ORD-RX-01',
          customer_id: 99,
          order_status: 'PENDING',
          payment_status: 'UNPAID',
          voucher_id: null,
          user_voucher_id: null,
          items: [
            { shop_order_item_id: 1, product_id: 12, prescription_id: 44, quantity: 1 },
          ],
        })
        .mockResolvedValueOnce({
          shop_order_id: 300,
          order_status: 'CANCELLED',
        });

      const res = await service.cancelOrder(khUser, 300, 'Khách đổi ý');

      expect(res.order_status).toBe('CANCELLED');
      expect(
        executedSql.some(
          (s) => s.includes('UPDATE dbo.prescriptions') && s.includes('used_refills - 1')
        )
      ).toBe(true);
    });
  });

  // =========================================================================
  // 3. BOOKING EXPIRY & AUTO NO-SHOW CRON JOBS (v2.0 SCHEMA)
  // =========================================================================
  describe('Booking Expiry & Auto No-Show Cron Jobs (v2.0)', () => {
    test('TC-W1-10: processExpiredPrepaidBookings() chuyển HOLDING -> HOLD_EXPIRED, hoàn voucher và ghi Audit Log', async () => {
      const executedSql = [];
      const mockQr = {
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        isTransactionActive: true,
        query: jest.fn(async (sql) => {
          executedSql.push(sql);
          if (sql.includes('sp_getapplock')) return [{ lock_status: 0 }];
          if (sql.includes("WHERE appointment_status = N'HOLDING'")) {
            return [
              {
                appointment_id: 501,
                appointment_code: 'DL-20261208-0001',
                customer_id: 12,
                voucher_id: 9,
                user_voucher_id: 21,
              },
            ];
          }
          return [];
        }),
      };

      const fakeDs = {
        isInitialized: true,
        createQueryRunner: () => mockQr,
      };

      const res = await processExpiredPrepaidBookings(fakeDs);

      expect(res.expiredCount).toBe(1);
      expect(res.revertedVouchers).toBe(1);
      expect(executedSql.some((s) => s.includes("SET appointment_status = N'HOLD_EXPIRED'"))).toBe(true);
      expect(executedSql.some((s) => s.includes('UPDATE dbo.vouchers'))).toBe(true);
      expect(executedSql.some((s) => s.includes('UPDATE dbo.user_vouchers'))).toBe(true);
      expect(executedSql.some((s) => s.includes("N'AUTO_HOLD_EXPIRED'"))).toBe(true);
      expect(mockQr.commitTransaction).toHaveBeenCalledTimes(1);
    });

    test('TC-W1-11: processAutoNoShowBookings() chuyển CONFIRMED quá 15p -> NO_SHOW, áp PARTIAL_FEE cho PREPAID & khóa Trả sau ở vi phạm thứ 2', async () => {
      const executedSql = [];
      const mockQr = {
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        isTransactionActive: true,
        query: jest.fn(async (sql) => {
          executedSql.push(sql);
          if (sql.includes('sp_getapplock')) return [{ lock_status: 0 }];
          if (sql.includes('FROM dbo.system_settings')) {
            return [
              { setting_key: 'booking.checkin_grace_minutes', setting_value: '15' },
              { setting_key: 'violation.window_days', setting_value: '90' },
              { setting_key: 'violation.lock_threshold_count', setting_value: '2' },
            ];
          }
          if (sql.includes("WHERE appointment_status = N'CONFIRMED'")) {
            return [
              {
                appointment_id: 601,
                appointment_code: 'DL-20261208-0010',
                customer_id: 30,
                payment_timing: 'PREPAID',
                payment_status: 'PAID',
                final_total_amount: 350000,
              },
              {
                appointment_id: 602,
                appointment_code: 'DL-20261208-0011',
                customer_id: 31,
                payment_timing: 'POSTPAID',
                payment_status: 'UNPAID',
                final_total_amount: 200000,
              },
            ];
          }
          if (sql.includes('AS active_violations')) {
            return [{ is_postpaid_locked: false, active_violations: 2 }];
          }
          return [];
        }),
      };

      const fakeDs = {
        isInitialized: true,
        createQueryRunner: () => mockQr,
      };

      const res = await processAutoNoShowBookings(fakeDs);

      expect(res.noShowCount).toBe(2);
      expect(res.lockedCustomers).toBe(1);
      expect(executedSql.some((s) => s.includes("SET appointment_status = N'NO_SHOW'"))).toBe(true);
      expect(executedSql.some((s) => s.includes('INSERT INTO dbo.customer_violations'))).toBe(true);
      expect(executedSql.some((s) => s.includes('SET is_postpaid_locked = 1'))).toBe(true);
      expect(executedSql.some((s) => s.includes("N'POSTPAID_AUTO_LOCKED'"))).toBe(true);
      expect(mockQr.commitTransaction).toHaveBeenCalledTimes(1);
    });
  });
});
