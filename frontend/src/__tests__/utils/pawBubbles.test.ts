import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getBubbleCount,
  generateBubbleSeeds,
  calculateCursorPush,
  isPointNearBubble,
  generateBurstParticles,
  isInternalPortalRoute,
  isContentDenseCustomerRoute,
  getBubbleLayerOpacity,
  shouldPopBubbleFromTarget,
} from '@/utils/pawBubbles';

describe('pawBubbles logic tests', () => {
  test('getBubbleCount returns correct count per responsive breakpoint', () => {
    // Reduced motion override
    assert.equal(getBubbleCount(1440, true), 6);
    assert.equal(getBubbleCount(768, true), 6);
    assert.equal(getBubbleCount(375, true), 6);

    // Desktop (>1024)
    assert.equal(getBubbleCount(1440, false), 18);
    assert.equal(getBubbleCount(1025, false), 18);

    // Tablet (640 - 1024)
    assert.equal(getBubbleCount(1024, false), 12);
    assert.equal(getBubbleCount(768, false), 12);
    assert.equal(getBubbleCount(640, false), 12);

    // Mobile (<640)
    assert.equal(getBubbleCount(639, false), 8);
    assert.equal(getBubbleCount(375, false), 8);
  });

  test('generateBubbleSeeds generates proper size ranges, rise times and styles', () => {
    const seeds = generateBubbleSeeds(18);
    assert.equal(seeds.length, 18);

    seeds.forEach((seed) => {
      // Check sizes bounded between 18 and 72
      assert.ok(seed.size >= 18 && seed.size <= 72, `Size ${seed.size} should be 18-72`);
      // Check rise duration between 14 and 28
      assert.ok(seed.riseDuration >= 13 && seed.riseDuration <= 30, `Rise ${seed.riseDuration} should be ~14-28s`);
      // Check styles
      assert.ok(['dog', 'cat', 'round'].includes(seed.pawStyle));
      // Check initial X percent
      assert.ok(seed.initialXPercent >= 0 && seed.initialXPercent <= 100);
      // Check colors
      assert.ok(['pink', 'coral', 'wine'].includes(seed.colorType));
    });
  });

  test('calculateCursorPush pushes bubble away smoothly within maxDistance', () => {
    // Within 90px
    const push = calculateCursorPush(100, 100, 120, 100, 90);
    assert.ok(push.pushX < 0, 'Should push to the left since mouse is to the right');
    assert.equal(Math.round(push.pushY), 0);
    assert.ok(push.distance < 90);

    // Outside 90px
    const outsidePush = calculateCursorPush(100, 100, 250, 250, 90);
    assert.equal(outsidePush.pushX, 0);
    assert.equal(outsidePush.pushY, 0);
  });

  test('isPointNearBubble accurately detects tap/click inside bubble radius', () => {
    // Direct center click
    assert.equal(isPointNearBubble(50, 50, 50, 50, 30), true);

    // Click near rim
    assert.equal(isPointNearBubble(60, 50, 50, 50, 30), true);

    // Click far away
    assert.equal(isPointNearBubble(150, 150, 50, 50, 30), false);
  });

  test('generateBurstParticles generates 3 distinct particles', () => {
    const particles = generateBurstParticles('#FF7F6B');
    assert.equal(particles.length, 3);
    assert.equal(particles[0].color, '#FF7F6B');
    assert.ok(particles[0].dx !== 0 || particles[0].dy !== 0);
  });

  test('isInternalPortalRoute consistently isolates all staff & portal paths', () => {
    for (const path of [
      '/admin',
      '/admin/pets',
      '/manager',
      '/manager/finance',
      '/expert',
      '/supplier',
      '/receptionist',
      '/staff/schedule',
      '/doctor',
      '/vet',
    ]) {
      assert.equal(isInternalPortalRoute(path), true, `Expected ${path} to be internal portal`);
    }

    for (const path of ['/', '/cua-hang', '/dich-vu', '/dat-lich', '/ho-so-thu-cung', null, undefined]) {
      assert.equal(isInternalPortalRoute(path), false, `Expected ${String(path)} to be customer route`);
    }
  });

  test('isContentDenseCustomerRoute & getBubbleLayerOpacity soften bubbles on transactional pages', () => {
    assert.equal(isContentDenseCustomerRoute('/'), false);
    assert.equal(isContentDenseCustomerRoute('/ve-chung-toi'), false);
    assert.equal(isContentDenseCustomerRoute('/cua-hang'), true);
    assert.equal(isContentDenseCustomerRoute('/cua-hang/hat-nutripet'), true);
    assert.equal(isContentDenseCustomerRoute('/thanh-toan'), true);
    assert.equal(isContentDenseCustomerRoute('/dat-lich'), true);
    assert.equal(isContentDenseCustomerRoute('/ho-so-thu-cung'), true);

    const homeLight = getBubbleLayerOpacity({ pathname: '/', darkMode: false });
    const homeDark = getBubbleLayerOpacity({ pathname: '/', darkMode: true });
    const shopLight = getBubbleLayerOpacity({ pathname: '/cua-hang', darkMode: false });
    const shopDark = getBubbleLayerOpacity({ pathname: '/cua-hang', darkMode: true });

    assert.ok(homeLight <= 0.6 && homeLight > shopLight);
    assert.ok(homeDark <= 0.55 && homeDark > shopDark);
    assert.ok(shopLight <= 0.35);
    assert.ok(shopDark <= 0.3);
  });

  test('shouldPopBubbleFromTarget only allows pops on empty canvas, never on cards or controls', () => {
    const fakeCardChild = {
      closest: (selector: string) => (selector.includes('article') ? {} : null),
    };
    const fakeButton = {
      closest: (selector: string) => (selector.includes('button') ? {} : null),
    };
    const fakeEmptyBackground = {
      closest: () => null,
    };

    assert.equal(shouldPopBubbleFromTarget(fakeCardChild), false);
    assert.equal(shouldPopBubbleFromTarget(fakeButton), false);
    assert.equal(shouldPopBubbleFromTarget(fakeEmptyBackground), true);
    assert.equal(shouldPopBubbleFromTarget(null), true);
  });

  test('background effect layers stay strictly behind main content and sticky layout uses overflow-x-clip', () => {
    const rootDir = process.cwd();
    const layoutSrc = readFileSync(resolve(rootDir, 'src/app/layout.tsx'), 'utf8');
    const bubbleSrc = readFileSync(resolve(rootDir, 'src/components/pet/PawBubbleLayer.tsx'), 'utf8');
    const trailSrc = readFileSync(resolve(rootDir, 'src/components/pet/CursorPawTrail.tsx'), 'utf8');
    const appSrc = readFileSync(resolve(rootDir, 'src/components/AnimoraApp.tsx'), 'utf8');

    // PawBubbleLayer must be z-[1] (behind z-10 content), never z-20
    assert.equal(/\bz-20\b/.test(bubbleSrc), false, 'PawBubbleLayer must not use z-20 above content');
    assert.match(bubbleSrc, /z-\[1\]/);

    // CursorPawTrail must be z-[2] (behind z-10 content), never z-30
    assert.equal(/\bz-30\b/.test(trailSrc), false, 'CursorPawTrail must not use z-30 above content');
    assert.match(trailSrc, /z-\[2\]/);

    // Root layout renders ClientVisualEffects before z-10 content wrapper and uses overflow-x-clip
    const effectsIdx = layoutSrc.indexOf('<ClientVisualEffects />');
    const contentIdx = layoutSrc.indexOf('relative z-10');
    assert.ok(effectsIdx > 0 && contentIdx > effectsIdx, 'ClientVisualEffects must precede z-10 content wrapper');
    assert.equal(layoutSrc.includes('overflow-x-hidden'), false, 'Root layout must use overflow-x-clip so sticky elements work');
    assert.match(layoutSrc, /overflow-x-clip/);

    // AnimoraApp wrapper must not cover background layers with solid var(--bg)
    assert.equal(appSrc.includes("backgroundColor: 'var(--bg)'"), false, 'AnimoraApp root must stay transparent over body --bg');
  });
});
