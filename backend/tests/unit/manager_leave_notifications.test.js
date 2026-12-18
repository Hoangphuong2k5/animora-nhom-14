import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import { ManagerRepository } from '../../src/repositories/manager.repository.js';
import { resolveEmergencyLeave } from '../../src/repositories/leave-coordination.repository.js';
import { requestStaffLeave } from '../../src/repositories/staff-leave.repository.js';
import notificationRepository from '../../src/repositories/notification.repository.js';

describe('[LEAVE & SHIFT NOTIFICATIONS] Unit Tests - Thông báo cho BS & NVCS khi Quản lý duyệt/từ chối nghỉ phép & ca làm', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  test('TC-LN-01: approvePlannedLeave gửi LEAVE_APPROVED (kèm ghi chú) cho nhân sự và APPOINTMENT_REASSIGNED cho đồng nghiệp nhận ca', async () => {
    const createSpy = jest.spyOn(notificationRepository, 'createNotification').mockResolvedValue({ id: 1 });
    const mockMgr = {
      query: jest.fn(async (sql) => {
        if (sql.includes('FROM dbo.staff_profiles') && sql.includes('leave_request_id')) return [{ user_id: 40 }];
        if (sql.includes('FROM dbo.leave_requests lr')) {
          return [
            {
              leave_request_id: 77,
              staff_user_id: 40,
              staff_role: 'NVCS',
              leave_date_str: '2026-12-20',
              leave_reason_group: 'ROTATIONAL',
              blocks_booking_slots: 1,
              leave_status: 'PENDING',
            },
          ];
        }
        if (sql.includes('approved_days')) return [{ approved_days: 1, quota: 4 }];
        if (sql.includes('FROM dbo.appointment_items ai')) {
          return [
            {
              appointment_item_id: 901,
              appointment_id: 501,
              appointment_code: 'BKG-20261220-AA11',
              assigned_staff_user_id: 40,
              is_preferred_staff: 0,
              item_start_time: '09:00:00',
              item_end_time: '10:00:00',
            },
          ];
        }
        if (sql.includes('FROM dbo.staff_profiles sp')) {
          return [{ user_id: 41, full_name: 'Nguyễn Văn Tuấn Anh', staff_role: 'NVCS' }];
        }
        if (sql.includes('DELETE FROM dbo.extra_shifts')) return [{ affected: 0 }];
        return [];
      }),
    };
    const mockDataSource = { transaction: jest.fn(async (cb) => cb(mockMgr)) };

    const repo = new ManagerRepository(mockDataSource);
    jest.spyOn(repo, 'writeAuditLog').mockResolvedValue({ audit_log_id: 1 });

    const res = await repo.approvePlannedLeave(77, 43, 'Sắp xếp ca hợp lý');
    expect(res.success).toBe(true);
    expect(res.reallocatedCount).toBe(1);

    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(createSpy.mock.calls[0][0]).toMatchObject({
      recipient_user_id: 40,
      severity: 'INFO',
      notification_type: 'LEAVE_APPROVED',
      reference_type: 'LEAVE_REQUEST',
      reference_id: '77',
    });
    expect(createSpy.mock.calls[0][0].content).toContain('20/12/2026');
    expect(createSpy.mock.calls[0][0].content).toContain('Ghi chú: Sắp xếp ca hợp lý');

    expect(createSpy.mock.calls[1][0]).toMatchObject({
      recipient_user_id: 41,
      notification_type: 'APPOINTMENT_REASSIGNED',
      reference_type: 'APPOINTMENT',
      reference_id: '501',
    });
  });

  test('TC-LN-02: rejectPlannedLeave gửi LEAVE_REJECTED (severity WARNING) cho BS/NVCS kèm ngày nghỉ và lý do từ chối', async () => {
    const createSpy = jest.spyOn(notificationRepository, 'createNotification').mockResolvedValue({ id: 2 });
    const mockMgr = {
      query: jest.fn(async (sql) => {
        if (sql.includes("SET leave_status = N'REJECTED'")) return [{ affected: 1 }];
        if (sql.includes('SELECT staff_user_id')) {
          return [{ staff_user_id: 40, leave_date_str: '2026-12-18' }];
        }
        return [];
      }),
    };
    const mockDataSource = { transaction: jest.fn(async (cb) => cb(mockMgr)) };

    const repo = new ManagerRepository(mockDataSource);
    jest.spyOn(repo, 'writeAuditLog').mockResolvedValue({ audit_log_id: 2 });

    const affected = await repo.rejectPlannedLeave(7, 43, 'Cuối tuần thiếu nhân sự Spa');
    expect(affected).toBe(true);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy.mock.calls[0][0]).toMatchObject({
      recipient_user_id: 40,
      severity: 'WARNING',
      notification_type: 'LEAVE_REJECTED',
      title: 'Đơn xin nghỉ phép bị từ chối',
      reference_type: 'LEAVE_REQUEST',
      reference_id: '7',
    });
    expect(createSpy.mock.calls[0][0].content).toContain('18/12/2026');
    expect(createSpy.mock.calls[0][0].content).toContain('Cuối tuần thiếu nhân sự Spa');
  });

  test('TC-LN-03: createEmergencyLeaveAggregate gửi LEAVE_APPROVED cho nhân sự nghỉ và APPOINTMENT_REASSIGNED cho peer nhận tự động', async () => {
    const createSpy = jest.spyOn(notificationRepository, 'createNotification').mockResolvedValue({ id: 3 });
    jest.spyOn(notificationRepository, 'notifyOperationalRoles').mockResolvedValue([]);

    const mockMgr = {
      query: jest.fn(async (sql) => {
        if (sql.includes('approved_days')) return [{ approved_days: 0, quota: 4 }];
        if (sql.includes('FROM dbo.leave_requests') && !sql.includes('staff_profiles') && sql.includes('PENDING')) return [];
        if (sql.includes('INSERT INTO dbo.leave_requests')) return [{ leave_request_id: 88 }];
        if (sql.includes('DELETE FROM dbo.extra_shifts')) return [{ affected: 0 }];
        if (sql.includes('FROM dbo.appointment_items ai')) {
          return [
            {
              appointment_item_id: 910,
              appointment_id: 610,
              assigned_staff_user_id: 37,
              is_preferred_staff: 0,
              line_final_amount: 150000,
              item_start_time: '14:00:00',
              item_end_time: '14:30:00',
              customer_id: 1,
              appointment_code: 'BKG-20261219-EE11',
              customer_name: 'Khách A',
              customer_phone: '0901111222',
              pet_name: 'Gấu',
              service_name: 'Khám tổng quát',
            },
          ];
        }
        if (sql.includes('FROM dbo.staff_profiles sp')) {
          return [{ user_id: 38, full_name: 'BS Phạm Gia Khiêm', staff_role: 'BS' }];
        }
        if (sql.includes('INSERT INTO dbo.emergency_leave_reassignments')) return [{ reassignment_id: 301 }];
        return [];
      }),
    };
    const mockDataSource = { transaction: jest.fn(async (cb) => cb(mockMgr)) };

    const repo = new ManagerRepository(mockDataSource);
    jest.spyOn(repo, 'writeAuditLog').mockResolvedValue({ audit_log_id: 3 });

    const res = await repo.createEmergencyLeaveAggregate({
      staffUserId: 37,
      staffRole: 'BS',
      leaveDate: '2026-12-19',
      leaveReasonGroup: 'EMERGENCY',
      reasonDetail: 'Ốm sốt đột xuất',
      isOverQuotaUnpaid: false,
      blocksBookingSlots: true,
      createdByUserId: 43,
    });

    expect(res.leaveRequestId).toBe(88);
    expect(createSpy).toHaveBeenCalledTimes(2);
    expect(createSpy.mock.calls[0][0]).toMatchObject({
      recipient_user_id: 37,
      severity: 'WARNING',
      notification_type: 'LEAVE_APPROVED',
      reference_type: 'LEAVE_REQUEST',
      reference_id: '88',
    });
    expect(createSpy.mock.calls[1][0]).toMatchObject({
      recipient_user_id: 38,
      notification_type: 'APPOINTMENT_REASSIGNED',
      reference_type: 'APPOINTMENT',
      reference_id: '610',
    });
  });

  test('TC-LN-04: createExtraShift & deleteExtraShift gửi thông báo ca bổ sung / hủy ca cho nhân sự', async () => {
    const createSpy = jest.spyOn(notificationRepository, 'createNotification').mockResolvedValue({ id: 4 });
    const mockMgr = {
      query: jest.fn(async (sql) => {
        if (sql.includes('occupied') || sql.includes('OVERLAPS')) return [];
        if (sql.includes('INSERT INTO dbo.extra_shifts')) return [{ extra_shift_id: 55 }];
        if (sql.includes('SELECT extra_shift_id')) {
          return [{ extra_shift_id: 55, staff_user_id: 40, work_date: '2026-12-21', start_time: '17:30', end_time: '19:30' }];
        }
        if (sql.includes('DELETE FROM dbo.extra_shifts')) return [{ affected: 1 }];
        return [];
      }),
    };
    const mockDataSource = { transaction: jest.fn(async (cb) => cb(mockMgr)) };

    const repo = new ManagerRepository(mockDataSource);
    jest.spyOn(repo, 'writeAuditLog').mockResolvedValue({ audit_log_id: 4 });

    await repo.createExtraShift({
      staffUserId: 40,
      workDate: '2026-12-21',
      startTime: '17:30:00',
      endTime: '19:30:00',
      shiftKind: 'EXTRA_SHIFT',
      reason: 'Tăng cường cuối tuần',
      createdByUserId: 43,
    });
    expect(createSpy.mock.calls[0][0]).toMatchObject({
      recipient_user_id: 40,
      notification_type: 'EXTRA_SHIFT_ASSIGNED',
      reference_type: 'EXTRA_SHIFT',
      reference_id: '55',
    });

    await repo.deleteExtraShift(55, 43, mockMgr);
    expect(createSpy.mock.calls[1][0]).toMatchObject({
      recipient_user_id: 40,
      severity: 'WARNING',
      notification_type: 'SHIFT_REMOVED',
      reference_type: 'EXTRA_SHIFT',
      reference_id: '55',
    });
  });

  test('TC-LN-05: resolveEmergencyLeave PA1_REPLACE_STAFF thông báo APPOINTMENT_REASSIGNED cho nhân sự thay thế', async () => {
    jest.spyOn(notificationRepository, 'notifyCustomerSafe').mockResolvedValue(null);
    jest.spyOn(notificationRepository, 'createAuditLog').mockResolvedValue({ audit_log_id: 5 });
    const createSpy = jest.spyOn(notificationRepository, 'createNotification').mockResolvedValue({ id: 5 });

    const mockMgr = {
      query: jest.fn(async (sql) => {
        if (sql.includes('SELECT appointment_id FROM dbo.emergency_leave_reassignments')) return [{ appointment_id: 700 }];
        if (sql.includes('SELECT appointment_id, appointment_status FROM dbo.appointments')) {
          return [{ appointment_id: 700, appointment_status: 'NEEDS_REASSIGNMENT' }];
        }
        if (sql.includes('FROM dbo.emergency_leave_reassignments r')) {
          return [
            {
              reassignment_id: 12,
              appointment_id: 700,
              appointment_item_id: 701,
              customer_id: 1,
              appointment_code: 'BKG-20261229-XYZ',
              appointment_status: 'NEEDS_REASSIGNMENT',
              resolution_option: 'PENDING_DECISION',
              checked_in_at: null,
              date: '2026-12-29',
              item_start: '09:00:00',
              item_end: '10:00:00',
              required_role: 'NVCS',
              original_staff_user_id: 40,
              final_total_amount: 200000,
              paid_amount: 0,
              refunded_amount: 0,
              line_final_amount: 200000,
              adjusted_base_price: 180000,
              base_price_snapshot: 180000,
              preferred_staff_surcharge: 20000,
              is_preferred_staff: 1,
              is_preferred_surcharge_waived: 0,
            },
          ];
        }
        if (sql.includes('leave.emergency_compensation_pct')) return [{ amount: 15 }];
        if (sql.includes('FROM dbo.staff_profiles sp')) {
          return [{ user_id: 41, full_name: 'Nguyễn Văn Tuấn Anh', staff_role: 'NVCS' }];
        }
        if (sql.includes('COALESCE(SUM(CASE WHEN payment_tx_status')) return [{ pending: 0 }];
        return [];
      }),
    };

    await resolveEmergencyLeave(mockMgr, {
      reassignmentId: 12,
      resolutionOption: 'PA1_REPLACE_STAFF',
      replacementStaffId: 41,
      qlUserId: 43,
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy.mock.calls[0][0]).toMatchObject({
      recipient_user_id: 41,
      notification_type: 'APPOINTMENT_REASSIGNED',
      reference_type: 'APPOINTMENT',
      reference_id: '700',
    });
  });

  test('TC-LN-06: requestStaffLeave ghi rõ tên BS/NVCS/LT trong thông báo gửi Quản lý', async () => {
    const notifyOpSpy = jest.spyOn(notificationRepository, 'notifyOperationalRoles').mockResolvedValue([]);
    jest.spyOn(notificationRepository, 'createAuditLog').mockResolvedValue({ audit_log_id: 6 });

    const makeDs = (staffRole, fullName) => ({
      transaction: jest.fn(async (cb) =>
        cb({
          query: jest.fn(async (sql) => {
            if (sql.includes('SELECT sp.staff_role')) return [{ staff_role: staffRole, full_name: fullName }];
            if (sql.includes('AS days_until_leave')) {
              return [{ days_until_leave: 5, week_start: '2026-12-14', lead_days: 2, quota: 4 }];
            }
            if (sql.includes('AS same_day')) return [{ total: 0, same_day: 0 }];
            if (sql.includes('INSERT dbo.leave_requests')) return [{ leave_request_id: 999 }];
            return [];
          }),
        })
      ),
    });

    await requestStaffLeave(makeDs('NVCS', 'Phan Thị Đình Thùy'), null, {
      staffUserId: 40,
      role: 'NVCS',
      leaveDate: '2026-12-22',
      reason: 'Việc gia đình',
      group: 'ROTATIONAL',
    });
    expect(notifyOpSpy.mock.calls[0][1].content).toContain('NVCS. Phan Thị Đình Thùy');
    expect(notifyOpSpy.mock.calls[0][1].content).toContain('22/12/2026');

    await requestStaffLeave(makeDs('BS', 'Phạm Gia Khiêm'), null, {
      staffUserId: 37,
      role: 'BS',
      leaveDate: '2026-12-23',
      reason: 'Khám sức khỏe',
      group: 'SICK',
    });
    expect(notifyOpSpy.mock.calls[1][1].content).toContain('BS. Phạm Gia Khiêm');

    await requestStaffLeave(makeDs('LT', 'Phạm Thu Hà'), null, {
      staffUserId: 42,
      role: 'LT',
      leaveDate: '2026-12-24',
      reason: 'Việc riêng',
      group: 'ROTATIONAL',
    });
    expect(notifyOpSpy.mock.calls[2][1].content).toContain('Lễ tân Phạm Thu Hà');
  });
});
