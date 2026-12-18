import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

let cachedSeedCredentials: Map<string, string> | null = null;

function loadSeedCredentialsFromSql(): Map<string, string> {
  if (cachedSeedCredentials) return cachedSeedCredentials;
  const map = new Map<string, string>();
  const candidates = [
    path.resolve(process.cwd(), '../backend/database/Animora.sql'),
    path.resolve(process.cwd(), 'backend/database/Animora.sql'),
  ];
  const sqlPath = candidates.find((candidate) => fs.existsSync(candidate));
  if (sqlPath) {
    const content = fs.readFileSync(sqlPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(
        /^--\s*\w+\s*\|\s*[^|]+\|\s*([^|\s]+)\s*\|\s*[^|]+\|\s*([^\s|]+)/
      );
      if (match) {
        map.set(match[1].toLowerCase(), match[2]);
      }
    }
  }
  cachedSeedCredentials = map;
  return map;
}

function resolveAccountCredential(envKey: string, email: string): string {
  const fromEnv = process.env[envKey];
  if (fromEnv) return fromEnv;
  const fromSeed = loadSeedCredentialsFromSql().get(email.toLowerCase());
  if (fromSeed) return fromSeed;
  throw new Error(
    `Missing E2E credential for ${email}. Set environment variable ${envKey} or ensure backend/database/Animora.sql is present.`
  );
}

function makeAccount(email: string, phone: string, envKey: string) {
  return {
    email,
    phone,
    get password(): string {
      return resolveAccountCredential(envKey, email);
    },
  };
}

export const COUNCIL_ACCOUNTS = {
  customer: makeAccount('user@animora.vn', '0901000001', 'E2E_CUSTOMER_PASSWORD'),
  customerPa2: makeAccount('minhanh@animora.vn', '0901234567', 'E2E_CUSTOMER_PASSWORD'),
  customerLocked: makeAccount('linhle.thaothao@gmail.com', '0912348899', 'E2E_CUSTOMER_PASSWORD'),
  customerPostpaidLocked: makeAccount('dangquocminh@gmail.com', '0988123990', 'E2E_CUSTOMER_PASSWORD'),
  receptionist: makeAccount('receptionist@animora.vn', '0909112334', 'E2E_RECEPTION_PASSWORD'),
  vet: makeAccount('vet@animora.vn', '0912345678', 'E2E_VET_PASSWORD'),
  careStaff: makeAccount('spa@animora.vn', '0938765432', 'E2E_SPA_PASSWORD'),
  manager: makeAccount('manager@animora.vn', '0908888999', 'E2E_MANAGER_PASSWORD'),
  supplier: makeAccount('supplier@animora.vn', '0902822445', 'E2E_SUPPLIER_PASSWORD'),
  admin: makeAccount('admin@animora.vn', '0900000001', 'E2E_ADMIN_PASSWORD'),
} as const;

export async function loginViaApi(page: Page, email: string, password: string) {
  const response = await page.request.post('/api/v1/auth/login', {
    data: { email, password },
  });
  expect(response.status(), `Login failed for ${email}`).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return body.data;
}

export async function loginViaUi(page: Page, email: string, password: string) {
  await page.goto('/dang-nhap');
  await page.getByLabel('Email hoặc Số điện thoại').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByTestId('login-submit-btn').click();
}

export async function logoutSession(page: Page) {
  await page.request.post('/api/v1/auth/logout').catch(() => {});
  await page.context().clearCookies();
}
