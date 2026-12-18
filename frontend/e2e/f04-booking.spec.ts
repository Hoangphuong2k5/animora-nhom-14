import { expect, test } from './qa';

test('F04-E1 guest can browse booking services and time slots before sign-in', async ({ page }) => {
  await page.goto('/dat-lich');
  await expect(page.getByTestId('page-service-booking')).toBeVisible();
  await expect(page.getByTestId('guest-pet-selector')).toBeVisible();
});

test('F04-E3 guest can access public booking lookup by code and phone', async ({ page }) => {
  await page.goto('/lich-hen');
  await expect(page.getByTestId('visitor-lookup-card')).toBeVisible();
  await expect(page.getByTestId('lookup-code-input')).toBeVisible();
  await expect(page.getByTestId('lookup-phone-input')).toBeVisible();
});
