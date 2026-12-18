import { describe, expect, it, jest } from '@jest/globals';
import { PayOSProvider } from '../../src/providers/payos.provider.js';

describe('PayOSProvider.checkGatewayHealth', () => {
  it('returns missing credentials error when env keys are placeholders or empty', async () => {
    const provider = new PayOSProvider({
      clientId: 'your_payos_client_id',
      apiKey: 'valid-api-key',
      checksumKey: 'valid-checksum-key',
      payOS: { paymentRequests: {}, webhooks: {}, crypto: {} },
    });

    const res = await provider.checkGatewayHealth();
    expect(res.ok).toBe(false);
    expect(res.status).toBe('degraded');
    expect(res.payosCode).toBe('MISSING_CREDENTIALS');
  });

  it('returns error with code 214 when PAYOS_CLIENT_ID is invalid', async () => {
    const provider = new PayOSProvider({
      clientId: 'wrong-client-id',
      apiKey: 'valid-api-key',
      checksumKey: 'valid-checksum-key',
      payOS: {
        paymentRequests: {
          get: jest.fn(async () => {
            const err = new Error('HTTP 200, Cổng thanh toán không tồn tại hoặc đã tạm dừng (code: 214)');
            err.status = 200;
            err.code = '214';
            err.desc = 'Cổng thanh toán không tồn tại hoặc đã tạm dừng, vui lòng chọn cổng khác';
            throw err;
          }),
        },
        webhooks: { verify: jest.fn(async (body) => body.data) },
        crypto: { createSignatureFromObj: jest.fn(async () => 'sig_ok') },
      },
    });

    const res = await provider.checkGatewayHealth();
    expect(res.ok).toBe(false);
    expect(res.status).toBe('error');
    expect(res.apiAuthOk).toBe(false);
    expect(res.payosCode).toBe('214');
    expect(res.message).toContain('214');
  });

  it('returns connected when PayOS API accepts auth (101 not found for dummy id) and checksum self-check succeeds', async () => {
    const provider = new PayOSProvider({
      clientId: 'valid-client-id',
      apiKey: 'valid-api-key',
      checksumKey: 'valid-checksum-key',
      payOS: {
        paymentRequests: {
          get: jest.fn(async () => {
            const err = new Error('HTTP 404, Không tìm thấy link thanh toán (code: 101)');
            err.status = 404;
            err.code = '101';
            err.desc = 'Không tìm thấy link thanh toán';
            throw err;
          }),
        },
        webhooks: { verify: jest.fn(async (body) => body.data) },
        crypto: { createSignatureFromObj: jest.fn(async () => 'sig_ok') },
      },
    });

    const res = await provider.checkGatewayHealth();
    expect(res.ok).toBe(true);
    expect(res.status).toBe('connected');
    expect(res.apiAuthOk).toBe(true);
    expect(res.checksumOk).toBe(true);
    expect(res.payosCode).toBe('00');
  });
});
