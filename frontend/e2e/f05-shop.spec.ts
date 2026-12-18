import { expect, test } from './qa';

test('F05-H1 shop catalog displays products', async ({ page, request }) => {
  const response = await request.get('/api/v1/products');
  expect(response.status()).toBe(200);
  expect((await response.json()).success).toBe(true);

  await page.goto('/cua-hang');
  await expect(page.getByRole('button', { name: /^Thêm .+ vào giỏ hàng$/ }).first()).toBeVisible();
});

test('F05-E3 guest can browse local cart and must sign in only at checkout', async ({ page }) => {
  await page.goto('/gio-hang');
  await expect(page).toHaveURL(/\/gio-hang$/);

  await page.goto('/thanh-toan');
  await expect(page).toHaveURL(/\/login\?continue=%2Fthanh-toan$/);
  await expect(page.getByLabel('Email hoặc Số điện thoại')).toBeVisible();
});
