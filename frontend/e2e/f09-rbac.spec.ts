import { expect, test } from './qa';

for (const path of ['/admin', '/manager', '/expert', '/supplier', '/receptionist']) {
  test(`F09-E1 guest must sign in before entering ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL((url) =>
      url.pathname === '/login' && url.searchParams.get('continue') === path,
    );
    await expect(page.getByLabel('Email hoặc Số điện thoại')).toBeVisible();
  });
}

test('F09-E2 forbidden page explains the access denial', async ({ page }) => {
  await page.goto('/403');
  await expect(page.getByRole('heading', { name: /Oops!/i })).toBeVisible();
});
