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

  // ==========================================
  // MODULE 4: SECURITY GUARDS, RESET PASSWORD & BATCH SETTINGS (ROLE AD SYNC)
  // ==========================================
  describe('Module 4: Security Guards, Reset Password & Batch Settings', () => {
    beforeEach(() => {
      mockRepo.countActiveAdmins = jest.fn().mockResolvedValue(2);
      mockRepo.countActiveStaffAppointments = jest.fn().mockResolvedValue(0);
      mockRepo.countOpenSupplierPos = jest.fn().mockResolvedValue(0);
      mockRepo.updateUserPasswordAndRevokeSessions = jest.fn();
      mockRepo.findFutureScheduleConflicts = jest.fn().mockResolvedValue([]);
    });

    test('TC-23: updateUser() chặn Admin tự thay đổi vai trò của chính mình (400)', async () => {
      mockRepo.findUserById.mockResolvedValue({ user_id: 1, role_code: 'AD', full_name: 'Admin' });
      await expect(
        service.updateUser(1, { roleCode: 'QL', reason: 'Tự hạ quyền' }, 1)
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test('TC-24: updateUser() chặn leo thang KH/SUP lên nội bộ và chặn nâng trực tiếp lên AD (403)', async () => {
      mockRepo.findUserById.mockResolvedValueOnce({ user_id: 25, role_code: 'KH' });
      await expect(
        service.updateUser(25, { roleCode: 'BS', reason: 'Thử nâng quyền KH lên BS' }, 1)
      ).rejects.toMatchObject({ statusCode: 403 });

      mockRepo.findUserById.mockResolvedValueOnce({ user_id: 26, role_code: 'QL' });
      await expect(
        service.updateUser(26, { roleCode: 'AD', reason: 'Thử nâng quyền QL lên AD' }, 1)
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    test('TC-25: updateUser() chặn đổi vai trò BS đang có lịch hiệu lực hoặc SUP có PO mở (409)', async () => {
      mockRepo.findUserById.mockResolvedValueOnce({ user_id: 37, role_code: 'BS' });
      mockRepo.countActiveStaffAppointments.mockResolvedValueOnce(2);
      await expect(
        service.updateUser(37, { roleCode: 'NVCS', reason: 'Điều chuyển công tác' }, 1)
      ).rejects.toMatchObject({ statusCode: 409 });

      mockRepo.findUserById.mockResolvedValueOnce({ user_id: 45, role_code: 'SUP' });
      mockRepo.countOpenSupplierPos.mockResolvedValueOnce(1);
      await expect(
        service.updateUser(45, { roleCode: 'KH', reason: 'Ngừng cung ứng' }, 1)
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    test('TC-26: updateUserStatus() chặn khóa Admin hoạt động cuối cùng và chặn khóa khách WALK_IN (400)', async () => {
      mockRepo.findUserById.mockResolvedValueOnce({
        user_id: 2,
        role_code: 'AD',
        account_status: 'ACTIVE',
      });
      mockRepo.countActiveAdmins.mockResolvedValueOnce(1);
      await expect(
        service.updateUserStatus(2, { accountStatus: 'LOCKED', reason: 'Khóa admin cuối cùng' }, 1)
      ).rejects.toMatchObject({ statusCode: 400 });

      mockRepo.findUserById.mockResolvedValueOnce({
        user_id: 32,
        role_code: 'KH',
        account_status: 'WALK_IN',
        is_walk_in: true,
      });
      await expect(
        service.updateUserStatus(32, { accountStatus: 'LOCKED', reason: 'Khóa khách vãng lai' }, 1)
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test('TC-27: resetUserPassword() hash bcrypt, thu hồi phiên và ghi Audit Log không chứa mật khẩu plaintext', async () => {
      mockRepo.findUserById.mockResolvedValue({
        user_id: 10,
        email: 'nv@animora.vn',
        full_name: 'Nhân viên A',
        account_status: 'ACTIVE',
        is_walk_in: false,
      });
      mockRepo.updateUserPasswordAndRevokeSessions.mockResolvedValue({
        user_id: 10,
        email: 'nv@animora.vn',
        full_name: 'Nhân viên A',
      });

      const res = await service.resetUserPassword(
        10,
        { newPassword: 'SuperSecretNew#99', reason: 'Nhân viên quên mật khẩu và yêu cầu cấp lại' },
        1
      );

      expect(res.password_reset).toBe(true);
      expect(res.sessions_revoked).toBe(true);
      const passedHash = mockRepo.updateUserPasswordAndRevokeSessions.mock.calls[0][1];
      expect(passedHash).not.toBe('SuperSecretNew#99');
      expect(passedHash.startsWith('$2')).toBe(true);

      const auditCall = mockRepo.insertAuditLog.mock.calls[0][0];
      expect(auditCall.actionType).toBe('RESET_PASSWORD');
      expect(JSON.stringify(auditCall)).not.toContain('SuperSecretNew#99');
    });

    test('TC-28: updateSetting() & batchUpdateSettings() chặn khóa bí mật (403) và khóa cứng tiền mặt Online (400)', async () => {
      await expect(
        service.updateSetting('payos_api_key', { settingValue: 'leak' }, 1)
      ).rejects.toMatchObject({ statusCode: 403 });

      await expect(
        service.updateSetting('payment.allow_online_cash_prepay', { settingValue: 'true' }, 1)
      ).rejects.toMatchObject({ statusCode: 400 });

      mockRepo.findAllSettings.mockResolvedValue([
        { setting_key: 'payment.payos_qr_enabled', setting_value: 'true' },
        { setting_key: 'payment.bank_transfer_enabled', setting_value: 'true' },
      ]);
      await expect(
        service.batchUpdateSettings(
          {
            items: [
              { settingKey: 'payment.payos_qr_enabled', settingValue: 'false' },
              { settingKey: 'payment.bank_transfer_enabled', settingValue: 'false' },
            ],
            reason: 'Thử tắt đồng thời cả 2 kênh Online',
          },
          1
        )
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test('TC-29: batchUpdateSettings() cập nhật đồng bộ nhiều key trong 1 transaction kèm Audit Log', async () => {
      mockRepo.findSettingByKey
        .mockResolvedValueOnce({ setting_key: 'inventory.default_min_stock_rx', setting_value: '5' })
        .mockResolvedValueOnce({ setting_key: 'clinic.hotline', setting_value: '0337 203 332' });
      mockRepo.upsertSetting
        .mockResolvedValueOnce({ setting_key: 'inventory.default_min_stock_rx', setting_value: '8' })
        .mockResolvedValueOnce({ setting_key: 'clinic.hotline', setting_value: '0909 111 222' });

      const res = await service.batchUpdateSettings(
        {
          items: [
            { settingKey: 'inventory.default_min_stock_rx', settingValue: '8' },
            { settingKey: 'clinic.hotline', settingValue: '0909 111 222' },
          ],
          reason: 'Cập nhật tồn sàn thuốc & hotline mới theo thông báo BGD',
        },
        1
      );

      expect(res.updatedCount).toBe(2);
      expect(mockRepo.insertAuditLog).toHaveBeenCalledTimes(2);
      expect(mockRepo.insertAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          entityId: 'inventory.default_min_stock_rx',
          reason: 'Cập nhật tồn sàn thuốc & hotline mới theo thông báo BGD',
        }),
        expect.anything()
      );
    });

    test('TC-30: batchUpdateSettings() bỏ qua các key không thay đổi giá trị và không ghi Audit Log thừa', async () => {
      mockRepo.findSettingByKey
        .mockResolvedValueOnce({ setting_key: 'clinic.hotline', setting_value: '0337 203 332' })
        .mockResolvedValueOnce({ setting_key: 'clinic.support_email', setting_value: 'support@animora.vn' });
      mockRepo.upsertSetting.mockResolvedValueOnce({
        setting_key: 'clinic.hotline',
        setting_value: '0337 203 333',
      });

      const res = await service.batchUpdateSettings(
        {
          items: [
            { settingKey: 'clinic.hotline', settingValue: '0337 203 333' },
            { settingKey: 'clinic.support_email', settingValue: 'support@animora.vn' },
          ],
          reason: 'Điều chỉnh đường dây nóng CSKH phòng khám',
        },
        1
      );

      expect(res.updatedCount).toBe(1);
      expect(mockRepo.upsertSetting).toHaveBeenCalledTimes(1);
      expect(mockRepo.insertAuditLog).toHaveBeenCalledTimes(1);
      expect(mockRepo.insertAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({ entityId: 'clinic.hotline' }),
        expect.anything()
      );
    });
  });
});
