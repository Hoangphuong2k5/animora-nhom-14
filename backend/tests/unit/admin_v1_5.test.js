// Author: ToanNgoDev & Animora Team (Group 14)
import { jest } from '@jest/globals';
import { AdminService } from '../../src/services/admin.service.js';

describe('Admin Service Unit Tests (Animora v1.5 Specification)', () => {
  let mockRepo;
  let service;

  beforeEach(() => {
    mockRepo = {
      findRoleByCode: jest.fn(),
      findRoleById: jest.fn(),
      findUserByEmail: jest.fn(),
      findUserByPhone: jest.fn(),
      findUsers: jest.fn(),
      findUserById: jest.fn(),
      createUserWithProfile: jest.fn(),
      updateUser: jest.fn(),
      updateUserStatus: jest.fn(),
      insertAuditLog: jest.fn(),
      findAuditLogs: jest.fn(),
      findAuditLogById: jest.fn(),
      findAllSettings: jest.fn(),
      findSettingByKey: jest.fn(),
      upsertSetting: jest.fn(),
      runTransaction: jest.fn(async (cb) => await cb({})),
    };
    service = new AdminService(mockRepo);
  });

  // ==========================================
  // MODULE 1: USER MANAGEMENT (7 ROLES)
  // ==========================================
  describe('Module 1: User Management (7 Roles & Profile Mapping)', () => {
    test('TC-1: getUsers() trả về danh sách người dùng kèm phân trang và tổng số', async () => {
      mockRepo.findUsers.mockResolvedValue({
        total: 2,
        users: [
          { user_id: 1, full_name: 'Admin Tổng', role_code: 'AD' },
          { user_id: 2, full_name: 'Bác Sĩ An', role_code: 'BS' },
        ],
        limit: 10,
        offset: 0,
      });

      const res = await service.getUsers({ limit: 10, offset: 0 });
      expect(res.total).toBe(2);
      expect(res.users).toHaveLength(2);
      expect(mockRepo.findUsers).toHaveBeenCalledWith({
        roleId: undefined,
        accountStatus: undefined,
        search: undefined,
        limit: 10,
        offset: 0,
      });
    });

    test('TC-2: getUserById() trả về thông tin chi tiết 360 độ kèm profile tương ứng', async () => {
      mockRepo.findUserById.mockResolvedValue({
        user_id: 10,
        full_name: 'BS. Nguyễn Văn A',
        role_code: 'BS',
        staff_id: 1,
        staff_code: 'BS-01',
        specialization: 'Phẫu thuật ngoại khoa',
      });

      const res = await service.getUserById(10);
      expect(res.user_id).toBe(10);
      expect(res.staff_code).toBe('BS-01');
    });

    test('TC-3: getUserById() ném lỗi 404 khi không tìm thấy user', async () => {
      mockRepo.findUserById.mockResolvedValue(null);

      await expect(service.getUserById(999)).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-4: createUser() ném lỗi 409 khi email đã tồn tại', async () => {
      mockRepo.findUserByEmail.mockResolvedValue({ user_id: 1, email: 'duplicate@animora.vn' });

      await expect(
        service.createUser(
          {
            fullName: 'Người Dùng Mới',
            email: 'duplicate@animora.vn',
            phoneNumber: '0987654321',
            password: 'Password123!',
            roleCode: 'BS',
          },
          1
        )
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    test('TC-5: createUser() ném lỗi 409 khi số điện thoại đã tồn tại', async () => {
      mockRepo.findUserByEmail.mockResolvedValue(null);
      mockRepo.findUserByPhone.mockResolvedValue({ user_id: 2, phone_number: '0987654321' });

      await expect(
        service.createUser(
          {
            fullName: 'Người Dùng Mới',
            email: 'unique@animora.vn',
            phoneNumber: '0987654321',
            password: 'Password123!',
            roleCode: 'BS',
          },
          1
        )
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    test('TC-6: createUser() ném lỗi 400 khi roleCode không tồn tại trong hệ thống', async () => {
      mockRepo.findUserByEmail.mockResolvedValue(null);
      mockRepo.findUserByPhone.mockResolvedValue(null);
      mockRepo.findRoleByCode.mockResolvedValue(null);

      await expect(
        service.createUser(
          {
            fullName: 'Người Dùng Mới',
            email: 'unique@animora.vn',
            phoneNumber: '0987654321',
            password: 'Password123!',
            roleCode: 'INVALID_ROLE',
          },
          1
        )
      ).rejects.toMatchObject({
        statusCode: 400,
      });
    });

    test('TC-7: createUser() tạo thành công BS kèm staff_profile và ghi HR_ADMIN audit log', async () => {
      mockRepo.findUserByEmail.mockResolvedValue(null);
      mockRepo.findUserByPhone.mockResolvedValue(null);
      mockRepo.findRoleByCode.mockResolvedValue({ role_id: 2, role_code: 'BS', role_name: 'Bác sĩ' });
      mockRepo.createUserWithProfile.mockResolvedValue({
        userId: 15,
        userCode: 'USR-20261125-1111',
        profile: { type: 'staff', data: { staff_id: 5, staff_code: 'BS-123456' } },
      });
      mockRepo.findUserById.mockResolvedValue({
        user_id: 15,
        full_name: 'Bác sĩ Minh',
        role_code: 'BS',
        staff_code: 'BS-123456',
      });

      const res = await service.createUser(
        {
          fullName: 'Bác sĩ Minh',
          email: 'bsminh@animora.vn',
          phoneNumber: '0912345678',
          password: 'Password123!',
          roleCode: 'BS',
          specialization: 'Chuyên khoa mắt thú cưng',
          currentSalary: 20000000,
        },
        1
      );

      expect(res.user_id).toBe(15);
      expect(mockRepo.createUserWithProfile).toHaveBeenCalled();
      expect(mockRepo.insertAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          auditGroup: 'HR_ADMIN',
          actionType: 'CREATE_USER',
          entityName: 'dbo.users',
          entityId: 15,
        }),
        expect.anything()
      );
    });

    test('TC-8: createUser() tạo thành công nhà cung cấp SUP kèm profile trong dbo.suppliers', async () => {
      mockRepo.findUserByEmail.mockResolvedValue(null);
      mockRepo.findUserByPhone.mockResolvedValue(null);
      mockRepo.findRoleByCode.mockResolvedValue({ role_id: 7, role_code: 'SUP', role_name: 'Nhà cung cấp' });
      mockRepo.createUserWithProfile.mockResolvedValue({
        userId: 16,
        userCode: 'USR-20261125-2222',
        profile: { type: 'supplier', data: { supplier_id: 3, supplier_code: 'SUP-123456' } },
      });
      mockRepo.findUserById.mockResolvedValue({
        user_id: 16,
        full_name: 'Công ty Dược Thú Y Pharma',
        role_code: 'SUP',
        supplier_code: 'SUP-123456',
      });

      const res = await service.createUser(
        {
          fullName: 'Công ty Dược Thú Y Pharma',
          email: 'pharma@animora.vn',
          phoneNumber: '0909123456',
          password: 'Password123!',
          roleCode: 'SUP',
          supplierName: 'Công ty Dược Thú Y Pharma',
        },
        1
      );

      expect(res.user_id).toBe(16);
      expect(res.supplier_code).toBe('SUP-123456');
    });

    test('TC-9: createUser() tạo thành công khách hàng KH kèm profile trong dbo.customers', async () => {
      mockRepo.findUserByEmail.mockResolvedValue(null);
      mockRepo.findUserByPhone.mockResolvedValue(null);
      mockRepo.findRoleByCode.mockResolvedValue({ role_id: 1, role_code: 'KH', role_name: 'Khách hàng' });
      mockRepo.createUserWithProfile.mockResolvedValue({
        userId: 17,
        userCode: 'USR-20261125-3333',
        profile: { type: 'customer', data: { customer_id: 10 } },
      });
      mockRepo.findUserById.mockResolvedValue({
        user_id: 17,
        full_name: 'Khách Hàng Thân Thiết',
        role_code: 'KH',
      });

      const res = await service.createUser(
        {
          fullName: 'Khách Hàng Thân Thiết',
          email: 'khachhang@animora.vn',
          phoneNumber: '0977889900',
          password: 'Password123!',
          roleCode: 'KH',
        },
        1
      );

      expect(res.user_id).toBe(17);
      expect(mockRepo.createUserWithProfile).toHaveBeenCalled();
    });

    test('TC-10: updateUser() ném lỗi 404 khi không tìm thấy user cần sửa', async () => {
      mockRepo.findUserById.mockResolvedValue(null);

      await expect(
        service.updateUser(999, { fullName: 'Tên Mới' }, 1)
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-11: updateUser() ném lỗi 409 khi email mới đã bị user khác sử dụng', async () => {
      mockRepo.findUserById.mockResolvedValue({ user_id: 10, email: 'old@animora.vn' });
      mockRepo.findUserByEmail.mockResolvedValue({ user_id: 20, email: 'taken@animora.vn' });

      await expect(
        service.updateUser(10, { email: 'taken@animora.vn' }, 1)
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    test('TC-12: updateUser() cập nhật thành công và ghi nhận HR_ADMIN audit log', async () => {
      mockRepo.findUserById.mockResolvedValueOnce({
        user_id: 10,
        full_name: 'Tên Cũ',
        email: 'old@animora.vn',
        phone_number: '0911111111',
        role_code: 'LT',
      });
      mockRepo.updateUser.mockResolvedValue({
        user_id: 10,
        full_name: 'Tên Mới',
        email: 'old@animora.vn',
        phone_number: '0911111111',
        role_code: 'LT',
      });

      const res = await service.updateUser(10, { fullName: 'Tên Mới' }, 1);
      expect(res.full_name).toBe('Tên Mới');
      expect(mockRepo.insertAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          auditGroup: 'HR_ADMIN',
          actionType: 'UPDATE_USER',
          entityId: 10,
        }),
        expect.anything()
      );
    });

    test('TC-13: updateUserStatus() CHẶN CỨNG khi Admin tự khóa chính mình (targetUserId === currentUserId)', async () => {
      await expect(
        service.updateUserStatus(1, { accountStatus: 'LOCKED', reason: 'Tự khóa' }, 1)
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('không được phép tự khóa'),
      });
    });

    test('TC-14: updateUserStatus() ném lỗi 404 khi không tìm thấy target user', async () => {
      mockRepo.findUserById.mockResolvedValue(null);

      await expect(
        service.updateUserStatus(999, { accountStatus: 'LOCKED', reason: 'Khóa vi phạm' }, 1)
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-15: updateUserStatus() ném lỗi 400 khi tài khoản đã ở sẵn trạng thái yêu cầu', async () => {
      mockRepo.findUserById.mockResolvedValue({ user_id: 20, account_status: 'LOCKED' });

      await expect(
        service.updateUserStatus(20, { accountStatus: 'LOCKED', reason: 'Khóa lại' }, 1)
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('hiện đã ở trạng thái LOCKED'),
      });
    });

    test('TC-16: updateUserStatus() khóa tài khoản thành công và ghi chép lý do vào audit log', async () => {
      mockRepo.findUserById.mockResolvedValueOnce({ user_id: 20, account_status: 'ACTIVE' });
      mockRepo.updateUserStatus.mockResolvedValue({ user_id: 20, account_status: 'LOCKED' });

      const res = await service.updateUserStatus(
        20,
        { accountStatus: 'LOCKED', reason: 'Vi phạm chính sách bảo mật' },
        1
      );

      expect(res.account_status).toBe('LOCKED');
      expect(mockRepo.insertAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          auditGroup: 'HR_ADMIN',
          actionType: 'USER_STATUS_CHANGE',
          entityId: 20,
          reason: 'Vi phạm chính sách bảo mật',
        }),
        expect.anything()
      );
    });
  });

  // ==========================================
  // MODULE 2: SYSTEM AUDIT LOGS (APPEND-ONLY)
  // ==========================================
  describe('Module 2: System Audit Logs (Append-only & Filtering)', () => {
    test('TC-17: getAuditLogs() trả về danh sách nhật ký kiểm toán theo bộ lọc', async () => {
      mockRepo.findAuditLogs.mockResolvedValue({
        total: 1,
        logs: [
          {
            audit_log_id: 100,
            audit_group: 'HR_ADMIN',
            action_type: 'USER_STATUS_CHANGE',
            entity_name: 'dbo.users',
            entity_id: '20',
            reason: 'Vi phạm chính sách',
          },
        ],
        limit: 50,
        offset: 0,
      });

      const res = await service.getAuditLogs({ auditGroup: 'HR_ADMIN' });
      expect(res.total).toBe(1);
      expect(res.logs[0].audit_group).toBe('HR_ADMIN');
    });

    test('TC-18: getAuditLogById() trả về chi tiết bản ghi audit log', async () => {
      mockRepo.findAuditLogById.mockResolvedValue({
        audit_log_id: 100,
        audit_group: 'BOOKING_POS',
        action_type: 'CHECK_IN_PET_WEIGHED',
        entity_name: 'dbo.appointments',
        entity_id: '12',
      });

      const res = await service.getAuditLogById(100);
      expect(res.audit_log_id).toBe(100);
      expect(res.action_type).toBe('CHECK_IN_PET_WEIGHED');
    });

    test('TC-19: getAuditLogById() ném lỗi 404 khi không tìm thấy log', async () => {
      mockRepo.findAuditLogById.mockResolvedValue(null);

      await expect(service.getAuditLogById(9999)).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  // ==========================================
  // MODULE 3: SYSTEM SETTINGS
  // ==========================================
  describe('Module 3: System Settings Management', () => {
    test('TC-20: getSettings() trả về tất cả các tham số hệ thống', async () => {
      mockRepo.findAllSettings.mockResolvedValue([
        { setting_key: 'SURCHARGE_DESIGNATED_DOCTOR_PERCENT', setting_value: '10' },
        { setting_key: 'DISCOUNT_EMERGENCY_REASSIGNMENT_PERCENT', setting_value: '15' },
      ]);

      const res = await service.getSettings();
      expect(res).toHaveLength(2);
      expect(res[0].setting_key).toBe('SURCHARGE_DESIGNATED_DOCTOR_PERCENT');
    });

    test('TC-21: getSettingByKey() trả về cấu hình theo key hoặc ném 404', async () => {
      mockRepo.findSettingByKey.mockResolvedValueOnce({
        setting_key: 'PAYMENT_HOLD_TIME_MINUTES',
        setting_value: '10',
      });
      const setting = await service.getSettingByKey('PAYMENT_HOLD_TIME_MINUTES');
      expect(setting.setting_value).toBe('10');

      mockRepo.findSettingByKey.mockResolvedValueOnce(null);
      await expect(service.getSettingByKey('NON_EXISTENT_KEY')).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-22: updateSetting() cập nhật giá trị tham số cấu hình và ghi HR_ADMIN audit log', async () => {
      mockRepo.findSettingByKey.mockResolvedValueOnce({
        setting_key: 'MONTHLY_STAFF_LEAVE_QUOTA',
        setting_value: '4',
      });
      mockRepo.upsertSetting.mockResolvedValue({
        setting_key: 'MONTHLY_STAFF_LEAVE_QUOTA',
        setting_value: '5',
        description: 'Tăng hạn mức ngày nghỉ lên 5 ngày/tháng',
      });

      const res = await service.updateSetting(
        'MONTHLY_STAFF_LEAVE_QUOTA',
        { settingValue: '5', description: 'Tăng hạn mức ngày nghỉ lên 5 ngày/tháng' },
        1
      );

      expect(res.setting_value).toBe('5');
      expect(mockRepo.insertAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          auditGroup: 'HR_ADMIN',
          actionType: 'UPDATE_SYSTEM_SETTING',
          entityName: 'dbo.system_settings',
          entityId: 'MONTHLY_STAFF_LEAVE_QUOTA',
        }),
        expect.anything()
      );
    });
  });
});
