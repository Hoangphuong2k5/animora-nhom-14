import { describe, expect, jest, test } from '@jest/globals';
import { AiService } from '../../src/services/ai.service.js';
import { NotificationService } from '../../src/services/notification.service.js';
import { ManagerRepository } from '../../src/repositories/manager.repository.js';
import { receptionistRepository } from '../../src/repositories/receptionist.repository.js';
import { toBookingDTO } from '../../src/dtos/booking.dto.js';

describe('Các luồng của Hoàng theo database/Animora.sql', () => {
  test('AI hỏi đáp cơ bản giữ định dạng cũ và không truy vấn gợi ý dịch vụ', async () => {
    const ai = new AiService({ findSuggestedServices: jest.fn() }, { generate: jest.fn().mockResolvedValue('Cho bé uống đủ nước.') });
    const result = await ai.quickChat({ message: 'Tôi muốn tắm spa cho chó.' });
    expect(result.reply).toBe('Cho bé uống đủ nước.');
    expect(result.suggested_services).toEqual([]);
    expect(ai.aiRepository.findSuggestedServices).not.toHaveBeenCalled();
  });

  test('Job thông báo gọi repository theo schema trong cùng một transaction', async () => {
    const tx = {};
    const dataSource = { transaction: jest.fn(async (work) => work(tx)) };
    const repo = {
      insertDueHealthScheduleReminders: jest.fn(),
      insertUpcomingAppointmentReminders: jest.fn(),
      insertPostpaidLockNotifications: jest.fn(),
    };
    await new NotificationService(repo, dataSource).processDueReminders(25);
    expect(repo.insertDueHealthScheduleReminders).toHaveBeenCalledWith(25, tx);
    expect(repo.insertUpcomingAppointmentReminders).toHaveBeenCalledWith(tx);
    expect(repo.insertPostpaidLockNotifications).toHaveBeenCalledWith(tx);
  });

  test('Ghi nhận PO đã nhận không cho phép bỏ qua mốc đang giao', async () => {
    const repo = new ManagerRepository();
    const query = jest.fn().mockResolvedValueOnce([{ po_status: 'SENT' }]);
    repo.runTransaction = (work) => work({ query });
    await expect(repo.receivePurchaseOrder(7, 3)).resolves.toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
  });

  test('Không nhập kho sản phẩm ngoài PO', async () => {
    const repo = new ManagerRepository();
    const query = jest.fn().mockResolvedValueOnce([{ po_status: 'RECEIVED' }])
      .mockResolvedValueOnce([{ product_id: 1, ordered_quantity: 2 }]);
    repo.runTransaction = (work) => work({ query });
    await expect(repo.stockPurchaseOrder(7, [{ productId: 2, receivedGoodQuantity: 1 }], 3))
      .rejects.toThrow('PO_ITEM_NOT_FOUND');
    expect(query).toHaveBeenCalledTimes(2);
  });

  test('findManagerAuditLogs dùng SQL tĩnh 5 slot whitelist và chuẩn hóa limit', async () => {
    const repo = new ManagerRepository();
    const query = jest.fn().mockResolvedValueOnce([]);
    await repo.findManagerAuditLogs(
      { auditGroup: 'HR_ADMIN,INVALID_GROUP,BOOKING_POS', entityName: 'dbo.users', limit: 999 },
      { query }
    );
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('al.audit_group IN (@1, @2, @3, @4, @5)');
    expect(sql).toContain('OFFSET 0 ROWS FETCH NEXT CAST(@7 AS INT) ROWS ONLY');
    expect(params).toEqual([
      1,
      'HR_ADMIN',
      'BOOKING_POS',
      'HR_ADMIN',
      'HR_ADMIN',
      'HR_ADMIN',
      '%dbo.users%',
      300,
    ]);
  });

  test('findProductsByIds và findPurchaseOrders dùng OPENJSON tĩnh cho danh sách ID', async () => {
    const repo = new ManagerRepository();
    const prodQuery = jest.fn().mockResolvedValueOnce([]);
    await repo.findProductsByIds([10, '20', 10, -1, 'abc'], { query: prodQuery });
    expect(prodQuery).toHaveBeenCalledTimes(1);
    expect(prodQuery.mock.calls[0][0]).toContain('OPENJSON(@0)');
    expect(prodQuery.mock.calls[0][1]).toEqual(['[10,20]']);

    const poQuery = jest
      .fn()
      .mockResolvedValueOnce([{ po_id: 5 }, { po_id: 8 }])
      .mockResolvedValueOnce([{ po_id: 5, po_item_id: 1 }])
      .mockResolvedValueOnce([{ po_id: 5, history_id: 2 }]);
    const orders = await repo.findPurchaseOrders(
      { status: 'sent', supplierId: 3, limit: 25, offset: 5 },
      { query: poQuery }
    );
    expect(poQuery).toHaveBeenCalledTimes(3);
    expect(poQuery.mock.calls[0][1]).toEqual(['SENT', 3, 5, 25]);
    expect(poQuery.mock.calls[1][0]).toContain('OPENJSON(@0)');
    expect(poQuery.mock.calls[1][1]).toEqual(['[5,8]']);
    expect(poQuery.mock.calls[2][0]).toContain('OPENJSON(@0)');
    expect(poQuery.mock.calls[2][1]).toEqual(['[5,8]']);
    expect(orders[0].items).toHaveLength(1);
    expect(orders[0].history).toHaveLength(1);
  });

  test('findAllBookings bind tham số tĩnh status, fromDate, toDate và limit', async () => {
    const repo = new ManagerRepository();
    const query = jest.fn().mockResolvedValueOnce([]);
    await repo.findAllBookings(
      { status: 'confirmed', fromDate: '2026-12-01', toDate: '2026-12-31', limit: 600 },
      { query }
    );
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('TRY_CONVERT(DATE, @1)');
    expect(sql).toContain('OFFSET 0 ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY');
    expect(params).toEqual(['CONFIRMED', '2026-12-01', '2026-12-31', 500]);
  });

  test('toBookingDTO ưu tiên chuỗi ngày/giờ SQL CONVERT không lệch múi giờ và giữ đủ breakdown giá', () => {
    const dto = toBookingDTO({
      appointment_id: 42,
      appointment_code: 'BKG-20261203-D4E387',
      customer_id: 9,
      pet_id: 5,
      scheduled_date: new Date('2026-12-02T17:00:00.000Z'),
      scheduled_date_str: '2026-12-03',
      start_time: new Date('1970-01-01T03:00:00.000Z'),
      start_time_str: '10:00',
      end_time: new Date('1970-01-01T03:30:00.000Z'),
      end_time_str: '10:30',
      appointment_status: 'CONFIRMED',
      payment_timing: 'POSTPAID',
      payment_status: 'UNPAID',
      subtotal_amount: 135000,
      preferred_surcharge_total: 13500,
      voucher_discount_amount: 0,
      emergency_discount_amount: 0,
      weight_adjustment_delta: 0,
      final_total_amount: 148500,
    });

    expect(dto.scheduled_date).toBe('2026-12-03');
    expect(dto.start_time).toBe('10:00');
    expect(dto.end_time).toBe('10:30');
    expect(dto.subtotal_amount).toBe(135000);
    expect(dto.preferred_surcharge_total).toBe(13500);
    expect(dto.final_total_amount).toBe(148500);
  });

  test('receptionistRepository.listCustomers trả kèm mảng pets bằng OPENJSON cho cả khách không có SĐT', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([
        {
          customer_id: 12,
          user_id: 30,
          full_name: 'Đình Thùy Phan Thị',
          phone_number: null,
          email: 'dinhthuyphanthi@gmail.com',
          active_pet_count: 2,
        },
      ])
      .mockResolvedValueOnce([
        {
          pet_id: 101,
          pet_code: 'PET-101',
          customer_id: 12,
          pet_name: 'dami',
          species_code: 'CAT',
          species_name: 'Mèo',
          breed_name: 'Anh lông ngắn',
          gender: 'FEMALE',
          weight_kg: 2,
          medical_locked: 0,
        },
        {
          pet_id: 102,
          pet_code: 'PET-102',
          customer_id: 12,
          pet_name: 'milo',
          species_code: 'DOG',
          species_name: 'Chó',
          breed_name: 'Poodle',
          gender: 'MALE',
          weight_kg: 4.5,
          medical_locked: 1,
        },
      ]);

    const customers = await receptionistRepository.listCustomers({ limit: 50 }, { query });
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain("r.role_code = N'KH'");
    expect(query.mock.calls[0][0]).toContain('dbo.staff_profiles');
    expect(query.mock.calls[1][0]).toContain('OPENJSON(@0)');
    expect(query.mock.calls[1][1]).toEqual(['[12]']);
    expect(customers).toHaveLength(1);
    expect(customers[0].pets).toHaveLength(2);
    expect(customers[0].pets[0].pet_name).toBe('dami');
    expect(customers[0].pets[1].pet_name).toBe('milo');
  });

  test('receptionistRepository.findCustomerByPhone chỉ tìm tài khoản khách hàng (role KH), loại trừ BS/LT/nhân sự', async () => {
    const query = jest.fn().mockResolvedValueOnce([]);
    const result = await receptionistRepository.findCustomerByPhone('0909112334', { query });
    expect(result).toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toContain("r.role_code = N'KH'");
    expect(query.mock.calls[0][0]).toContain('dbo.staff_profiles');
  });
});
