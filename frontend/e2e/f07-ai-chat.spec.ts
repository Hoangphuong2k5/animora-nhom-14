import type { Page } from '@playwright/test';
import { expect, test } from './qa';

async function mockCustomerSession(page: Page) {
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({
    headers: {
      'access-control-allow-origin': new URL(page.url()).origin,
      'access-control-allow-credentials': 'true',
    },
    json: { success: true, data: { id: 1, role: 'customer', fullName: 'Chat Test Customer' } },
  }));
}

test('F07-H2 guest chat returns a direct reply', async ({ request }) => {
  test.skip(process.env.ANIMORA_QA_LIVE_AI !== '1', 'Requires a configured Gemini test account');
  const response = await request.post('/api/v1/ai/chat', {
    data: { message: 'Chó con 2 tháng tuổi nên ăn gì?' },
  });

  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  expect(body.data.reply).toBeTruthy();
});

test('F07-H2 chat widget displays the answer returned by the API', async ({ page }) => {
  const question = 'Làm sao giúp chó vận động trong nhà?';
  const answer = 'Bạn có thể cho bé chơi trò tìm đồ chơi giấu quanh phòng.';

  await mockCustomerSession(page);
  await page.route('**/api/v1/ai/chat', async (route) => {
    expect(route.request().postDataJSON().prompt).toBe(question);
    await route.fulfill({
      headers: {
        'access-control-allow-origin': new URL(page.url()).origin,
        'access-control-allow-credentials': 'true',
      },
      json: {
        success: true,
        data: { reply: answer, content: answer, degraded: false, suggestedAction: null },
      },
    });
  });

  await page.goto('/cua-hang');
  await page.getByTestId('ai-chatbox-toggle-btn').click();
  await page.getByTestId('ai-chatbox-input').fill(question);
  await page.getByTestId('ai-chatbox-send-btn').click();

  const chatbox = page.getByTestId('ai-pet-chatbox');
  await expect(chatbox.getByText(answer, { exact: true })).toBeVisible();
  await expect(chatbox.getByRole('button', { name: 'Đặt lịch khám', exact: true })).toHaveCount(0);
});

test.describe('Chat API outage', () => {
  const chatPath = '/api/v1/ai/chat';
  test.use({ expectedUnavailablePath: chatPath });

  test('F07 a disease question opens the booking form with a vet checkup selected', async ({ page }) => {
    await mockCustomerSession(page);
    await page.route(`**${chatPath}`, (route) => route.fulfill({
      status: 503,
      headers: {
        'access-control-allow-origin': new URL(page.url()).origin,
        'access-control-allow-credentials': 'true',
      },
    }));

    await page.goto('/cua-hang');
    await page.getByTestId('ai-chatbox-toggle-btn').click();
    await page.getByTestId('ai-chatbox-input').fill('Các bệnh thường gặp ở mèo là gì?');
    await page.getByTestId('ai-chatbox-send-btn').click();

    await page.getByTestId('ai-pet-chatbox').getByRole('button', { name: 'Đặt lịch khám', exact: true }).click();

    await expect(page).toHaveURL((url) =>
      url.pathname === '/dat-lich' && url.searchParams.get('service') === 'kham-tong-quat'
    );
    await expect(page.getByTestId('page-service-booking')).toBeVisible();
    await expect(page.getByTestId('service-option-kham-tong-quat').getByRole('radio')).toBeChecked();
  });
});

test('F07-N1 guest cannot create a persistent conversation', async ({ request }) => {
  const response = await request.post('/api/v1/ai/conversations', {
    data: { title: 'Cuộc trò chuyện mới' },
  });

  expect(response.status()).toBe(401);
});
