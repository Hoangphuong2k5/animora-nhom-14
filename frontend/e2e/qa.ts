import AxeBuilder from '@axe-core/playwright';
import { expect, test as base } from '@playwright/test';

type QaOptions = { expectedUnavailablePath: string | undefined };

export const test = base.extend<QaOptions>({
  expectedUnavailablePath: [undefined, { option: true }],
  page: async ({ expectedUnavailablePath, page }, runTestWithPage, testInfo) => {
    const errors: string[] = [];
    const isExpectedOutage = (url: string) =>
      expectedUnavailablePath && url && new URL(url).pathname === expectedUnavailablePath;

    // Prevent external Google Identity Services origin/CORS noise from failing local E2E runs
    await page.route('https://accounts.google.com/gsi/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
    );

    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (/^Failed to load resource:.*\b4\d\d\b/.test(text)) return;
      if (/^Failed to load resource:.*\b503\b/.test(text) &&
          isExpectedOutage(message.location().url)) return;
      errors.push(text);
    });
    page.on('response', (response) => {
      if (response.status() < 500) return;
      if (response.status() === 503 && isExpectedOutage(response.url())) return;
      errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`);
    });

    await runTestWithPage(page);
    if (testInfo.status !== 'passed') return;

    const audit = await new AxeBuilder({ page }).analyze();
    const findings = audit.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      targets: nodes.map((node) => node.target),
    }));
    await testInfo.attach('axe-findings', {
      body: JSON.stringify(findings, null, 2),
      contentType: 'application/json',
    });
    expect.soft(errors, 'browser errors and unexpected 5xx responses').toEqual([]);
    expect.soft(findings.filter(({ impact }) => impact === 'critical')).toEqual([]);
  },
});

export { expect };
