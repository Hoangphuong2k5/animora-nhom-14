import type {
  BookingLineItemStatus,
  BookingServiceLineItem,
  BookingStatus,
  BookingWeightRangeId,
} from '@/types/animora.type';
import type {
  CounterAppointmentItemRow,
  CounterAppointmentRow,
} from '@/services/animora/receptionistApi';

export function mapSqlAppointmentStatus(st?: string | null): BookingStatus {
  switch (String(st || '').toUpperCase()) {
    case 'HOLDING':
    case 'PENDING_PAYMENT':
      return 'Giữ chỗ';
    case 'HOLD_EXPIRED':
      return 'Hết hạn giữ chỗ';
    case 'CONFIRMED':
      return 'Đã xác nhận';
    case 'CHECKED_IN':
      return 'Đã đến';
    case 'IN_PROGRESS':
      return 'Đang làm';
    case 'COMPLETED':
      return 'Hoàn thành';
    case 'CANCELLED':
    case 'EXPIRED':
      return 'Đã hủy';
    case 'NO_SHOW':
      return 'Không đến';
    case 'NEEDS_COORDINATION':
      return 'Cần điều phối';
    default:
      return 'Mới';
  }
}

function mapSqlItemStatus(status?: string | null): BookingLineItemStatus {
  const s = String(status || '').toUpperCase();
  if (s === 'COMPLETED') return 'done';
  if (s === 'IN_PROGRESS') return 'in_progress';
  if (s === 'CANCELLED') return 'cancelled';
  return 'pending';
}

export function resolveCounterWeightRange(weightKg?: number | null): BookingWeightRangeId | undefined {
  if (weightKg === null || weightKg === undefined || Number.isNaN(Number(weightKg))) {
    return undefined;
  }
  const kg = Number(weightKg);
  if (kg < 5) return 'under_5';
  if (kg < 10) return '5_to_10';
  if (kg < 20) return '10_to_20';
  return 'over_20';
}

export function mapCounterItemsToBookingLineItems(
  items?: CounterAppointmentItemRow[]
): BookingServiceLineItem[] | undefined {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items.map((it) => {
    const basePrice = Number(
      it.effective_base_price ?? it.adjusted_base_price ?? it.base_price_snapshot ?? 0
    );
    const surcharge = Number(it.preferred_staff_surcharge ?? 0);
    const finalPrice = Number(it.line_final_amount ?? basePrice + surcharge);
    return {
      id: String(it.appointment_item_id),
      serviceSlug: it.service_code || String(it.service_id),
      serviceName: it.service_name || 'Dịch vụ Animora',
      category: String(it.service_kind || '').toUpperCase() === 'MEDICAL' ? 'vet' : 'spa',
      durationMinutes: Number(it.duration_minutes ?? 30),
      startTime: String(it.item_start_time || '').slice(0, 5),
      endTime: String(it.item_end_time || '').slice(0, 5),
      doctorId: it.assigned_staff_user_id ? String(it.assigned_staff_user_id) : undefined,
      staffName: it.staff_name || undefined,
      isPreferredStaff: Boolean(it.is_preferred_staff) || surcharge > 0,
      basePrice,
      preferredStaffSurcharge: surcharge,
      finalPrice,
      status: mapSqlItemStatus(it.item_status),
      weightBased: Boolean(it.is_weight_based),
    };
  });
}

export function resolveCounterServiceDisplayName(row: CounterAppointmentRow): string {
  if (row.service_names && String(row.service_names).trim()) {
    return String(row.service_names).trim();
  }
  if (Array.isArray(row.items) && row.items.length > 0) {
    const active = row.items.filter(
      (it) => String(it.item_status || '').toUpperCase() !== 'CANCELLED'
    );
    const source = active.length > 0 ? active : row.items;
    const joined = source
      .map((it) => it.service_name)
      .filter(Boolean)
      .join(' + ');
    if (joined) return joined;
  }
  return row.primary_service_name || 'Dịch vụ Animora';
}
