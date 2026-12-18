import { expect, test } from './qa';

test('F02-H1 F02-E1 service catalog loads and shows an unmatched search', async ({ page, request }) => {
  const response = await request.get('/api/v1/services');
  expect(response.status()).toBe(200);
  expect((await response.json()).success).toBe(true);

  await page.goto('/dich-vu');
  const search = page.getByRole('textbox', { name: 'Tìm kiếm dịch vụ' });
  await expect(search).toBeVisible();
  await expect(page.getByText(/^[1-9]\d* dịch vụ$/).first()).toBeVisible();
  await search.fill('animora-no-matching-service-285');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy dịch vụ phù hợp' })).toBeVisible();
});
