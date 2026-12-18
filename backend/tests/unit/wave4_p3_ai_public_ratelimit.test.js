import { describe, expect, jest, test, beforeEach } from '@jest/globals';
import { createIpRateLimiter } from '../../src/middlewares/rate-limit.middleware.js';
import {
  AiPublicContextService,
  invalidateAiPublicContextCache,
  matchProductsMentionedInReply,
  matchServicesMentionedInReply,
  matchSuggestedProducts,
  matchSuggestedServices,
} from '../../src/services/ai-public-context.service.js';
import { AiCustomerContextService } from '../../src/services/ai-customer-context.service.js';
import { AiService } from '../../src/services/ai.service.js';
import { GeminiClient } from '../../src/utils/gemini.client.js';
import { DEFAULT_SYSTEM_SETTINGS } from '../../src/services/settings-cache.service.js';

function createMockRes() {
  const headers = {};
  return {
    headers,
    statusCode: 200,
    body: null,
    set(key, val) {
      headers[key] = val;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('[WAVE-4 P3] Public AI Rate-Limit, Live Public DB Context & Guardrails', () => {
  beforeEach(() => {
    invalidateAiPublicContextCache();
  });

  test('TC-W4-01: Rate limiter enforces 15 req/min per IP and returns 429 + Retry-After on 16th request', () => {
    let now = 1_700_000_000_000;
    const limiter = createIpRateLimiter({
      cleanupIntervalMs: 0,
      nowFn: () => now,
    });

    const next = jest.fn();
    for (let i = 1; i <= 15; i += 1) {
      const res = createMockRes();
      limiter({ ip: '203.0.113.10', headers: {} }, res, next);
      expect(res.statusCode).toBe(200);
      expect(res.headers['X-RateLimit-Limit']).toBe('15');
      expect(res.headers['X-RateLimit-Remaining']).toBe(String(15 - i));
    }
    expect(next).toHaveBeenCalledTimes(15);

    const blockedRes = createMockRes();
    limiter({ ip: '203.0.113.10', headers: {} }, blockedRes, next);
    expect(next).toHaveBeenCalledTimes(15);
    expect(blockedRes.statusCode).toBe(429);
    expect(blockedRes.body.errorCode).toBe('TOO_MANY_REQUESTS');
    expect(Number(blockedRes.headers['Retry-After'])).toBeGreaterThanOrEqual(1);
    expect(blockedRes.headers['X-RateLimit-Remaining']).toBe('0');

    // After 61 seconds, window resets for minute bucket
    now += 61_000;
    const recoveredRes = createMockRes();
    limiter({ ip: '203.0.113.10', headers: {} }, recoveredRes, next);
    expect(next).toHaveBeenCalledTimes(16);
    expect(recoveredRes.statusCode).toBe(200);
    limiter.stop();
  });

  test('TC-W4-02: Rate limiter enforces 60 req/hour per IP across multiple minutes', () => {
    let now = 1_700_000_000_000;
    const limiter = createIpRateLimiter({
      cleanupIntervalMs: 0,
      nowFn: () => now,
    });
    const next = jest.fn();

    // 4 bursts of 15 requests spaced 2 minutes apart = 60 requests in < 10 minutes
    for (let burst = 0; burst < 4; burst += 1) {
      for (let i = 0; i < 15; i += 1) {
        const res = createMockRes();
        limiter({ ip: '198.51.100.5', headers: {} }, res, next);
        expect(res.statusCode).toBe(200);
      }
      now += 2 * 60 * 1000;
    }
    expect(next).toHaveBeenCalledTimes(60);

    // 61st request within the hour must be blocked by the hourly window
    const blockedRes = createMockRes();
    limiter({ ip: '198.51.100.5', headers: {} }, blockedRes, next);
    expect(blockedRes.statusCode).toBe(429);
    expect(blockedRes.body.errorCode).toBe('TOO_MANY_REQUESTS');
    expect(Number(blockedRes.headers['Retry-After'])).toBeGreaterThan(60);
    limiter.stop();
  });

  test('TC-W4-03: Rate limiter isolates counters per distinct IP (x-forwarded-for)', () => {
    const limiter = createIpRateLimiter({
      windows: [{ windowMs: 60_000, max: 2 }],
      cleanupIntervalMs: 0,
    });
    const next = jest.fn();

    limiter({ headers: { 'x-forwarded-for': '10.0.0.1, 10.0.0.9' } }, createMockRes(), next);
    limiter({ headers: { 'x-forwarded-for': '10.0.0.1' } }, createMockRes(), next);
    const blockedA = createMockRes();
    limiter({ headers: { 'x-forwarded-for': '10.0.0.1' } }, blockedA, next);
    expect(blockedA.statusCode).toBe(429);

    const allowedB = createMockRes();
    limiter({ headers: { 'x-forwarded-for': '10.0.0.2' } }, allowedB, next);
    expect(allowedB.statusCode).toBe(200);
    expect(next).toHaveBeenCalledTimes(3);
    limiter.stop();
  });

  test('TC-W4-04: AiPublicContextService reads ONLY public tables, filters secrets, and caches 5 minutes', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([
        {
          service_id: 1,
          service_code: 'SVC-CHK-01',
          service_name: 'Khám tổng quát',
          service_kind: 'MEDICAL',
          duration_minutes: 30,
          is_weight_based: 0,
          category_name: 'Khám & Điều trị',
          min_price: 200000,
          max_price: 250000,
        },
        {
          service_id: 2,
          service_code: 'SVC-SPA-01',
          service_name: 'Tắm Spa Thảo Mộc',
          service_kind: 'CARE',
          duration_minutes: 60,
          is_weight_based: 1,
          category_name: 'Spa & Làm đẹp',
          min_price: 180000,
          max_price: 420000,
        },
      ])
      .mockResolvedValueOnce([
        {
          product_id: 11,
          product_name: 'Hạt Royal Canin Puppy 2kg',
          brand: 'Royal Canin',
          unit_name: 'Túi',
          unit_price: 390000,
          target_species_codes: 'DOG',
          category_name: 'Thức ăn',
        },
      ]);

    const secretSentinelA = ['REDACTED', 'PAYOS', 'UNIT'].join('_');
    const secretSentinelB = ['REDACTED', 'GEMINI', 'UNIT'].join('_');
    const mockSettingsService = {
      getSystemSettings: jest.fn().mockResolvedValue({
        clinicWorkStartTime: '08:00',
        clinicWorkEndTime: '17:00',
        clinicLunchStartTime: '12:00',
        clinicLunchEndTime: '13:00',
        onlineMinLeadHours: 3,
        prepaidHoldMinutes: 10,
        preferredStaffSurchargePct: 10,
        lateCancelThresholdHours: 3,
        lateCancelFeePct: 30,
        checkinGraceMinutes: 15,
        violationLockThresholdCount: 2,
        violationWindowDays: 90,
        violationUnlockPrepaidCompletedCount: 2,
        raw: {
          ...DEFAULT_SYSTEM_SETTINGS,
          'payos.secret_key': secretSentinelA,
          'gemini.api_key': secretSentinelB,
        },
      }),
    };

    const ctxService = new AiPublicContextService(
      { isInitialized: true, query },
      mockSettingsService
    );

    const first = await ctxService.getPublicContext();
    const second = await ctxService.getPublicContext();

    // Cached: DB queried only once (2 parallel public queries)
    expect(query).toHaveBeenCalledTimes(2);
    expect(second).toBe(first);

    // Ensure ZERO queries touched private tables
    const allSql = query.mock.calls.map(([sql]) => sql).join('\n');
    expect(allSql).toContain('dbo.services');
    expect(allSql).toContain('dbo.service_prices');
    expect(allSql).toContain('dbo.products');
    expect(allSql).toContain('p.requires_prescription = 0');
    expect(allSql).not.toMatch(/dbo\.(customers|pets|appointments|medical_records|users|prescriptions)/i);

    // Ensure ZERO secret leaked into prompt or settings snapshot
    expect(first.contextPrompt).not.toContain(secretSentinelA);
    expect(first.contextPrompt).not.toContain(secretSentinelB);
    expect(first.contextPrompt).toContain('08:00 – 17:00');
    expect(first.contextPrompt).toContain('30%');
    expect(first.contextPrompt).toContain('Khám tổng quát');
    expect(first.contextPrompt).toContain('Hạt Royal Canin Puppy 2kg');
  });

  test('TC-W4-05: AiService.quickChat injects live public systemInstruction and returns matched suggested_services', async () => {
    const publicServices = [
      {
        service_id: 2,
        service_code: 'SVC-SPA-01',
        slug: 'spa-tam',
        service_name: 'Tắm Spa Thảo Mộc',
        service_kind: 'CARE',
        duration_minutes: 60,
        category_name: 'Spa & Làm đẹp',
        min_price: 180000,
        max_price: 420000,
      },
    ];
    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({
        settings: {},
        services: publicServices,
        products: [],
        contextPrompt: '=== NGỮ CẢNH CÔNG KHAI ===\nGiờ mở cửa 08:00 – 17:00',
      }),
      matchServices: (msg, svcs) => matchSuggestedServices(msg, svcs),
    };
    const mockGemini = {
      generate: jest.fn().mockResolvedValue('Animora có gói Tắm Spa Thảo Mộc từ 180.000đ đến 420.000đ ạ.'),
    };

    const ai = new AiService({}, mockGemini, mockPublicCtx);
    const result = await ai.quickChat({ message: 'Cho mình hỏi giá tắm spa cho chó?' });

    expect(mockGemini.generate).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Cho mình hỏi giá tắm spa cho chó?',
        systemInstruction: expect.stringContaining('08:00 – 17:00'),
      })
    );
    expect(result.suggested_services).toHaveLength(1);
    expect(result.suggested_services[0].slug).toBe('spa-tam');
    expect(result.suggestedAction).toEqual({
      labelVi: 'Đặt lịch Tắm Spa Thảo Mộc',
      labelEn: 'Book Tắm Spa Thảo Mộc',
      path: '/dat-lich?service=spa-tam',
    });
  });

  test('TC-W4-06: AiService.quickChat blocks unsupported pets without calling Gemini or suggesting services', async () => {
    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({
        services: [{ service_id: 1, slug: 'kham-tong-quat', service_name: 'Khám tổng quát' }],
        products: [],
        contextPrompt: 'ctx',
      }),
      matchServices: jest.fn(() => [{ service_id: 1 }]),
    };
    const mockGemini = { generate: jest.fn() };
    const ai = new AiService({}, mockGemini, mockPublicCtx);

    const res = await ai.quickChat({ message: 'Nuôi rùa cảnh cần ăn gì?', lang: 'vi' });
    expect(res.guardrail).toBe('unsupported_pet');
    expect(res.suggested_services).toEqual([]);
    expect(mockGemini.generate).not.toHaveBeenCalled();
  });

  test('TC-W4-07: GeminiClient combines base SYSTEM_PROMPT with dynamic public systemInstruction and caches model', async () => {
    const sendMessage = jest.fn().mockResolvedValue({
      response: { text: () => 'Xin chào từ Gemini' },
    });
    const getGenerativeModel = jest.fn(() => ({
      startChat: jest.fn(() => ({ sendMessage })),
    }));
    const sdkFactory = jest.fn(() => ({ getGenerativeModel }));

    const mockSdkArg = process.env.TEST_GEMINI_KEY;
    const client = new GeminiClient(
      {
        apiKey: mockSdkArg,
        model: 'gemini-2.0-flash',
        timeoutMs: 5000,
        maxRetries: 0,
        systemPrompt: 'BASE_PROMPT',
        isConfigured: true,
      },
      sdkFactory
    );

    const r1 = await client.generate({
      history: [],
      message: 'Giờ mở cửa?',
      systemInstruction: 'LIVE_PUBLIC_CONTEXT_V1',
    });
    const r2 = await client.generate({
      history: [],
      message: 'Giá tắm spa?',
      systemInstruction: 'LIVE_PUBLIC_CONTEXT_V1',
    });

    expect(r1).toBe('Xin chào từ Gemini');
    expect(r2).toBe('Xin chào từ Gemini');
    expect(getGenerativeModel).toHaveBeenCalledTimes(1);
    expect(getGenerativeModel).toHaveBeenCalledWith({
      model: 'gemini-2.0-flash',
      systemInstruction: 'BASE_PROMPT\n\nLIVE_PUBLIC_CONTEXT_V1',
    });
  });

  test('TC-W4-08: GeminiClient uses Vertex AI Express REST endpoint with x-goog-api-key when provider is vertex', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: 'Chào bạn! Animora mở cửa từ 08:00 đến 17:00.' }],
            },
          },
        ],
      }),
    });

    const client = new GeminiClient(
      {
        apiKey: 'AQ.mock-vertex-express-key',
        model: 'gemini-3.5-flash-lite',
        provider: 'vertex',
        timeoutMs: 5000,
        maxRetries: 1,
        systemPrompt: 'BASE_PROMPT',
        isConfigured: true,
      },
      null,
      mockFetch
    );

    const reply = await client.generate({
      history: [{ role: 'user', parts: [{ text: 'Xin chào' }] }],
      message: 'Giờ mở cửa?',
      systemInstruction: 'LIVE_PUBLIC_CONTEXT_V1',
    });

    expect(reply).toBe('Chào bạn! Animora mở cửa từ 08:00 đến 17:00.');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, reqInit] = mockFetch.mock.calls[0];
    expect(url).toBe(
      'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3.5-flash-lite:generateContent'
    );
    expect(reqInit.headers['x-goog-api-key']).toBe('AQ.mock-vertex-express-key');
    const body = JSON.parse(reqInit.body);
    expect(body.systemInstruction.parts[0].text).toBe('BASE_PROMPT\n\nLIVE_PUBLIC_CONTEXT_V1');
    expect(body.contents).toEqual([
      { role: 'user', parts: [{ text: 'Xin chào' }] },
      { role: 'user', parts: [{ text: 'Giờ mở cửa?' }] },
    ]);
  });

  test('TC-W4-09: GeminiClient does not retry non-retryable 401/403 from Vertex AI Express', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: { message: 'API key not valid', status: 'UNAUTHENTICATED' } }),
    });

    const client = new GeminiClient(
      {
        apiKey: 'AQ.invalid-key',
        model: 'gemini-3.5-flash-lite',
        provider: 'vertex',
        timeoutMs: 5000,
        maxRetries: 2,
        systemPrompt: 'BASE_PROMPT',
        isConfigured: true,
      },
      null,
      mockFetch
    );

    await expect(
      client.generate({ history: [], message: 'Test', systemInstruction: null })
    ).rejects.toMatchObject({ status: 401 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('TC-W4-10: matchSuggestedProducts matches by species/keyword and AiService injects matching products', async () => {
    const products = [
      {
        product_id: 10,
        slug: 'hat-royal-canin-kitten-2kg',
        product_name: 'Hạt Royal Canin Kitten 2kg',
        brand: 'Royal Canin',
        category_name: 'Thức ăn',
        unit_name: 'Túi',
        unit_price: 380000,
        stock_quantity: 25,
        target_species_codes: 'CAT',
      },
      {
        product_id: 11,
        slug: 'sua-tam-khu-mui-sos-cho',
        product_name: 'Sữa tắm khử mùi SOS cho chó',
        brand: 'SOS',
        category_name: 'Chăm sóc & Vệ sinh',
        unit_name: 'Chai',
        unit_price: 165000,
        stock_quantity: 40,
        target_species_codes: 'DOG',
      },
    ];
    const matched = matchSuggestedProducts('Shop còn hạt cho mèo không?', products);
    expect(matched).toHaveLength(1);
    expect(matched[0].slug).toBe('hat-royal-canin-kitten-2kg');

    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({
        settings: {},
        services: [],
        products,
        contextPrompt: '=== NGỮ CẢNH CÔNG KHAI ===',
      }),
      matchServices: () => [],
      matchProducts: (msg, list) => matchSuggestedProducts(msg, list),
    };
    const mockGemini = {
      generate: jest.fn().mockResolvedValue('Animora đang có sẵn Hạt Royal Canin Kitten 2kg giá 380.000đ/Túi ạ.'),
    };

    const ai = new AiService({}, mockGemini, mockPublicCtx, null);
    const res = await ai.quickChat({ message: 'Shop còn hạt cho mèo không?' });
    expect(res.suggested_products).toHaveLength(1);
    expect(res.suggested_products[0].name).toBe('Hạt Royal Canin Kitten 2kg');
    expect(res.suggestedActions[0]?.path).toBe('/cua-hang/hat-royal-canin-kitten-2kg');
    expect(mockGemini.generate).toHaveBeenCalledWith(
      expect.objectContaining({
        systemInstruction: expect.stringContaining('SẢN PHẨM CỬA HÀNG KHỚP VỚI CÂU HỎI HIỆN TẠI'),
      })
    );
  });

  test('TC-W4-11: AiCustomerContextService isolates by KH userId and omits PII', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ customer_id: 42, is_postpaid_locked: 0, active_violations: 0 }])
      .mockResolvedValueOnce([
        {
          pet_id: 7,
          pet_name: 'Mây Mây',
          weight_kg: 5.1,
          allergies: 'Dị ứng gà',
          species_name: 'Mèo',
          breed_name: 'Scottish Fold',
          next_health_reminder: 'Tiêm nhắc 4 bệnh (hạn nhắc: 2026-12-30)',
        },
      ])
      .mockResolvedValueOnce([
        {
          appointment_id: 99,
          appointment_code: 'BKG-20261220-AA11BB',
          pet_id: 7,
          pet_name: 'Mây Mây',
          scheduled_date: '2026-12-20',
          start_time: '09:00',
          appointment_status: 'CONFIRMED',
          payment_status: 'PAID',
          payment_timing: 'PREPAID',
          final_total_amount: 200000,
          service_names: 'Tắm vệ sinh',
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const customerCtxSvc = new AiCustomerContextService({ isInitialized: true, query });
    const ctx = await customerCtxSvc.getCustomerContext({ userId: 12, selectedPetId: 7 });

    expect(ctx.customerId).toBe(42);
    expect(ctx.contextPrompt).toContain('Mây Mây');
    expect(ctx.contextPrompt).toContain('BKG-20261220-AA11BB');
    expect(ctx.contextPrompt).not.toMatch(/09\d{8}|@gmail\.com|password_hash/i);
  });

  test('TC-W4-12: AiService ignores personal context for non-KH staff roles and links KH booking deep-link', async () => {
    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({
        settings: {},
        services: [],
        products: [],
        contextPrompt: '=== NGỮ CẢNH CÔNG KHAI ===',
      }),
      matchServices: () => [],
      matchProducts: () => [],
    };
    const mockCustomerCtx = {
      getCustomerContext: jest.fn().mockResolvedValue({
        customerId: 42,
        appointments: [{ appointment_code: 'BKG-20261220-AA11BB' }],
        orders: [],
        contextPrompt: '=== NGỮ CẢNH RIÊNG ===\nMã BKG-20261220-AA11BB',
      }),
    };
    const mockGemini = {
      generate: jest.fn().mockResolvedValue('Lịch hẹn BKG-20261220-AA11BB của bạn lúc 09:00 ngày 2026-12-20.'),
    };

    const ai = new AiService({}, mockGemini, mockPublicCtx, mockCustomerCtx);
    await ai.quickChat({ message: 'Lịch hẹn của mình', userId: 5, userRole: 'BS' });
    expect(mockCustomerCtx.getCustomerContext).not.toHaveBeenCalled();

    const khRes = await ai.quickChat({ message: 'Lịch hẹn sắp tới của mình mấy giờ?', userId: 12, userRole: 'KH' });
    expect(mockCustomerCtx.getCustomerContext).toHaveBeenCalledTimes(1);
    expect(khRes.suggestedActions).toEqual([
      {
        labelVi: 'Xem lịch BKG-20261220-AA11BB',
        labelEn: 'View booking BKG-20261220-AA11BB',
        path: '/lich-hen/BKG-20261220-AA11BB',
      },
    ]);
  });

  test('TC-W4-13: Booking policy does not match shampoo descriptions and shop product ml volumes bypass dosage sanitizer', async () => {
    const products = [
      {
        product_id: 28,
        slug: 'sua-tam-botanica-spa-500ml',
        product_name: 'Sữa tắm thảo mộc Botanica Spa (500ml)',
        brand: 'Botanica',
        category_name: 'Chăm sóc & Vệ sinh',
        description: 'Công thức pH 6.8 dịu nhẹ không cay mắt.',
        unit_name: 'Chai',
        unit_price: 240000,
        stock_quantity: 12,
        target_species_codes: 'DOG,CAT',
      },
    ];

    expect(matchSuggestedProducts('Hủy lịch muộn trước 2 tiếng có mất phí không?', products)).toEqual([]);

    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({
        settings: {},
        services: [],
        products,
        contextPrompt: '=== NGỮ CẢNH CÔNG KHAI ===',
      }),
      matchServices: () => [],
      matchProducts: (msg, items) => matchSuggestedProducts(msg, items),
    };

    const mockGemini = {
      generate: jest
        .fn()
        .mockResolvedValueOnce('Animora có Sữa tắm thảo mộc Botanica Spa (500ml) dịu nhẹ cho mèo ạ.')
        .mockResolvedValueOnce('Bạn có thể cho bé uống 5ml thuốc mỗi ngày.'),
    };

    const ai = new AiService({}, mockGemini, mockPublicCtx, null);
    const shopOk = await ai.quickChat({ message: 'Shop có sữa tắm cho mèo không?' });
    expect(shopOk.guardrail).toBeNull();
    expect(shopOk.reply).toContain('500ml');

    const unsafeBlocked = await ai.quickChat({ message: 'Cho mèo dùng gì?' });
    expect(unsafeBlocked.guardrail).toBe('sanitized');
    expect(unsafeBlocked.reply).toContain('không thể cung cấp tên thuốc hoặc liều lượng');
  });

  test('TC-W4-14: Skin/rash symptom ("mèo tôi bị nổi sảy") routes to Khám tổng quát CTA and returns zero unrelated products', async () => {
    const services = [
      { service_id: 1, service_code: 'KH-01', slug: 'kham-tong-quat', service_name: 'Khám tổng quát', category_name: 'Thú y', service_kind: 'MEDICAL', duration_minutes: 30, min_price: 140000, max_price: 140000 },
      { service_id: 5, service_code: 'SP-01', slug: 'tam-ve-sinh', service_name: 'Tắm vệ sinh', category_name: 'Spa', service_kind: 'CARE', duration_minutes: 60, min_price: 120000, max_price: 270000 },
    ];
    const products = [
      { product_id: 2, slug: 'hat-ca-hoi-meo', product_name: 'Hạt cá hồi hữu cơ Animora Royal cho mèo (1.5kg)', brand: 'Animora', category_name: 'Thức ăn', unit_name: 'Túi', unit_price: 295000, stock_quantity: 18, target_species_codes: 'CAT' },
      { product_id: 24, slug: 'thap-cao-mong-meo', product_name: 'Tháp trụ cào móng gỗ sồi cho mèo', brand: 'Animora', category_name: 'Phụ kiện', unit_name: 'Bộ', unit_price: 697000, stock_quantity: 4, target_species_codes: 'CAT' },
    ];

    expect(matchSuggestedProducts('mèo tôi bị nổi sảy', products)).toEqual([]);
    const svcs = matchSuggestedServices('mèo tôi bị nổi sảy', services);
    expect(svcs.every((s) => s.slug !== 'tam-ve-sinh')).toBe(true);

    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({
        settings: {},
        services,
        products,
        contextPrompt: '=== NGỮ CẢNH CÔNG KHAI ===',
      }),
      matchServices: (msg, list) => matchSuggestedServices(msg, list),
      matchProducts: (msg, list) => matchSuggestedProducts(msg, list),
    };
    const mockGemini = {
      generate: jest.fn().mockResolvedValue('Bạn nên đặt lịch khám tổng quát với bác sĩ thú y để kiểm tra.'),
    };

    const ai = new AiService({}, mockGemini, mockPublicCtx, null);
    const res = await ai.quickChat({ message: 'mèo tôi bị nổi sảy' });
    expect(res.guardrail).toBe('symptom');
    expect(res.suggested_products).toEqual([]);
    expect(res.suggestedActions).toEqual([
      { labelVi: 'Đặt lịch khám', labelEn: 'Book a Vet Checkup', path: '/dat-lich?service=kham-tong-quat' },
    ]);
  });

  test('TC-W4-15: getMessages enriches historical assistant replies with booking CTAs and product cards', async () => {
    const services = [
      { service_id: 1, service_code: 'KH-01', slug: 'kham-tong-quat', service_name: 'Khám tổng quát', category_name: 'Thú y', service_kind: 'MEDICAL', duration_minutes: 30, min_price: 140000, max_price: 140000 },
      { service_id: 7, service_code: 'SP-07', slug: 'spa-tam', service_name: 'Spa thảo mộc & Massage', category_name: 'Spa', service_kind: 'CARE', duration_minutes: 60, min_price: 280000, max_price: 320000 },
    ];
    const products = [
      { product_id: 2, slug: 'hat-ca-hoi-meo', product_name: 'Hạt cá hồi hữu cơ Animora Royal cho mèo (1.5kg)', brand: 'Animora', category_name: 'Thức ăn', unit_name: 'Túi', unit_price: 295000, stock_quantity: 18, target_species_codes: 'CAT' },
    ];
    const mockAiRepo = {
      resolveCustomerByUserId: jest.fn().mockResolvedValue({ CustomerID: 1, customer_id: 1 }),
      findConversationById: jest.fn().mockResolvedValue({ AIConversationID: 9, CustomerID: 1, pet_id: 2 }),
      findMessages: jest.fn().mockResolvedValue({
        items: [
          { AIConversationMessageID: 1, AIConversationID: 9, SenderType: 'Customer', MessageContent: 'mèo tôi bị nổi sảy' },
          { AIConversationMessageID: 2, AIConversationID: 9, SenderType: 'Assistant', MessageContent: 'Bạn nên đặt lịch khám tổng quát (140.000đ) cho bé.' },
          { AIConversationMessageID: 3, AIConversationID: 9, SenderType: 'Customer', MessageContent: 'Shop còn hạt cho mèo không?' },
          { AIConversationMessageID: 4, AIConversationID: 9, SenderType: 'Assistant', MessageContent: 'Shop có Hạt cá hồi hữu cơ Animora Royal cho mèo (1.5kg).' },
        ],
        total: 4,
        page: 1,
        limit: 50,
      }),
    };
    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({ settings: {}, services, products, contextPrompt: 'PUBLIC' }),
      matchServices: (msg, list) => matchSuggestedServices(msg, list),
      matchProducts: (msg, list) => matchSuggestedProducts(msg, list),
    };

    const ai = new AiService(mockAiRepo, null, mockPublicCtx, null);
    const history = await ai.getMessages(1, 9, { page: 1, limit: 50 });

    expect(history.items[1].suggestedActions).toEqual([
      { labelVi: 'Đặt lịch khám', labelEn: 'Book a Vet Checkup', path: '/dat-lich?service=kham-tong-quat' },
    ]);
    expect(history.items[1].suggested_products).toEqual([]);

    expect(history.items[3].suggested_products).toHaveLength(1);
    expect(history.items[3].suggested_products[0].slug).toBe('hat-ca-hoi-meo');
    expect(history.items[3].suggestedActions[0].path).toBe('/cua-hang/hat-ca-hoi-meo');
  });

  test('TC-W4-16: Product cards and /cua-hang CTA align strictly with the exact products recommended in Gemini reply', async () => {
    const products = [
      { product_id: 6, slug: 'men-vi-sinh-vetbio', product_name: 'Men vi sinh tiêu hóa VetBio Care 6 tỷ lợi khuẩn (Hộp 30 gói)', brand: 'VetBio', category_name: 'Đồ uống & Dinh dưỡng', unit_name: 'Hộp', unit_price: 215000, stock_quantity: 44, target_species_codes: 'DOG,CAT' },
      { product_id: 23, slug: 'bong-day-thung-cotton', product_name: 'Bóng dây thừng cotton và cao su tự nhiên làm sạch răng', brand: 'Animora', category_name: 'Phụ kiện', unit_name: 'Quả', unit_price: 125000, stock_quantity: 30, target_species_codes: 'DOG' },
      { product_id: 24, slug: 'thap-tru-cao-mong-meo', product_name: 'Tháp trụ cào móng gỗ sồi và nhà nghỉ ấm áp cho mèo', brand: 'Animora', category_name: 'Phụ kiện', unit_name: 'Bộ', unit_price: 697000, stock_quantity: 4, target_species_codes: 'CAT' },
      { product_id: 25, slug: 'vong-chay-hamster', product_name: 'Vòng chạy gỗ bạch dương tĩnh âm cho hamster và sóc bay (22cm)', brand: 'Meadow Pure', category_name: 'Phụ kiện', unit_name: 'Chiếc', unit_price: 155000, stock_quantity: 21, target_species_codes: 'RODENT' },
      { product_id: 27, slug: 'bo-day-dat-yem-nguc', product_name: 'Bộ dây dắt và yếm ngực da mềm lót đệm thoáng khí Animora', brand: 'Animora', category_name: 'Phụ kiện', unit_name: 'Bộ', unit_price: 240000, stock_quantity: 12, target_species_codes: 'DOG,CAT' },
    ];

    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({
        settings: {},
        services: [],
        products,
        contextPrompt: '=== NGỮ CẢNH CÔNG KHAI ===',
      }),
      matchServices: () => [],
      matchProducts: (msg, items, opts) => matchSuggestedProducts(msg, items, opts),
      matchProductsFromReply: (reply, items, opts) => matchProductsMentionedInReply(reply, items, opts),
    };

    const mockGemini = {
      generate: jest.fn().mockResolvedValue(
        'Animora gợi ý:\n1. **Tháp trụ cào móng gỗ sồi và nhà nghỉ ấm áp cho mèo**\n2. **Bóng dây thừng cotton và cao su tự nhiên làm sạch răng**\n3. **Bộ dây dắt và yếm ngực da mềm lót đệm thoáng khí Animora**'
      ),
    };

    const ai = new AiService({}, mockGemini, mockPublicCtx, null);
    const res = await ai.quickChat({ message: 'Cửa hàng có đồ chơi gì phù hợp?' });
    expect(res.suggested_products.map((p) => p.slug)).toEqual([
      'thap-tru-cao-mong-meo',
      'bong-day-thung-cotton',
      'bo-day-dat-yem-nguc',
    ]);
    expect(res.suggestedAction.path).toBe('/cua-hang/thap-tru-cao-mong-meo');
  });

  test('TC-W4-17: Grooming reply recommending Cắt tỉa tạo kiểu + Botanica Spa prioritizes Đặt lịch Cắt tỉa tạo kiểu CTA', async () => {
    const services = [
      { service_id: 5, service_code: 'SP-01', slug: 'tam-ve-sinh', service_name: 'Tắm vệ sinh', category_name: 'Spa', service_kind: 'CARE', duration_minutes: 60, min_price: 120000, max_price: 270000 },
      { service_id: 6, service_code: 'SP-02', slug: 'cat-tia-tao-kieu', service_name: 'Cắt tỉa tạo kiểu', category_name: 'Spa', service_kind: 'CARE', duration_minutes: 90, min_price: 110000, max_price: 450000 },
    ];
    const products = [
      { product_id: 28, slug: 'sua-tam-botanica-spa-500ml', product_name: 'Sữa tắm thảo mộc yến mạch và oải hương Botanica Spa (500ml)', brand: 'Botanica', category_name: 'Chăm sóc & Vệ sinh', unit_name: 'Chai', unit_price: 185000, stock_quantity: 32, target_species_codes: 'DOG,CAT' },
    ];

    const mockPublicCtx = {
      getPublicContext: jest.fn().mockResolvedValue({
        settings: {},
        services,
        products,
        contextPrompt: '=== NGỮ CẢNH CÔNG KHAI ===',
      }),
      matchServices: (msg, list, opts) => matchSuggestedServices(msg, list, opts),
      matchServicesFromReply: (reply, list, opts) => matchServicesMentionedInReply(reply, list, opts),
      matchProducts: (msg, list, opts) => matchSuggestedProducts(msg, list, opts),
      matchProductsFromReply: (reply, list, opts) => matchProductsMentionedInReply(reply, list, opts),
    };

    const mockGemini = {
      generate: jest.fn().mockResolvedValue(
        'Animora gợi ý:\n1. **Cắt tỉa tạo kiểu**: 260.000đ.\n2. **Tắm vệ sinh**: 160.000đ.\nDùng thêm *Sữa tắm thảo mộc yến mạch và oải hương Botanica Spa* nhé!'
      ),
    };

    const ai = new AiService({}, mockGemini, mockPublicCtx, null);
    const res = await ai.quickChat({ message: 'bé của tôi muốn có vẻ ngoài đẹp hơn' });

    expect(res.suggested_services.map((s) => s.slug)).toEqual(['cat-tia-tao-kieu', 'tam-ve-sinh']);
    expect(res.suggested_products.map((p) => p.slug)).toEqual(['sua-tam-botanica-spa-500ml']);
    expect(res.suggestedActions).toEqual([
      {
        labelVi: 'Đặt lịch Cắt tỉa tạo kiểu',
        labelEn: 'Book Cắt tỉa tạo kiểu',
        path: '/dat-lich?service=cat-tia-tao-kieu',
      },
      {
        labelVi: 'Xem tại Cửa hàng Animora',
        labelEn: 'Browse Animora Shop',
        path: '/cua-hang/sua-tam-botanica-spa-500ml',
      },
    ]);
  });
});

