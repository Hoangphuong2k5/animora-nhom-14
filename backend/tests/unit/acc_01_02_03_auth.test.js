import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import authService from '../../src/services/auth.service.js';
import authRepository from '../../src/repositories/auth.repository.js';
import ApiError from '../../src/utils/ApiError.js';
import { ROLES, ROLE_TITLES, DEFAULT_REDIRECTS } from '../../src/utils/constants.js';

describe('[ACC-01..03] Unit Tests - Xác thực & Đăng nhập theo 7 Role (v1.5)', () => {
  describe('Đăng ký tài khoản (ACC-01)', () => {
    test('TC-1: Đăng ký thành công tạo tài khoản Khách hàng (KH)', async () => {
      const mockCreated = {
        id: 10,
        user_id: 10,
        user_code: 'USR-20261124-1001',
        full_name: 'Nguyễn Văn A',
        email: 'nguyenvana@gmail.com',
        phone: '0901234567',
        role: ROLES.KH,
        role_code: ROLES.KH,
        role_name: ROLE_TITLES.KH,
        status: 'ACTIVE',
        is_email_verified: false,
        customer_id: 100,
        is_postpaid_locked: false,
      };

      jest.spyOn(authRepository, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(authRepository, 'findByPhone').mockResolvedValue(null);
      jest.spyOn(authRepository, 'createUser').mockResolvedValue(mockCreated);
      jest.spyOn(authRepository, 'createSession').mockResolvedValue({});

      const result = await authService.register({
        email: 'nguyenvana@gmail.com',
        password: 'Password@123',
        fullName: 'Nguyễn Văn A',
        phone: '0901234567',
      });

      expect(result).toHaveProperty('user');
      expect(result).toHaveProperty('tokens');
      expect(result.user.role_code).toBe('KH');
      expect(result.user.role_name).toBe('Khách hàng');
      expect(result.user.customer_id).toBe(100);
      expect(result.user.redirect_url).toBe(DEFAULT_REDIRECTS.KH);
      expect(result.tokens).toHaveProperty('accessToken');
      expect(result.tokens).toHaveProperty('refreshToken');
    });

    test('TC-2: Chặn đăng ký khi trùng email (409 EMAIL_ALREADY_EXISTS)', async () => {
      jest.spyOn(authRepository, 'findByEmail').mockResolvedValue({ user_id: 1 });

      await expect(
        authService.register({
          email: 'duplicate@gmail.com',
          password: 'Password@123',
          fullName: 'Test User',
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'EMAIL_ALREADY_EXISTS',
      });
    });
  });

  describe('Đăng nhập theo từng Role (ACC-02)', () => {
    const rolesToTest = [
      { code: 'AD', title: 'Admin', redirect: '/admin' },
      { code: 'QL', title: 'Quản lý', redirect: '/manager', extra: { staff_code: 'STF-QL-001', staff_role: 'QL' } },
      { code: 'LT', title: 'Lễ tân', redirect: '/counter', extra: { staff_code: 'STF-LT-001', staff_role: 'LT' } },
      { code: 'BS', title: 'Bác sĩ thú y', redirect: '/doctor', extra: { staff_code: 'STF-BS-001', staff_role: 'BS', specialization: 'Ngoại khoa' } },
      { code: 'NVCS', title: 'Nhân viên chăm sóc', redirect: '/care', extra: { staff_code: 'STF-NVCS-001', staff_role: 'NVCS' } },
      { code: 'KH', title: 'Khách hàng', redirect: '/customer', extra: { customer_id: 50, is_postpaid_locked: false } },
      { code: 'SUP', title: 'Nhà cung cấp', redirect: '/supplier', extra: { supplier_id: 8, supplier_code: 'SUP-01' } },
    ];

    rolesToTest.forEach(({ code, title, redirect, extra }) => {
      test(`TC: Đăng nhập thành công với vai trò ${title} (${code})`, async () => {
        const mockUser = {
          id: 1,
          user_id: 1,
          user_code: `USR-${code}-0001`,
          email: `${code.toLowerCase()}@animora.vn`,
          full_name: `Người dùng ${title}`,
          role: code,
          role_code: code,
          role_name: title,
          status: 'ACTIVE',
          account_status: 'ACTIVE',
          password_hash: '$2a$10$wK1m3u6F7X5N1i3N4O5P6e8R9S0T1U2V3W4X5Y6Z7A8B9C0D1E2F3', // fake hash
          ...extra,
        };

        jest.spyOn(authRepository, 'findByEmail').mockResolvedValue(mockUser);
        jest.spyOn(authRepository, 'updateLastLogin').mockResolvedValue({});
        jest.spyOn(authRepository, 'createSession').mockResolvedValue({});

        // Mock bcrypt.compare
        const bcrypt = await import('bcryptjs');
        jest.spyOn(bcrypt.default, 'compare').mockResolvedValue(true);

        const result = await authService.login({
          email: `${code.toLowerCase()}@animora.vn`,
          password: 'Password@123',
        });

        expect(result.user.role_code).toBe(code);
        expect(result.user.role_name).toBe(title);
        expect(result.user.redirect_url).toBe(redirect);

        if (extra?.staff_code) {
          expect(result.user.staff_code).toBe(extra.staff_code);
          expect(result.user.staff_role).toBe(extra.staff_role);
        }
        if (extra?.customer_id) {
          expect(result.user.customer_id).toBe(extra.customer_id);
        }
        if (extra?.supplier_id) {
          expect(result.user.supplier_id).toBe(extra.supplier_id);
        }
      });
    });

    test('TC-3: Chặn đăng nhập khi tài khoản bị khóa LOCKED (403 ACCOUNT_LOCKED)', async () => {
      const lockedUser = {
        id: 2,
        email: 'locked@animora.vn',
        status: 'LOCKED',
        account_status: 'LOCKED',
        password_hash: 'some_hash',
      };

      jest.spyOn(authRepository, 'findByEmail').mockResolvedValue(lockedUser);

      await expect(
        authService.login({ email: 'locked@animora.vn', password: 'Password@123' })
      ).rejects.toMatchObject({
        statusCode: 403,
        errorCode: 'ACCOUNT_LOCKED',
      });
    });

    test('TC-4: Chặn đăng nhập khi sai mật khẩu (401 INVALID_CREDENTIALS)', async () => {
      const mockUser = {
        id: 3,
        email: 'user@animora.vn',
        status: 'ACTIVE',
        password_hash: '$2a$10$wK1m3u6F7X5N1i3N4O5P6e8R9S0T1U2V3W4X5Y6Z7A8B9C0D1E2F3',
      };

      jest.spyOn(authRepository, 'findByEmail').mockResolvedValue(mockUser);
      jest.spyOn(authRepository, 'incrementFailedAttempts').mockResolvedValue({});

      const bcrypt = await import('bcryptjs');
      jest.spyOn(bcrypt.default, 'compare').mockResolvedValue(false);

      await expect(
        authService.login({ email: 'user@animora.vn', password: 'WrongPassword' })
      ).rejects.toMatchObject({
        statusCode: 401,
        errorCode: 'INVALID_CREDENTIALS',
      });
    });
  });

  describe('Đăng xuất tài khoản (ACC-03)', () => {
    test('TC-5: Đăng xuất thành công và vô hiệu hóa phiên', async () => {
      jest.spyOn(authRepository, 'revokeSession').mockResolvedValue({});

      const result = await authService.logout(1, 'valid_refresh_token');
      expect(result.loggedOut).toBe(true);
      expect(result.userId).toBe(1);
    });
  });
});
