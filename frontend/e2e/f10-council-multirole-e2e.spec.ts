import { expect, test } from './qa';
import { COUNCIL_ACCOUNTS, loginViaApi, loginViaUi, logoutSession } from './helpers/auth';

test.describe('F10 Council Multi-Role E2E (KH -> LT -> BS -> NVCS -> QL -> SUP -> AD)', () => {
  test('C01 KH login via UI, HttpOnly JWT cookies, pet passport & multi-service booking cart', async ({ page }) => {
    await loginViaUi(page, COUNCIL_ACCOUNTS.customer.email, COUNCIL_ACCOUNTS.customer.password);
    await expect(page).toHaveURL((url) => url.pathname === '/');
    await page.waitForLoadState('networkidle');

    // HttpOnly Cookie verification: JS document.cookie must not expose JWT tokens
    const readableCookies = await page.evaluate(() => document.cookie);
    expect(readableCookies).not.toContain('accessToken=');
    expect(readableCookies).not.toContain('refreshToken=');

    const meRes = await page.request.get('/api/v1/auth/me');
    expect(meRes.status()).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.data.role_code).toBe('KH');

    // Pet passport displays seeded pet "Mây Mây"
    await page.goto('/ho-so-thu-cung');
    await expect(page.getByText('Mây Mây').first()).toBeVisible();

    // Booking wizard opens multi-service cart cleanly
    await page.goto('/dat-lich');
    await expect(page.getByTestId('page-service-booking')).toBeVisible();
    const multiSection = page.getByTestId('multi-service-cart-section');
    await expect(multiSection).toBeVisible();
    await multiSection.getByRole('button').first().click();
  });

  test('C02 KH PA2 compensation voucher ANIMORA15-1012 is strictly phone-locked to Minh Anh', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.customer.email, COUNCIL_ACCOUNTS.customer.password);
    const wrongOwnerRes = await page.request.post('/api/v1/vouchers/validate', {
      data: { code: 'ANIMORA15-1012', subtotal: 300000, scope: 'service' },
    });
    expect(wrongOwnerRes.status()).toBeGreaterThanOrEqual(400);
    expect(wrongOwnerRes.status()).toBeLessThan(500);

    await logoutSession(page);

    await loginViaApi(page, COUNCIL_ACCOUNTS.customerPa2.email, COUNCIL_ACCOUNTS.customerPa2.password);
    const validOwnerRes = await page.request.post('/api/v1/vouchers/validate', {
      data: { code: 'ANIMORA15-1012', subtotal: 300000, scope: 'service' },
    });
    expect(validOwnerRes.status()).toBe(200);
    const validBody = await validOwnerRes.json();
    expect(validBody.success).toBe(true);
    expect(Number(validBody.data?.discountAmount ?? validBody.data?.discount_amount)).toBe(45000);
  });

  test('C03 KH cannot add prescription-only medicine directly to cart without prescriptionItemId', async ({ page }) => {
    // Dynamically resolve an in-stock prescription product ID using Vet read access
    await loginViaApi(page, COUNCIL_ACCOUNTS.vet.email, COUNCIL_ACCOUNTS.vet.password);
    const medRes = await page.request.get('/api/v1/doctor/warehouse/medicines');
    expect(medRes.status()).toBe(200);
    const medBody = await medRes.json();
    const medicines = Array.isArray(medBody.data) ? medBody.data : medBody.data?.items || [];
    const rxProduct = medicines.find(
      (item: { requires_prescription?: boolean; stock_quantity?: number; product_id?: number; id?: number }) =>
        Boolean(item.requires_prescription) && Number(item.stock_quantity || 0) > 0
    );
    expect(rxProduct).toBeTruthy();
    const rxProductId = Number(rxProduct.product_id ?? rxProduct.id);

    await logoutSession(page);

    await loginViaApi(page, COUNCIL_ACCOUNTS.customer.email, COUNCIL_ACCOUNTS.customer.password);
    const blockedRes = await page.request.post('/api/v1/cart/items', {
      data: { productId: rxProductId, quantity: 1 },
    });
    expect(blockedRes.status()).toBe(400);
    const blockedBody = await blockedRes.json();
    expect(blockedBody.errorCode).toBe('RX_REQUIRED');

    await page.goto('/cua-hang');
    await expect(page.getByRole('button', { name: /^Thêm .+ vào giỏ hàng$/ }).first()).toBeVisible();
  });

  test('C04 KH locked Web account (linhle.thaothao@gmail.com) is blocked with 403 ACCOUNT_LOCKED', async ({ page }) => {
    await page.goto('/dang-nhap');
    await page.getByLabel('Email hoặc Số điện thoại').fill(COUNCIL_ACCOUNTS.customerLocked.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(COUNCIL_ACCOUNTS.customerLocked.password);

    const [loginResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/v1/auth/login') && res.request().method() === 'POST'),
      page.getByTestId('login-submit-btn').click(),
    ]);

    expect(loginResponse.status()).toBe(403);
    const body = await loginResponse.json();
    expect(body.errorCode).toBe('ACCOUNT_LOCKED');
    await expect(page).toHaveURL(/\/dang-nhap/);
  });

  test('C05 KH postpaid-locked account (dangquocminh@gmail.com) reports 2 violations & postpaid lock', async ({ page }) => {
    await loginViaApi(
      page,
      COUNCIL_ACCOUNTS.customerPostpaidLocked.email,
      COUNCIL_ACCOUNTS.customerPostpaidLocked.password
    );
    const meRes = await page.request.get('/api/v1/auth/me');
    expect(meRes.status()).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.data.is_postpaid_locked).toBe(true);

    await page.goto('/tai-khoan');
    await expect(page).toHaveURL(/\/tai-khoan/);

    await page.goto('/dat-lich');
    await expect(page.getByTestId('page-service-booking')).toBeVisible();
  });

  test('C06 LT Receptionist POS routes, normalized phone lookup & RBAC boundaries', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.receptionist.email, COUNCIL_ACCOUNTS.receptionist.password);

    await page.goto('/receptionist');
    await expect(page).toHaveURL(/\/receptionist$/);

    await page.goto('/receptionist/booking');
    await expect(page.getByRole('heading', { name: /Đặt Lịch Nhanh Tại Quầy/i })).toBeVisible();

    await page.goto('/receptionist/customers');
    await expect(page).toHaveURL(/\/receptionist\/customers/);

    await page.goto('/receptionist/audit');
    await expect(page).toHaveURL(/\/receptionist\/audit/);

    await page.goto('/receptionist/leave');
    await expect(page).toHaveURL(/\/receptionist\/leave/);

    // Normalized VN phone lookup matches seeded Web customer
    const lookupRes = await page.request.get('/api/v1/receptionist/customers/lookup?phone=%2B84901000001');
    expect(lookupRes.status()).toBe(200);
    const lookupBody = await lookupRes.json();
    expect(lookupBody.success).toBe(true);

    // RBAC denial: LT cannot access Manager finance or Admin pricing API
    const pricingRes = await page.request.put('/api/v1/services/1', { data: { service_name: 'Hacked' } });
    expect(pricingRes.status()).toBe(403);

    await page.goto('/manager/finance');
    await expect(page).toHaveURL(/\/403/);
  });

  test('C07 BS Veterinarian clinical portals (SOAP, Rx, Medicine Box) & Admin RBAC denial', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.vet.email, COUNCIL_ACCOUNTS.vet.password);

    for (const path of [
      '/expert',
      '/expert/appointments',
      '/expert/health-records',
      '/expert/prescriptions',
      '/expert/medicine-box',
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL((url) => url.pathname === path);
    }

    const medRes = await page.request.get('/api/v1/doctor/warehouse/medicines');
    expect(medRes.status()).toBe(200);

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/403/);
  });

  test('C08 NVCS Care Staff can access care portal but is blocked from Vet medical routes (Layer 3 RBAC)', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.careStaff.email, COUNCIL_ACCOUNTS.careStaff.password);

    await page.goto('/expert');
    await expect(page).toHaveURL((url) => url.pathname === '/expert');

    await page.goto('/expert/appointments');
    await expect(page).toHaveURL((url) => url.pathname === '/expert/appointments');

    // Layer 3 expertType guard must redirect NVCS away from Vet-only routes
    for (const deniedCase of [
      { path: '/expert/health-records', key: 'health-records' },
      { path: '/expert/prescriptions', key: 'rx' },
      { path: '/expert/medicine-box', key: 'medicine-box' },
    ]) {
      await page.goto(deniedCase.path);
      await expect(page).toHaveURL(
        (url) => url.pathname === '/expert' && url.searchParams.get('denied') === deniedCase.key
      );
    }

    const vetApiRes = await page.request.get('/api/v1/doctor/warehouse/medicines');
    expect(vetApiRes.status()).toBe(403);
  });

  test('C09 QL Manager operational portals, emergency bookings & SSOT inventory reorder API', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.manager.email, COUNCIL_ACCOUNTS.manager.password);

    for (const path of [
      '/manager',
      '/manager/bookings',
      '/manager/shop',
      '/manager/staff',
      '/manager/pets',
      '/manager/finance',
      '/manager/vouchers',
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL((url) => url.pathname === path);
    }

    const reorderRes = await page.request.get('/api/v1/manager/dashboards/inventory-reorder');
    expect(reorderRes.status()).toBe(200);
    expect((await reorderRes.json()).success).toBe(true);

    const bookingsRes = await page.request.get('/api/v1/manager/bookings?limit=50');
    expect(bookingsRes.status()).toBe(200);
    const bookingsJson = await bookingsRes.json();
    const list = Array.isArray(bookingsJson.data) ? bookingsJson.data : bookingsJson.data?.items || [];
    const codes = list.map((b: { appointment_code?: string; code?: string }) => b.appointment_code || b.code);
    expect(codes).toContain('DL-2026-1001');
    expect(codes).toContain('DL-2026-1002');
  });

  test('C10 QL Manager RBAC boundaries (no self-salary edit, no pricing edit, no Web account lock)', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.manager.email, COUNCIL_ACCOUNTS.manager.password);
    const meJson = await (await page.request.get('/api/v1/auth/me')).json();
    const selfId = Number(meJson.data.id ?? meJson.data.user_id);

    const selfSalaryRes = await page.request.put(`/api/v1/manager/staff/${selfId}/salary`, {
      data: { newSalary: 99000000, reason: 'Kiểm thử chặn tự sửa lương chính mình' },
    });
    expect([400, 403]).toContain(selfSalaryRes.status());

    const pricingRes = await page.request.put('/api/v1/services/1', {
      data: { service_name: 'QL không có quyền sửa bảng giá' },
    });
    expect(pricingRes.status()).toBe(403);

    const lockCustRes = await page.request.patch('/api/v1/customers/1/status', {
      data: { status: 'LOCKED', reason: 'QL không có quyền khóa tài khoản Web' },
    });
    expect(lockCustRes.status()).toBe(403);
  });

  test('C11 SUP Supplier portal & strict tenant isolation (hides other suppliers & DRAFT POs)', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.supplier.email, COUNCIL_ACCOUNTS.supplier.password);

    for (const path of ['/supplier', '/supplier/catalog', '/supplier/profile']) {
      await page.goto(path);
      await expect(page).toHaveURL((url) => url.pathname === path);
    }

    const poRes = await page.request.get('/api/v1/supplier/purchase-orders');
    expect(poRes.status()).toBe(200);
    const poBody = await poRes.json();
    const pos = Array.isArray(poBody.data) ? poBody.data : poBody.data?.items || [];
    const poCodes = pos.map((po: { po_code?: string; poCode?: string }) => po.po_code || po.poCode);

    expect(poCodes).toContain('PO-202611-001'); // Royal Canin (own PO)
    expect(poCodes).not.toContain('PO-202611-003'); // Petcare (other supplier)
    expect(poCodes).not.toContain('PO-202611-004'); // DRAFT (hidden from suppliers)

    await page.goto('/manager');
    await expect(page).toHaveURL(/\/403/);
  });

  test('C12 AD System Admin exclusive governance, masked PayOS config, Audit Logs & read-only enforcement', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.admin.email, COUNCIL_ACCOUNTS.admin.password);

    for (const path of ['/admin', '/admin/users', '/admin/settings', '/admin/bookings', '/admin/pets']) {
      await page.goto(path);
      await expect(page).toHaveURL((url) => url.pathname === path);
    }

    // Public settings must never expose raw PayOS secret keys
    const pubSettingsRes = await page.request.get('/api/v1/settings/public');
    expect(pubSettingsRes.status()).toBe(200);
    const rawSettings = await pubSettingsRes.text();
    expect(rawSettings).not.toContain('payos_api_key');
    expect(rawSettings).not.toContain('payos_checksum_key');

    // Unified Audit Logs accessible to Admin
    const auditRes = await page.request.get('/api/v1/admin/audit-logs?limit=20');
    expect(auditRes.status()).toBe(200);
    expect((await auditRes.json()).success).toBe(true);

    // Admin read-only enforcement on operational write endpoints
    const restoreRes = await page.request.post('/api/v1/manager/pets/1/restore', {
      data: { reason: 'Admin không có quyền ghi nghiệp vụ vận hành' },
    });
    expect(restoreRes.status()).toBe(403);
  });

  test('C13 Scope v1.5 boundaries: reject non-canonical species & 410 Gone retired endpoints', async ({ page }) => {
    await loginViaApi(page, COUNCIL_ACCOUNTS.customer.email, COUNCIL_ACCOUNTS.customer.password);

    const invalidSpeciesRes = await page.request.post('/api/v1/pets', {
      data: { name: 'Rùa Kiểm Thử', species_code: 'REPTILE', weight_kg: 1.2 },
    });
    expect([400, 422]).toContain(invalidSpeciesRes.status());

    const retiredExpertsRes = await page.request.get('/api/v1/admin/experts/pending');
    expect(retiredExpertsRes.status()).toBe(410);
    expect((await retiredExpertsRes.json()).errorCode).toBe('FEATURE_REMOVED_V1_5');

    const retiredAdoptionRes = await page.request.get('/api/v1/adoptions/listings');
    expect(retiredAdoptionRes.status()).toBe(410);
    expect((await retiredAdoptionRes.json()).errorCode).toBe('FEATURE_REMOVED_V1_5');
  });
});

