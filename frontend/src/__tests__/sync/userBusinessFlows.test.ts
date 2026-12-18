import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SERVICES_DATA,
  resolveServicePaymentTiming,
} from '@/data/servicesData';
import {
  doesOrderBelongToUser,
  getOrderStatusLabel,
} from '@/sync/orderSync';
import type { CustomerOrder } from '@/types/order.type';
import type { UserAccount } from '@/types/animora.type';

const SAMPLE_ORDERS: CustomerOrder[] = [
  {
    id: 'ord-1',
    orderCode: 'ORD-94821',
    userId: 'user-demo-owner',
    customerName: 'Phan Thị Đinh Thùy',
    phone: '0337203332',
    email: 'phanthidinhthuy6@gmail.com',
    shippingAddress: 'TP. Thủ Đức',
    items: [{ productId: 'prod-1', productName: 'Hạt 2kg', quantity: 1, price: 340000 }],
    totalAmount: 340000,
    paymentMethod: 'COD',
    fulfillmentMethod: 'delivery',
    stockDeducted: true,
    status: 'shipping',
    createdAt: '2026-11-03 10:24',
  },
  {
    id: 'ord-2',
    orderCode: 'ORD-94822',
    customerName: 'Nguyễn Minh Anh',
    phone: '0901234567',
    email: 'minhanh@animora.vn',
    shippingAddress: 'Tại quầy',
    items: [{ productId: 'prod-2', productName: 'Pate', quantity: 1, price: 35000 }],
    totalAmount: 35000,
    paymentMethod: 'Banking',
    fulfillmentMethod: 'pickup',
    stockDeducted: false,
    status: 'pending',
    createdAt: '2026-11-23 11:40',
  },
];

test('resolveServicePaymentTiming distinguishes prepaid vs postpaid defaults', () => {
  const checkup = SERVICES_DATA.find((s) => s.id === 'checkup')!;
  const dental = SERVICES_DATA.find((s) => s.id === 'dental')!;
  assert.equal(resolveServicePaymentTiming(checkup), 'postpaid');
  assert.equal(resolveServicePaymentTiming(dental), 'prepaid');
});

test('doesOrderBelongToUser and getOrderStatusLabel work accurately', () => {
  const user: UserAccount = {
    id: 'user-demo-owner',
    fullName: 'Phan Thị Đinh Thùy',
    email: 'phanthidinhthuy6@gmail.com',
    phone: '0337203332',
    passwordHash: '123456',
    role: 'owner',
    createdAt: '2026-01-15',
    addresses: [],
  };
  const matched = SAMPLE_ORDERS.filter((o) => doesOrderBelongToUser(o, user));
  assert.equal(matched.length, 1);
  assert.equal(matched[0].id, 'ord-1');

  assert.equal(getOrderStatusLabel('delivered', 'vi'), 'Đã giao');
  assert.equal(getOrderStatusLabel('received', 'vi'), 'Đã nhận hàng');
  assert.equal(getOrderStatusLabel('received', 'en'), 'Received');
  assert.equal(getOrderStatusLabel('returned', 'en'), 'Returned / Refunded');
});
