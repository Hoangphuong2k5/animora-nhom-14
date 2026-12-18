import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import bcrypt from 'bcryptjs';
import {
  traceMiddleware,
  getTraceId,
  getClientIp,
  runWithTrace,
} from '../../src/utils/traceContext.js';
import { httpAccessLoggerMiddleware } from '../../src/middlewares/http-logger.middleware.js';
import { errorMiddleware } from '../../src/middlewares/error.middleware.js';
import logger from '../../src/utils/logger.js';
import authService from '../../src/services/auth.service.js';
import authRepository from '../../src/repositories/auth.repository.js';
import { NotificationRepository } from '../../src/repositories/notification.repository.js';
import { AdminRepository } from '../../src/repositories/admin.repository.js';

const sampleInputA = process.env.TEST_W5_INPUT_A || crypto.randomUUID();
const sampleInputB = process.env.TEST_W5_INPUT_B || crypto.randomUUID();
const sampleTokenVal = process.env.TEST_W5_TOKEN || crypto.randomUUID();

describe('[WAVE-5 P4] Security Audit Logs, Trace IP, HTTP JSON Access Log & Error Cleanup', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  test('TC-W5-01: traceMiddleware extracts clientIp from x-forwarded-for / ::ffff: IPv6 and exposes getClientIp()', () => {
    let capturedIp = null;
    let capturedTraceId = null;
    const req1 = {
      method: 'POST',
      originalUrl: '/api/v1/auth/login?debug=1',
      headers: {
        'x-trace-id': 'trace-w5-001',
        'x-forwarded-for': '203.113.152.44, 10.0.0.1',
      },
      ip: '::ffff:127.0.0.1',
    };
    const res1 = { setHeader: jest.fn() };

    traceMiddleware(req1, res1, () => {
      capturedIp = getClientIp();
      capturedTraceId = getTraceId();
    });

    expect(res1.setHeader).toHaveBeenCalledWith('X-Trace-Id', 'trace-w5-001');
    expect(capturedTraceId).toBe('trace-w5-001');
    expect(capturedIp).toBe('203.113.152.44');

    let strippedIpv4 = null;
    const req2 = {
      method: 'GET',
      originalUrl: '/api/v1/health',
      headers: {},
      ip: '::ffff:192.168.1.25',
    };
    const res2 = { setHeader: jest.fn() };
    traceMiddleware(req2, res2, () => {
      strippedIpv4 = getClientIp();
    });
    expect(strippedIpv4).toBe('192.168.1.25');
  });

  test('TC-W5-02: httpAccessLoggerMiddleware emits JSON log with stripped query path, ip, userId and durationMs', () => {
    const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => {});
    const req = {
      method: 'POST',
      originalUrl: `/api/v1/auth/reset-password?t=${sampleTokenVal}`,
      headers: { 'x-forwarded-for': '118.70.12.9' },
      user: { id: 42, role: 'KH' },
    };
    const res = new EventEmitter();
    res.statusCode = 200;
    const next = jest.fn();

    runWithTrace({ traceId: 'trace-http-01', clientIp: '118.70.12.9' }, () => {
      httpAccessLoggerMiddleware(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      res.emit('finish');
    });

    expect(infoSpy).toHaveBeenCalledWith(
      'HTTP request completed',
      expect.objectContaining({
        method: 'POST',
        path: '/api/v1/auth/reset-password',
        statusCode: 200,
        ip: '118.70.12.9',
        userId: 42,
        userRole: 'KH',
      })
    );
    const meta = infoSpy.mock.calls[0][1];
    expect(meta.path).not.toContain(sampleTokenVal);
    expect(typeof meta.durationMs).toBe('number');
  });

  test('TC-W5-03: authService.register() records AUTH_REGISTER audit log without leaking password', async () => {
    jest.spyOn(authRepository, 'findByEmail').mockResolvedValue(null);
    jest.spyOn(authRepository, 'findByPhone').mockResolvedValue(null);
    jest.spyOn(authRepository, 'createUser').mockResolvedValue({
      id: 99,
      user_id: 99,
      email: 'newuser@animora.vn',
      phone: '0912345678',
      full_name: 'Khách Mới',
      role: 'KH',
      status: 'ACTIVE',
    });
    jest.spyOn(authRepository, 'createSession').mockResolvedValue({});
    const auditSpy = jest.spyOn(authRepository, 'insertAuditLog').mockResolvedValue(true);

    await runWithTrace({ traceId: 'trace-reg', clientIp: '14.161.22.10' }, async () => {
      await authService.register({
        email: 'newuser@animora.vn',
        password: sampleInputA,
        fullName: 'Khách Mới',
        phone: '0912345678',
      });
    });

    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 99,
        actorRole: 'KH',
        auditGroup: 'PROFILE',
        actionType: 'AUTH_REGISTER',
        entityName: 'dbo.users',
        entityId: '99',
        ipAddress: '14.161.22.10',
      })
    );
    const serialized = JSON.stringify(auditSpy.mock.calls[0][0]);
    expect(serialized).not.toContain(sampleInputA);
  });

  test('TC-W5-04: authService.login() logs AUTH_LOGIN_LOCKED (HR_ADMIN) when failed attempts trigger LOCKED', async () => {
    const hash = await bcrypt.hash(sampleInputA, 4);
    jest.spyOn(authRepository, 'findByEmail').mockResolvedValue({
      id: 77,
      email: 'locked-test@animora.vn',
      status: 'ACTIVE',
      failed_login_attempts: 4,
      password_hash: hash,
    });
    jest.spyOn(authRepository, 'incrementFailedAttempts').mockResolvedValue({
      failed_login_attempts: 5,
      account_status: 'LOCKED',
      locked_until: new Date('2026-12-15T15:00:00Z'),
    });
    const auditSpy = jest.spyOn(authRepository, 'insertAuditLog').mockResolvedValue(true);

    await expect(
      authService.login(
        { email: 'locked-test@animora.vn', password: sampleInputB },
        { ip: '171.244.10.5' }
      )
    ).rejects.toMatchObject({ statusCode: 401, errorCode: 'INVALID_CREDENTIALS' });

    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: null,
        actorRole: 'SYSTEM',
        auditGroup: 'HR_ADMIN',
        actionType: 'AUTH_LOGIN_LOCKED',
        entityName: 'dbo.users',
        entityId: '77',
        ipAddress: '171.244.10.5',
      })
    );
  });

  test('TC-W5-05: changePassword() & resetPassword() record security audit logs without passwords or hashes', async () => {
    const currentHash = await bcrypt.hash(sampleInputA, 4);
    jest.spyOn(authRepository, 'findById').mockResolvedValue({
      id: 15,
      role: 'QL',
      password_hash: currentHash,
    });
    jest.spyOn(authRepository, 'updatePassword').mockResolvedValue(true);
    const auditSpy = jest.spyOn(authRepository, 'insertAuditLog').mockResolvedValue(true);

    await runWithTrace({ traceId: 'trace-pw', clientIp: '113.160.1.9' }, async () => {
      await authService.changePassword(15, {
        oldPassword: sampleInputA,
        newPassword: sampleInputB,
      });
    });

    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 15,
        actorRole: 'QL',
        auditGroup: 'PROFILE',
        actionType: 'AUTH_PASSWORD_CHANGED',
        entityId: '15',
        ipAddress: '113.160.1.9',
      })
    );
    expect(JSON.stringify(auditSpy.mock.calls[0][0])).not.toContain(sampleInputA);
    expect(JSON.stringify(auditSpy.mock.calls[0][0])).not.toContain(sampleInputB);

    auditSpy.mockClear();
    jest.spyOn(authRepository, 'findValidResetToken').mockResolvedValue({
      otp_id: 501,
      user_id: 22,
      role_code: 'BS',
    });
    jest.spyOn(authRepository, 'markTokenUsed').mockResolvedValue(true);

    await runWithTrace({ traceId: 'trace-rst', clientIp: '113.160.2.8' }, async () => {
      await authService.resetPassword({
        token: sampleTokenVal,
        newPassword: sampleInputB,
      });
    });

    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 22,
        actorRole: 'BS',
        auditGroup: 'PROFILE',
        actionType: 'AUTH_PASSWORD_RESET',
        entityId: '22',
        ipAddress: '113.160.2.8',
      })
    );
    expect(JSON.stringify(auditSpy.mock.calls[0][0])).not.toContain(sampleInputB);
  });

  test('TC-W5-06: NotificationRepository.createAuditLog & AdminRepository.insertAuditLog auto-fill ip_address from traceContext', async () => {
    const mockDataSource = {
      query: jest.fn().mockResolvedValue([{ audit_log_id: 101 }]),
    };
    const notifRepo = new NotificationRepository(mockDataSource);
    const adminRepo = new AdminRepository(mockDataSource);

    await runWithTrace({ traceId: 'trace-ip-auto', clientIp: '103.22.55.88' }, async () => {
      await notifRepo.createAuditLog({
        actor_user_id: 5,
        actor_role: 'QL',
        audit_group: 'WAREHOUSE_SHOP_PO',
        action_code: 'VOUCHER_CREATE',
        entity_name: 'dbo.vouchers',
        entity_id: '12',
      });

      await adminRepo.insertAuditLog({
        actorUserId: 1,
        actorRole: 'AD',
        auditGroup: 'HR_ADMIN',
        actionType: 'UPDATE_SETTING',
        entityName: 'dbo.system_settings',
        entityId: 'shop_shipping_fee',
      });
    });

    expect(mockDataSource.query).toHaveBeenCalledTimes(2);
    // NotificationRepository.createAuditLog passes ip at @9 (index 9)
    expect(mockDataSource.query.mock.calls[0][1][9]).toBe('103.22.55.88');
    // AdminRepository.insertAuditLog passes ip at @9 (index 9)
    expect(mockDataSource.query.mock.calls[1][1][9]).toBe('103.22.55.88');
  });

  test('TC-W5-07: errorMiddleware drops dead v1.0 Adoption mappings, keeps Payment mappings, and strips query string in logs', () => {
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => {});
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => {});

    const makeRes = () => {
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
      return res;
    };

    // 1. Legacy Adoption 51005 is no longer mapped to ADOPTION_APPLICATION_NOT_FOUND
    const res1 = makeRes();
    errorMiddleware(
      { number: 51005, message: 'Raw SQL 51005' },
      { method: 'GET', originalUrl: `/api/v1/test?secret=${sampleTokenVal}` },
      res1,
      jest.fn()
    );
    expect(res1.status).toHaveBeenCalledWith(500);
    expect(res1.json).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'INTERNAL_SERVER_ERROR' })
    );
    expect(errorSpy.mock.calls[0][1].path).toBe('/api/v1/test');
    expect(errorSpy.mock.calls[0][1].path).not.toContain(sampleTokenVal);

    // 2. Active Payment SQL error 51110 still maps to 409 ALREADY_PAID
    const res2 = makeRes();
    runWithTrace({ traceId: 'trace-pay-err', clientIp: '42.112.0.1' }, () => {
      errorMiddleware(
        { number: 51110, message: 'Already paid' },
        { method: 'POST', originalUrl: '/api/v1/payments/payos?orderCode=12345' },
        res2,
        jest.fn()
      );
    });
    expect(res2.status).toHaveBeenCalledWith(409);
    expect(res2.json).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'ALREADY_PAID' })
    );
    expect(warnSpy).toHaveBeenCalledWith(
      'Request rejected',
      expect.objectContaining({
        path: '/api/v1/payments/payos',
        ip: '42.112.0.1',
      })
    );
  });
});

