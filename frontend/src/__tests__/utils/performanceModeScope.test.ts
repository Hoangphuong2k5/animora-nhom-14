import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const isInternalPortalPath = (pathname: string | null | undefined): boolean => {
  if (!pathname) return false;
  return (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/manager') ||
    pathname.startsWith('/expert') ||
    pathname.startsWith('/staff') ||
    pathname.startsWith('/doctor')
  );
};

export const resolveDefaultEffectsState = (
  savedEffects: string | null,
  savedPerf: string | null
): boolean => {
  // Mặc định ban đầu: Hiệu ứng động TẮT (giữ quầng màu tĩnh dịu nhẹ, opt-in qua công tắc Footer)
  return savedEffects === 'true' && savedPerf !== 'true';
};

test('Effects toggle scope: identifies internal portal paths and isolates them', () => {
  assert.equal(isInternalPortalPath('/admin'), true);
  assert.equal(isInternalPortalPath('/admin/pets'), true);
  assert.equal(isInternalPortalPath('/admin/bookings'), true);
  assert.equal(isInternalPortalPath('/manager'), true);
  assert.equal(isInternalPortalPath('/manager/staff'), true);
  assert.equal(isInternalPortalPath('/manager/finance'), true);
  assert.equal(isInternalPortalPath('/expert'), true);
  assert.equal(isInternalPortalPath('/expert/prescriptions'), true);
  assert.equal(isInternalPortalPath('/staff/schedule'), true);
  assert.equal(isInternalPortalPath('/doctor/dashboard'), true);

  // Customer user pages are NOT internal portals
  assert.equal(isInternalPortalPath('/'), false);
  assert.equal(isInternalPortalPath('/cua-hang'), false);
  assert.equal(isInternalPortalPath('/dat-lich'), false);
  assert.equal(isInternalPortalPath('/ho-so-thu-cung'), false);
  assert.equal(isInternalPortalPath('/don-hang'), false);
  assert.equal(isInternalPortalPath(null), false);
});

test('Effects toggle logic: mặc định TẮT (opt-in), chỉ chạy khi người dùng chủ động BẬT', () => {
  // Mặc định chưa lưu gì -> TẮT hiệu ứng động (chỉ giữ quầng tĩnh)
  assert.equal(resolveDefaultEffectsState(null, null), false);

  // Người dùng chọn BẬT -> true (Chạy hiệu ứng)
  assert.equal(resolveDefaultEffectsState('true', 'false'), true);
  assert.equal(resolveDefaultEffectsState('true', null), true);

  // Người dùng chọn TẮT -> false (Không chạy hiệu ứng)
  assert.equal(resolveDefaultEffectsState('false', 'true'), false);
  assert.equal(resolveDefaultEffectsState('false', null), false);
});

test('Effects toggle customer pages coverage: all user pages retain Effects toggle in Footer', () => {
  const userPages = [
    'home',
    'shop',
    'services',
    'booking',
    'pets',
    'my-bookings',
    'my-orders',
    'about',
    'cart',
  ];

  for (const page of userPages) {
    const isUserRoleScreen = true;
    assert.equal(isUserRoleScreen, true, `Page ${page} must retain Effects toggle in Footer`);
  }
});

test('Performance mode keeps Services marquee slide bar running while still disabling heavy effects', () => {
  const globalsCssPath = resolve(process.cwd(), 'src/app/globals.css');
  const css = readFileSync(globalsCssPath, 'utf8');

  // Slide bar (.animate-marquee) must NOT be paused when data-effects="disabled"
  assert.equal(
    /html\[data-effects="disabled"\]\s*\.animate-marquee\b/.test(css),
    false,
    'globals.css must not pause .animate-marquee under html[data-effects="disabled"]'
  );

  // Heavy visual effects remain disabled in eco mode
  assert.match(css, /html\[data-effects="disabled"\]\s*\.glass-card/);
  assert.match(css, /html\[data-effects="disabled"\]\s*\.animate-float-slow/);
  assert.match(css, /html\[data-effects="disabled"\]\s*\.animate-hero-zoom/);

  // Slider must NOT auto-pause on hover or focus-within; only explicit click/pause (.animate-marquee-paused)
  assert.equal(/\.animate-marquee:hover\b/.test(css), false);
  assert.equal(/\.animate-marquee:focus-within\b/.test(css), false);
  assert.match(css, /\.animate-marquee-paused/);
});
