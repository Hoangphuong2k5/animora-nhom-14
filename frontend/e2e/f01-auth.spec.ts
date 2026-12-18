import { expect, test } from './qa';

test('F01-E1 empty login shows a validation message', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByLabel('Email hoặc Số điện thoại')).toBeVisible();
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toBeVisible();
  await page.getByTestId('login-submit-btn').click();
  await expect(page.getByText('Vui lòng nhập đầy đủ Email/Số điện thoại và mật khẩu.')).toBeVisible();
});

test('F01-H4 registration form displays account fields', async ({ page }) => {
  await page.goto('/register');
  await expect(page.getByLabel(/họ và tên|họ tên/i)).toBeVisible();
  await expect(page.getByLabel(/số điện thoại/i)).toBeVisible();
});
