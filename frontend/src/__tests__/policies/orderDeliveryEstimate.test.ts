import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveOrderDeliveryEstimate } from '@/policies/orderDeliveryEstimate';

describe('resolveOrderDeliveryEstimate', () => {
  it('estimates +2 to +3 days for pending/packing home delivery orders', () => {
    const res = resolveOrderDeliveryEstimate(
      {
        status: 'pending',
        fulfillmentMethod: 'delivery',
        createdAt: '2026-12-15 09:21',
      },
      'vi'
    );
    assert.ok(res);
    assert.equal(res.isEstimated, true);
    assert.equal(res.windowLabel, '17/12 – 18/12/2026');
    assert.equal(res.headline, 'Dự kiến giao: 17/12 – 18/12/2026');
  });

  it('estimates +1 to +2 days from shippingAt when order is already in transit', () => {
    const res = resolveOrderDeliveryEstimate(
      {
        status: 'shipping',
        fulfillmentMethod: 'delivery',
        createdAt: '2026-12-15 09:21',
        shippingAt: '2026-12-16 14:00',
      },
      'vi'
    );
    assert.ok(res);
    assert.equal(res.isEstimated, true);
    assert.equal(res.windowLabel, '17/12 – 18/12/2026');
  });

  it('skips Sunday for clinic pickup orders placed on Sunday or Saturday evening', () => {
    // 2026-12-13 is Sunday -> shifts to Monday 14/12/2026
    const sundayOrder = resolveOrderDeliveryEstimate(
      {
        status: 'pending',
        fulfillmentMethod: 'pickup',
        createdAt: '2026-12-13 10:00',
      },
      'vi'
    );
    assert.ok(sundayOrder);
    assert.equal(sundayOrder.windowLabel, '14/12/2026');

    // 2026-12-12 is Saturday at 16:30 -> +1 is Sunday -> shifts to Monday 14/12/2026
    const satEveningOrder = resolveOrderDeliveryEstimate(
      {
        status: 'pending',
        fulfillmentMethod: 'pickup',
        createdAt: '2026-12-12 16:30',
      },
      'vi'
    );
    assert.ok(satEveningOrder);
    assert.equal(satEveningOrder.windowLabel, '14/12/2026');
  });

  it('returns actual delivery date with isEstimated=false for delivered/received orders', () => {
    const res = resolveOrderDeliveryEstimate(
      {
        status: 'delivered',
        fulfillmentMethod: 'delivery',
        createdAt: '2026-12-15 09:21',
        deliveredAt: '2026-12-17 15:10',
      },
      'vi'
    );
    assert.ok(res);
    assert.equal(res.isEstimated, false);
    assert.equal(res.windowLabel, '17/12/2026');
  });

  it('returns null for cancelled or returned orders', () => {
    assert.equal(
      resolveOrderDeliveryEstimate({ status: 'cancelled', createdAt: '2026-12-15 09:21' }),
      null
    );
    assert.equal(
      resolveOrderDeliveryEstimate({ status: 'returned', createdAt: '2026-12-15 09:21' }),
      null
    );
  });
});
