import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import notificationRepo, {
  NotificationRepository,
} from '../../src/repositories/notification.repository.js';
import { toNotificationDTO } from '../../src/dtos/notification.dto.js';
import { ShopCommerceService } from '../../src/services/shop_commerce.service.js';

describe('[NTF-USER] Unit Tests - Thông báo trạng thái Đơn hàng & Lịch hẹn cho User', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  describe('NotificationRepository.notifyCustomerSafe()', () => {
    test('TC-1: Tự tra cứu user_id ACTIVE từ customerId và tạo bản ghi dbo.system_notifications', async () => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce([{ user_id: 42 }])
        .mockResolvedValueOnce([
          {
            notification_id: 901,
            recipient_user_id: 42,
            severity: 'INFO',
            notification_type: 'ORDER_SHIPPING',
            title: 'Đơn hàng ORD-20261216-ABC đang được giao',
            content: 'Đơn hàng đang trên đường giao.',
            reference_type: 'SHOP_ORDER',
            reference_id: 'ORD-20261216-ABC',
            is_read: false,
            created_at: new Date(),
          },
        ]);

      const repo = new NotificationRepository({
        isInitialized: true,
        query: mockQuery,
      });

      const created = await repo.notifyCustomerSafe({
        customerId: 12,
        type: 'ORDER_SHIPPING',
        title: 'Đơn hàng ORD-20261216-ABC đang được giao',
        content: 'Đơn hàng đang trên đường giao.',
        refType: 'SHOP_ORDER',
        refId: 'ORD-20261216-ABC',
      });

      expect(created?.recipient_user_id).toBe(42);
      expect(created?.notification_type).toBe('ORDER_SHIPPING');
      expect(mockQuery).toHaveBeenCalledTimes(2);
      expect(mockQuery.mock.calls[0][0]).toContain("account_status = N'ACTIVE'");
    });

    test('TC-2: Chống gửi trùng khi dedupeByTypeAndRef = true và bản ghi đã tồn tại', async () => {
      const mockQuery = jest
        .fn()
        .mockResolvedValueOnce([{ notification_id: 88 }]);

      const repo = new NotificationRepository({
        isInitialized: true,
        query: mockQuery,
      });

      const res = await repo.notifyCustomerSafe({
        userId: 42,
        type: 'BOOKING_COMPLETED',
        title: 'Hoàn tất',
        content: 'Xong',
        refType: 'APPOINTMENT',
        refId: 'BKG-20261216-1234',
        dedupeByTypeAndRef: true,
      });

      expect(res).toBeNull();
      expect(mockQuery).toHaveBeenCalledTimes(1);
    });

    test('TC-3: Bắt lỗi an toàn khi DB lỗi để không rollback transaction cha', async () => {
      const repo = new NotificationRepository({
        isInitialized: true,
        query: jest.fn().mockRejectedValue(new Error('DB transient error')),
      });

      await expect(
        repo.notifyCustomerSafe({
          userId: 42,
          type: 'ORDER_CREATED',
          title: 'Test',
          content: 'Test',
        })
      ).resolves.toBeNull();
    });
  });

  describe('ShopCommerceService phát thông báo đổi trạng thái đơn hàng', () => {
    const managerUser = { id: 5, role: 'QL', role_code: 'QL' };

    test('TC-4: updateOrderStatusByManager phát ORDER_SHIPPING và ORDER_DELIVERED cho khách', async () => {
      const spyNotify = jest
        .spyOn(notificationRepo, 'notifyCustomerSafe')
        .mockResolvedValue(null);

      const mockRepo = {
        findOrderById: jest
          .fn()
          .mockResolvedValueOnce({
            shop_order_id: 101,
            order_code: 'ORD-20261216-S1',
            customer_id: 77,
            order_status: 'PACKING',
          })
          .mockResolvedValueOnce({
            shop_order_id: 101,
            order_code: 'ORD-20261216-S1',
            customer_id: 77,
            order_status: 'SHIPPING',
          })
          .mockResolvedValueOnce({
            shop_order_id: 101,
            order_code: 'ORD-20261216-S1',
            customer_id: 77,
            order_status: 'SHIPPING',
          })
          .mockResolvedValueOnce({
            shop_order_id: 101,
            order_code: 'ORD-20261216-S1',
            customer_id: 77,
            order_status: 'DELIVERED',
          }),
      };

      const mockDataSource = {
        query: jest.fn().mockResolvedValue([]),
      };

      const service = new ShopCommerceService(mockRepo, mockDataSource);

      await service.updateOrderStatusByManager(managerUser, 101, {
        orderStatus: 'SHIPPING',
        externalCarrierName: 'GHN',
        trackingCode: 'GHN-999',
      });

      expect(spyNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId: 77,
          type: 'ORDER_SHIPPING',
          refType: 'SHOP_ORDER',
          refId: 'ORD-20261216-S1',
        }),
        null
      );

      await service.updateOrderStatusByManager(managerUser, 101, {
        orderStatus: 'DELIVERED',
      });

      expect(spyNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId: 77,
          type: 'ORDER_DELIVERED',
          refType: 'SHOP_ORDER',
          refId: 'ORD-20261216-S1',
        }),
        null
      );
    });
  });

  describe('toNotificationDTO()', () => {
    test('TC-5: Giữ nguyên notification_id, notification_type, reference_type và mã chuỗi reference_id (không ép NaN/null)', () => {
      const dto = toNotificationDTO({
        notification_id: 55,
        recipient_user_id: 42,
        severity: 'INFO',
        notification_type: 'ORDER_SHIPPING',
        title: 'Đơn hàng ORD-20261216-9DD8E9 đang được giao',
        content: 'Đơn hàng đang trên đường giao.',
        reference_type: 'SHOP_ORDER',
        reference_id: 'ORD-20261216-9DD8E9',
        is_read: false,
        created_at: '2026-12-16T03:00:00.000Z',
      });

      expect(dto).toMatchObject({
        id: 55,
        notification_id: 55,
        notification_type: 'ORDER_SHIPPING',
        type: 'ORDER_SHIPPING',
        reference_type: 'SHOP_ORDER',
        ref_type: 'SHOP_ORDER',
        reference_id: 'ORD-20261216-9DD8E9',
        ref_id: 'ORD-20261216-9DD8E9',
        severity: 'INFO',
      });
    });
  });
});
