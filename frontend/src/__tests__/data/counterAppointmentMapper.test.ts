import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapCounterItemsToBookingLineItems,
  mapSqlAppointmentStatus,
  resolveCounterServiceDisplayName,
} from '@/data/receptionist/counterAppointmentMapper';
import type { CounterAppointmentRow } from '@/services/animora/receptionistApi';

const multiServiceRow: CounterAppointmentRow = {
  appointment_id: 67,
  appointment_code: 'BKG-20261216-F60290',
  customer_id: 1,
  pet_id: 1,
  booking_channel: 'ONLINE',
  counter_mode: 'NONE',
  scheduled_date: '2026-12-16',
  start_time: '14:00:00',
  end_time: '15:30:00',
  total_duration_minutes: 90,
  appointment_status: 'CHECKED_IN',
  payment_timing: 'PREPAID',
  payment_status: 'PAID',
  booked_weight_kg: 3.8,
  counter_actual_weight_kg: 5.1,
  subtotal_amount: 250000,
  preferred_surcharge_total: 22000,
  weight_adjustment_delta: 30000,
  final_total_amount: 272000,
  customer_name: 'Phan Thị Đình Thùy',
  customer_phone: '0901000001',
  pet_name: 'Mây Mây',
  primary_service_name: 'Tắm vệ sinh',
  service_names: 'Tắm vệ sinh + Vệ sinh tai – cắt móng',
  items: [
    {
      appointment_item_id: 72,
      appointment_id: 67,
      sequence_order: 1,
      service_id: 5,
      service_code: 'SVC-TAM',
      service_name: 'Tắm vệ sinh',
      service_kind: 'CARE',
      assigned_staff_user_id: 40,
      staff_name: 'Phan Thị Đình Thùy',
      is_preferred_staff: 1,
      base_price_snapshot: 160000,
      adjusted_base_price: 190000,
      effective_base_price: 190000,
      preferred_staff_surcharge: 16000,
      line_final_amount: 206000,
      item_start_time: '14:00',
      item_end_time: '15:00',
      duration_minutes: 60,
      item_status: 'WAITING',
    },
    {
      appointment_item_id: 73,
      appointment_id: 67,
      sequence_order: 2,
      service_id: 8,
      service_code: 'SVC-TAI',
      service_name: 'Vệ sinh tai – cắt móng',
      service_kind: 'CARE',
      assigned_staff_user_id: 40,
      staff_name: 'Phan Thị Đình Thùy',
      is_preferred_staff: 1,
      base_price_snapshot: 60000,
      adjusted_base_price: 60000,
      effective_base_price: 60000,
      preferred_staff_surcharge: 6000,
      line_final_amount: 66000,
      item_start_time: '15:00',
      item_end_time: '15:30',
      duration_minutes: 30,
      item_status: 'WAITING',
    },
  ],
};

describe('counterAppointmentMapper', () => {
  it('joins all active service names cleanly for multi-service counter rows', () => {
    assert.equal(
      resolveCounterServiceDisplayName(multiServiceRow),
      'Tắm vệ sinh + Vệ sinh tai – cắt móng'
    );

    const withoutServiceNames = { ...multiServiceRow, service_names: null };
    assert.equal(
      resolveCounterServiceDisplayName(withoutServiceNames),
      'Tắm vệ sinh + Vệ sinh tai – cắt móng'
    );
  });

  it('maps sequential items with effective adjusted base price and line final amount', () => {
    const items = mapCounterItemsToBookingLineItems(multiServiceRow.items);
    assert.ok(items && items.length === 2);
    assert.equal(items[0].serviceName, 'Tắm vệ sinh');
    assert.equal(items[0].basePrice, 190000);
    assert.equal(items[0].preferredStaffSurcharge, 16000);
    assert.equal(items[0].finalPrice, 206000);
    assert.equal(items[1].serviceName, 'Vệ sinh tai – cắt móng');
    assert.equal(items[1].basePrice, 60000);
    assert.equal(items[1].finalPrice, 66000);
  });

  it('maps HOLDING, HOLD_EXPIRED, and NEEDS_COORDINATION accurately instead of defaulting to Moi', () => {
    assert.equal(mapSqlAppointmentStatus('HOLDING'), 'Giữ chỗ');
    assert.equal(mapSqlAppointmentStatus('HOLD_EXPIRED'), 'Hết hạn giữ chỗ');
    assert.equal(mapSqlAppointmentStatus('NEEDS_COORDINATION'), 'Cần điều phối');
    assert.equal(mapSqlAppointmentStatus('CONFIRMED'), 'Đã xác nhận');
  });
});
