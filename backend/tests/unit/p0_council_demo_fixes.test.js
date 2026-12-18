import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import authService from '../../src/services/auth.service.js';
import authRepository from '../../src/repositories/auth.repository.js';
import { BookingRepository } from '../../src/repositories/booking.repository.js';
import { DoctorRepository } from '../../src/repositories/doctor.repository.js';
import { ManagerRepository } from '../../src/repositories/manager.repository.js';
import notificationRepository from '../../src/repositories/notification.repository.js';
import { ROLES } from '../../src/utils/constants.js';

const sampleTestCredential = process.env.TEST_P0_CREDENTIAL || crypto.randomUUID();

describe('[COUNCIL P0/P1 FIXES] Unit Tests - Kiểm chứng 3 bản vá bảo vệ Demo Hội đồng', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  test('TC-P0-01: ManagerRepository.createEmergencyLeaveAggregate() không còn lỗi ReferenceError peers khi xử lý ca ảnh hưởng', async () => {
    const queries = [];
    const mockMgr = {
      query: jest.fn(async (sql) => {
        queries.push(sql);
        if (sql.includes('approved_days')) {
          return [{ approved_days: 1, quota: 4 }];
        }
        if (sql.includes('FROM dbo.leave_requests') && sql.includes('PENDING')) {
          return [];
        }
        if (sql.includes('INSERT INTO dbo.leave_requests')) {
          return [{ leave_request_id: 901 }];
        }
        if (sql.includes('DELETE FROM dbo.extra_shifts')) {
          return [{ affected: 0 }];
        }
        if (sql.includes('FROM dbo.appointment_items ai')) {
          return [
            {
              appointment_item_id: 501,
              appointment_id: 301,
              assigned_staff_user_id: 3,
              is_preferred_staff: true,
              line_final_amount: 330000,
              item_start_time: '09:00:00',
              item_end_time: '09:30:00',
              customer_id: 21,
              appointment_code: 'DL-2026-9999',
              customer_name: 'Khách Demo',
              customer_phone: '0901234567',
              pet_name: 'Mây Mây',
              service_name: 'Khám tổng quát',
            },
          ];
        }
        if (sql.includes('INSERT INTO dbo.emergency_leave_reassignments')) {
          return [{ reassignment_id: 701 }];
        }
        return [];
      }),
    };

    const mockDataSource = {
      transaction: jest.fn(async (cb) => await cb(mockMgr)),
    };

    jest.spyOn(notificationRepository, 'notifyOperationalRoles').mockResolvedValue([]);

    const repo = new ManagerRepository(mockDataSource);
    const result = await repo.createEmergencyLeaveAggregate({
      staffUserId: 3,
      staffRole: 'BS',
      leaveDate: '2026-12-16',
      leaveReasonGroup: 'EMERGENCY',
      reasonDetail: 'Bác sĩ sốt cao đột xuất (xác minh video call)',
      isOverQuotaUnpaid: false,
      blocksBookingSlots: true,
      createdByUserId: 2,
    });

    expect(result.leaveRequestId).toBe(901);
    expect(result.affectedCount).toBe(1);
    expect(result.needsCoordination).toHaveLength(1);
    expect(result.reassignments[0].resolutionOption).toBe('PENDING_DECISION');
    expect(queries.some((q) => q.includes('INSERT INTO dbo.emergency_leave_reassignments'))).toBe(true);
  });

  test('TC-P0-02A: authService.login() tự mở khóa tài khoản khi khóa tạm thời (locked_until) đã quá hạn', async () => {
    const passwordHash = await bcrypt.hash(sampleTestCredential, 4);
    const expiredLockedUser = {
      id: 99,
      user_id: 99,
      user_code: 'USR-EXP-LOCK',
      full_name: 'Khách Hết Hạn Khóa Tạm',
      email: 'temp.locked@animora.vn',
      phone: '0909000999',
      role: ROLES.KH,
      role_code: ROLES.KH,
      status: 'LOCKED',
      account_status: 'LOCKED',
      failed_login_attempts: 5,
      locked_until: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      password_hash: passwordHash,
      customer_id: 99,
      is_postpaid_locked: false,
    };

    jest.spyOn(authRepository, 'findByEmail').mockResolvedValue(expiredLockedUser);
    const unlockSpy = jest.spyOn(authRepository, 'unlockExpiredTemporaryLock').mockResolvedValue({});
    jest.spyOn(authRepository, 'updateLastLogin').mockResolvedValue({});
    jest.spyOn(authRepository, 'createSession').mockResolvedValue({});

    const result = await authService.login({
      email: 'temp.locked@animora.vn',
      password: sampleTestCredential,
    });

    expect(unlockSpy).toHaveBeenCalledWith(99);
    expect(result.user.email).toBe('temp.locked@animora.vn');
    expect(result.tokens).toHaveProperty('accessToken');
  });

  test('TC-P0-02B: authService.login() vẫn chặn 403 ACCOUNT_LOCKED khi khóa tạm còn hạn hoặc Admin khóa vĩnh viễn', async () => {
    const passwordHash = await bcrypt.hash(sampleTestCredential, 4);

    // Case 1: Khóa tạm còn 15 phút
    jest.spyOn(authRepository, 'findByEmail').mockResolvedValueOnce({
      id: 100,
      user_id: 100,
      email: 'still.locked@animora.vn',
      role_code: ROLES.KH,
      account_status: 'LOCKED',
      locked_until: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      password_hash: passwordHash,
    });
    const unlockSpy = jest.spyOn(authRepository, 'unlockExpiredTemporaryLock').mockResolvedValue({});

    await expect(
      authService.login({ email: 'still.locked@animora.vn', password: sampleTestCredential })
    ).rejects.toMatchObject({ statusCode: 403, errorCode: 'ACCOUNT_LOCKED' });
    expect(unlockSpy).not.toHaveBeenCalled();

    // Case 2: Admin khóa thủ công (locked_until = null)
    jest.spyOn(authRepository, 'findByEmail').mockResolvedValueOnce({
      id: 101,
      user_id: 101,
      email: 'admin.locked@animora.vn',
      role_code: ROLES.KH,
      account_status: 'LOCKED',
      locked_until: null,
      password_hash: passwordHash,
    });

    await expect(
      authService.login({ email: 'admin.locked@animora.vn', password: sampleTestCredential })
    ).rejects.toMatchObject({ statusCode: 403, errorCode: 'ACCOUNT_LOCKED' });
    expect(unlockSpy).not.toHaveBeenCalled();
  });

  test('TC-P0-03: BookingRepository.getServicePriceAndTier() dùng đúng điều kiện biên [min, max) cho cả 4 loài chuẩn', async () => {
    const capturedQueries = [];
    const mockDataSource = {
      query: jest.fn(async (sql, params) => {
        capturedQueries.push({ sql, params });
        if (sql.includes('FROM dbo.services')) {
          return [{
            service_id: 2,
            service_code: 'SV-TAM',
            service_name: 'Tắm & Vệ sinh',
            service_kind: 'CARE',
            is_weight_based: true,
            duration_minutes: 45,
          }];
        }
        if (sql.includes('FROM dbo.weight_tiers')) {
          return [{
            weight_tier_id: 2,
            tier_name: 'Trung bình (5-15kg)',
            min_weight_kg: 5.0,
            max_weight_kg: 15.0,
          }];
        }
        if (sql.includes('FROM dbo.service_prices')) {
          return [{ price: 250000 }];
        }
        return [];
      }),
    };

    const repo = new BookingRepository(mockDataSource);
    const res = await repo.getServicePriceAndTier(2, 1, 5.0);

    const tierQuery = capturedQueries.find((q) => q.sql.includes('FROM dbo.weight_tiers'));
    expect(tierQuery).toBeDefined();
    expect(tierQuery.sql).toContain('@1 >= min_weight_kg');
    expect(tierQuery.sql).toContain('@1 < max_weight_kg OR max_weight_kg IS NULL');
    expect(tierQuery.params).toEqual([1, 5.0]);
    expect(res.booked_weight_tier_id).toBe(2);
    expect(res.base_price_snapshot).toBe(250000);
  });

  test('TC-P0-04: DoctorRepository.findPetAuditLogs() truy vấn đúng cột al.action_type AS action (tránh lỗi SQL 500 trên /expert/health-records)', async () => {
    let capturedSql = '';
    const mockDataSource = {
      query: jest.fn(async (sql) => {
        capturedSql = sql;
        return [];
      }),
    };

    const repo = new DoctorRepository(mockDataSource);
    await repo.findPetAuditLogs(1, 20);

    expect(capturedSql).toContain('al.action_type AS action');
    expect(capturedSql).not.toMatch(/al\.action\s*,/);
  });
});
