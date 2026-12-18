import { expect, test } from './qa';

const statusPath = '/api/v1/payments/payos/12345';
const statusEndpoint = `**${statusPath}`;

test('F08-H2 displays success when the PayOS status endpoint confirms payment', async ({ page }) => {
  await page.route(statusEndpoint, (route) => route.fulfill({
    json: { success: true, data: { orderCode: 12345, amount: 250000, status: 'PAID' } },
  }));

  await page.goto('/payment-result?orderCode=12345');

  await expect(page.getByRole('heading', { name: 'Thanh toán PayOS thành công' })).toBeVisible();
  await expect(page.getByText('250.000đ')).toBeVisible();
});

test('F08-E1 displays a cancelled PayOS return', async ({ page }) => {
  await page.goto('/payment-result?cancel=true');

  await expect(page.getByRole('heading', { name: 'Thanh toán chưa hoàn tất' })).toBeVisible();
  await expect(page.getByText('Bạn đã hủy phiên thanh toán PayOS VietQR.')).toBeVisible();
});

test.describe('PayOS verification outage', () => {
  test.use({ expectedUnavailablePath: statusPath });

  test('F08-N1 keeps payment unconfirmed when the status endpoint is unavailable', async ({ page }) => {
    await page.route(statusEndpoint, (route) => route.fulfill({ status: 503 }));

    await page.goto('/payment-result?orderCode=12345&status=PAID&code=00');

    await expect(page.getByRole('heading', { name: 'Đang chờ xác nhận PayOS' })).toBeVisible();
  });
});
