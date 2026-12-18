import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STAFF_PORTRAITS,
  resolvePetSpeciesFallback,
  resolveStaffAvatarFallback,
} from './mediaFallbacks';
import { SHOP_PRODUCTS } from '@/data/shopData';

test('staff portraits are unique and every local staff/product/pet asset exists on disk', () => {
  const portraitValues = Object.values(STAFF_PORTRAITS);
  assert.equal(new Set(portraitValues).size, portraitValues.length);

  const publicDir = path.resolve(process.cwd(), 'public');
  for (const rel of portraitValues) {
    const abs = path.join(publicDir, rel.replace(/^\//, ''));
    assert.equal(fs.existsSync(abs), true, `Missing staff portrait: ${rel}`);
  }

  // Known clinic staff map to distinct portraits matching code/role
  const resolved = [
    resolveStaffAvatarFallback({ role: 'vet', staffCode: 'BS01', fullName: 'BS. Nguyễn Văn Tuấn Anh' }),
    resolveStaffAvatarFallback({ role: 'vet', staffCode: 'BS02', fullName: 'BS. Phan Thị Đình Thùy' }),
    resolveStaffAvatarFallback({ role: 'vet', staffCode: 'BS03', fullName: 'BS. Ngô Phước Toàn' }),
    resolveStaffAvatarFallback({ role: 'vet', staffCode: 'BS-776712', fullName: 'BS. Nguyễn Tuấn Anh' }),
    resolveStaffAvatarFallback({ role: 'care_staff', staffCode: 'NVCS01', fullName: 'Phan Thị Đình Thùy' }),
    resolveStaffAvatarFallback({ role: 'care_staff', staffCode: 'NVCS02', fullName: 'Nguyễn Văn Tuấn Anh' }),
    resolveStaffAvatarFallback({ role: 'receptionist', staffCode: 'LT01', fullName: 'LT. Phan Thị Đình Thùy' }),
  ];
  assert.equal(new Set(resolved).size, resolved.length);
});

test('shop products have no duplicate thumbnails across rx/vaccine items and all local images exist', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const primaryImages = SHOP_PRODUCTS.map((p) => p.image);
  assert.equal(new Set(primaryImages).size, primaryImages.length);

  for (const p of SHOP_PRODUCTS) {
    assert.notEqual(
      p.image,
      '/assets/products/gallery-nutrition-detail.jpg',
      `Product ${p.id} must not use nutrition infographic as primary image`
    );
    const abs = path.join(publicDir, p.image.replace(/^\//, ''));
    assert.equal(fs.existsSync(abs), true, `Missing product image for ${p.id}: ${p.image}`);
  }
});

test('species pet fallbacks distribute across multiple distinct images by seed', () => {
  const dogImages = new Set(
    ['pet-1', 'pet-2', 'pet-3', 'pet-4', 'pet-5'].map((id) =>
      resolvePetSpeciesFallback('Chó', id)
    )
  );
  const catImages = new Set(
    ['cat-1', 'cat-2', 'cat-3', 'cat-4'].map((id) =>
      resolvePetSpeciesFallback('Mèo', id)
    )
  );
  assert.ok(dogImages.size >= 3);
  assert.ok(catImages.size >= 3);
});
