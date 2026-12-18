import { expect, test } from './qa';

test('F06-N2 retired adoption feature returns the documented API response and a 404 page', async ({ page, request }) => {
  const response = await request.get('/api/v1/adoptions/listings?limit=50');
  expect(response.status()).toBe(410);
  expect((await response.json()).errorCode).toBe('FEATURE_REMOVED_V1_5');

  await page.goto('/nhan-nuoi');
  await expect(page.getByRole('heading', { name: '404 - Không tìm thấy trang' })).toBeVisible();
});
