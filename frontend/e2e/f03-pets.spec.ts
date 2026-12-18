import { expect, test } from './qa';

test('F03-E1 sends a guest to login and preserves the pet profile destination', async ({ page }) => {
  await page.goto('/ho-so-thu-cung');
  await expect(page).toHaveURL(/\/login\?continue=%2Fho-so-thu-cung$/);
  await expect(page.getByLabel('Email hoặc Số điện thoại')).toBeVisible();
});
