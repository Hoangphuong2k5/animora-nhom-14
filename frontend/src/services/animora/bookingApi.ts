import { api, ApiClientError } from './apiClient';
import { fetchPublicServices } from './serviceApi';
import { fetchPets } from './petApi';
import { Booking, BookingServiceLineItem, BookingStatus } from '@/types';
import { formatBookingInternalNote } from '@/utils/auditLogFormatter';

export interface BackendBookingDTO {
  id: number;
  appointment_id?: number;
  AppointmentID?: number;
  code: string;
  appointment_code?: string;
  customer_id: number;
  pet_id: number;
  booking_channel?: string;
  counter_mode?: string;
  scheduled_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  scheduled_at: string | null;
  end_at: string | null;
  total_duration_minutes?: number;
  hold_expires_at?: string | null;
  status: string;
  appointment_status?: string;
  payment_timing: 'PREPAID' | 'POSTPAID' | 'Prepaid' | 'Postpaid' | string;
  payment_status: string;
  payment_expires_at?: string | null;
  subtotal_amount?: number;
  preferred_surcharge_total?: number;
  voucher_discount_amount?: number;
  emergency_discount_amount?: number;
  weight_adjustment_delta?: number;
  booked_weight_kg?: number | null;
  counter_actual_weight_kg?: number | null;
  voucher_code?: string | null;
  final_total_amount?: number;
  total_amount: number;
  paid_amount?: number;
  service_balance_due?: number;
  service_refund_due?: number;
  cancellation_fee?: number;
  refunded_amount?: number;
  checked_in_at?: string | null;
  cancelled_at: string | null;
  cancel_reason?: string | null;
  customer_note: string | null;
  internal_note: string | null;
  created_at: string | null;
  pet?: {
    id: number;
    name: string;
    species_name?: string | null;
    breed_name?: string | null;
    weight_kg?: number | null;
  };
  customer?: {
    id: number;
    user_id: number;
    full_name: string;
    phone_number?: string | null;
  };
  services?: Array<{
    id: number;
    service_id: number;
    service_name: string | null;
    service_kind?: string | null;
    assigned_staff_user_id?: number;
    staff_name?: string | null;
    is_preferred_staff?: boolean;
    preferred_staff_surcharge?: number;
    base_price_snapshot?: number;
    line_final_amount?: number;
    item_start_time?: string | null;
    item_end_time?: string | null;
    duration_minutes?: number;
    item_status?: string;
    quantity?: number;
    unit_price?: number;
  }>;
  assignments?: Array<{
    id: number;
    employee_id: number;
    employee_name: string | null;
    role: string;
  }>;
  medical_record?: {
    medical_record_id: number;
    record_code: string;
    doctor_user_id: number;
    doctor_name?: string | null;
    visit_date?: string | null;
    subjective_symptoms?: string | null;
    objective_findings?: string | null;
    actual_weight_kg?: number | null;
    temperature_c?: number | null;
    assessment_diagnosis: string;
    severity_level: 'MILD' | 'SEVERE' | string;
    plan_treatment?: string | null;
    doctor_advice?: string | null;
    care_notes_for_staff?: string | null;
    follow_up_date?: string | null;
    created_at?: string | null;
  } | null;
  prescriptions?: Array<{
    prescription_id: number;
    prescription_code: string;
    medical_record_id?: number | null;
    appointment_id?: number | null;
    doctor_user_id: number;
    doctor_name?: string | null;
    prescribed_date?: string | null;
    diagnosis?: string | null;
    severity_level: 'MILD' | 'SEVERE' | string;
    max_refills: number;
    used_refills: number;
    prescription_status: string;
    counter_payment_status?: string;
    counter_paid_at?: string | null;
    notes?: string | null;
    total_amount: number;
    items: Array<{
      prescription_item_id: number;
      product_id: number;
      product_code?: string | null;
      product_name: string;
      unit?: string | null;
      quantity: number;
      dosage: string;
      duration_days?: number | null;
      unit_price_snapshot: number;
      instructions?: string | null;
      line_total: number;
    }>;
  }>;
  invoice?: {
    invoice_id: number;
    invoice_code: string;
    service_total: number;
    prescription_total: number;
    discount_total: number;
    grand_total: number;
    issued_at?: string | null;
    notes?: string | null;
  } | null;
  review?: {
    review_id: number;
    rating: number;
    comment?: string | null;
    review_status?: string;
    is_reported?: boolean;
    created_at?: string | null;
  } | null;
}

export interface BookingAvailabilityResponse {
  date: string;
  pet_busy_slots: Array<{ start_at: string; end_at: string; source: string }>;
  expert_busy_slots: Array<{ start_at: string; end_at: string; source: string }>;
  staff_busy_slots?: Array<{ start_at: string; end_at: string; source: string; role?: string }>;
  handover_busy_slots?: Array<{ start_at: string; end_at: string; source: string }>;
  leave_blocked_staff_ids?: number[];
  staff_locked_shifts?: Array<{ staff_user_id: number; start_time: string; end_time: string }>;
  busy_slots: Array<{ start_at: string; end_at: string; source: string; role?: string }>;
}

export interface CreateBackendBookingPayload {
  pet_id: number;
  service_id?: number;
  services?: Array<{
    service_id: number;
    is_preferred_staff?: boolean;
    preferred_staff_user_id?: number | null;
    quantity?: number;
    notes?: string | null;
  }>;
  expert_id?: number | null;
  preferred_staff_user_id?: number | null;
  is_preferred_staff?: boolean;
  scheduled_at: string;
  payment_timing: 'Prepaid' | 'Postpaid' | 'PREPAID' | 'POSTPAID';
  voucher_code?: string | null;
  customer_note?: string | null;
}

function mapBackendStatusToFrontend(status: string): BookingStatus {
  switch (String(status || '').toUpperCase()) {
    case 'HOLDING':
    case 'PENDING_PAYMENT':
      return 'Giữ chỗ';
    case 'HOLD_EXPIRED':
    case 'EXPIRED':
      return 'Hết hạn giữ chỗ';
    case 'CONFIRMED':
      return 'Đã xác nhận';
    case 'CHECKED_IN':
      return 'Đã đến';
    case 'IN_PROGRESS':
    case 'INPROGRESS':
      return 'Đang làm';
    case 'COMPLETED':
      return 'Hoàn thành';
    case 'CANCELLED':
    case 'REJECTED':
      return 'Đã hủy';
    case 'NO_SHOW':
    case 'NOSHOW':
      return 'Không đến';
    case 'NEEDS_REASSIGNMENT':
      return 'Cần điều phối';
    default:
      return 'Mới';
  }
}

function formatTimeHHMM(raw?: string | null, fallback = '09:00'): string {
  if (!raw) return fallback;
  const s = String(raw).trim();
  const plainMatch = s.match(/^(\d{2}:\d{2})/);
  if (plainMatch) return plainMatch[1];
  if (s.includes('T')) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    }
  }
  const match = s.match(/(\d{2}:\d{2})/);
  return match ? match[1] : fallback;
}

function formatDateIsoSafe(raw?: string | null): string {
  if (!raw) return '';
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (s.includes('T')) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    }
  }
  return s.slice(0, 10);
}

export function mapBackendBookingToFrontend(dto: BackendBookingDTO): Booking {
  const pad = (n: number) => String(n).padStart(2, '0');
  const startDt = dto.scheduled_at ? new Date(dto.scheduled_at) : null;
  const endDt = dto.end_at ? new Date(dto.end_at) : null;

  const dateIso = dto.scheduled_date
    ? formatDateIsoSafe(dto.scheduled_date)
    : startDt && !Number.isNaN(startDt.getTime())
      ? `${startDt.getFullYear()}-${pad(startDt.getMonth() + 1)}-${pad(startDt.getDate())}`
      : '';

  const startTime = dto.start_time
    ? formatTimeHHMM(dto.start_time, '09:00')
    : startDt && !Number.isNaN(startDt.getTime())
      ? `${pad(startDt.getHours())}:${pad(startDt.getMinutes())}`
      : '09:00';

  const endTime = dto.end_time
    ? formatTimeHHMM(dto.end_time, '10:00')
    : endDt && !Number.isNaN(endDt.getTime())
      ? `${pad(endDt.getHours())}:${pad(endDt.getMinutes())}`
      : '10:00';

  const durationMinutes =
    Number(dto.total_duration_minutes) ||
    (startDt && endDt && !Number.isNaN(startDt.getTime()) && !Number.isNaN(endDt.getTime())
      ? Math.max(15, Math.round((endDt.getTime() - startDt.getTime()) / 60000))
      : 60);

  const firstService = dto.services?.[0];
  const firstAssign = dto.assignments?.[0];
  const staffId = firstService?.assigned_staff_user_id ?? firstAssign?.employee_id;
  const staffName = firstService?.staff_name ?? firstAssign?.employee_name ?? undefined;

  const paymentTiming =
    String(dto.payment_timing || '').toLowerCase() === 'prepaid' ? 'prepaid' : 'postpaid';
  const payStatusUpper = String(dto.payment_status || '').toUpperCase();
  const paymentState =
    payStatusUpper === 'PAID' || payStatusUpper === 'PREPAID_PAID'
      ? 'paid'
      : payStatusUpper === 'REFUNDED'
        ? 'refunded'
        : 'unpaid';

  const serviceDisplayName =
    dto.services && dto.services.length > 1
      ? dto.services
          .map((s) => s.service_name)
          .filter(Boolean)
          .join(' + ')
      : firstService?.service_name || 'Dịch vụ thú cưng';

  const mappedItems: BookingServiceLineItem[] | undefined =
    Array.isArray(dto.services) && dto.services.length > 0
      ? dto.services.map((line) => {
          const itemSt = String(line.item_status || '').toUpperCase();
          const lineStatus: BookingServiceLineItem['status'] =
            itemSt === 'COMPLETED'
              ? 'done'
              : itemSt === 'IN_PROGRESS'
                ? 'in_progress'
                : itemSt === 'CANCELLED'
                  ? 'cancelled'
                  : 'pending';
          return {
            id: String(line.id || line.service_id),
            serviceSlug: String(line.service_id),
            serviceName: line.service_name || 'Dịch vụ thú cưng',
            category:
              String(line.service_kind || '').toUpperCase() === 'CARE' ? 'spa' : 'vet',
            durationMinutes: Number(line.duration_minutes ?? durationMinutes),
            startTime: formatTimeHHMM(line.item_start_time, startTime),
            endTime: formatTimeHHMM(line.item_end_time, endTime),
            doctorId: line.assigned_staff_user_id
              ? String(line.assigned_staff_user_id)
              : undefined,
            staffName: line.staff_name || undefined,
            isPreferredStaff: Boolean(line.is_preferred_staff),
            basePrice: Number(line.base_price_snapshot ?? line.unit_price ?? 0),
            preferredStaffSurcharge: Number(line.preferred_staff_surcharge ?? 0),
            finalPrice: Number(
              line.line_final_amount ?? line.base_price_snapshot ?? line.unit_price ?? 0
            ),
            status: lineStatus,
          };
        })
      : undefined;

  const preferredSurcharge = Number(dto.preferred_surcharge_total ?? 0);
  const subtotalAmount = Number(dto.subtotal_amount ?? 0);
  const finalTotalAmount = Number(dto.final_total_amount ?? dto.total_amount ?? 0);
  const resolvedPaidAmount =
    paymentState === 'paid' && Number(dto.paid_amount ?? 0) === 0
      ? finalTotalAmount
      : Number(dto.paid_amount ?? 0);
  const serviceBalanceDue =
    dto.service_balance_due !== undefined
      ? Math.max(0, Number(dto.service_balance_due))
      : Math.max(0, finalTotalAmount - resolvedPaidAmount);
  const refundedAmt = Math.max(0, Number(dto.refunded_amount ?? 0));
  const rawStatusUpper = String(dto.appointment_status || dto.status || '').toUpperCase();
  const isInactiveBooking = ['CANCELLED', 'HOLD_EXPIRED', 'NO_SHOW'].includes(rawStatusUpper);
  const serviceRefundDue =
    dto.service_refund_due !== undefined
      ? Math.max(0, Number(dto.service_refund_due))
      : !isInactiveBooking && resolvedPaidAmount > 0
        ? Math.max(0, resolvedPaidAmount - refundedAmt - finalTotalAmount)
        : 0;
  const effectivePaymentState =
    paymentTiming === 'prepaid' && serviceBalanceDue > 0 && paymentState === 'paid'
      ? 'unpaid'
      : paymentState;
  const firstStaffRole: 'vet' | 'care_staff' =
    String(firstService?.service_kind || '').toUpperCase() === 'CARE' ? 'care_staff' : 'vet';
  const hydratedReview = dto.review
    ? {
        rating: Math.min(5, Math.max(1, Math.round(Number(dto.review.rating || 5)))) as
          | 1
          | 2
          | 3
          | 4
          | 5,
        serviceRating: Math.min(5, Math.max(1, Math.round(Number(dto.review.rating || 5)))) as
          | 1
          | 2
          | 3
          | 4
          | 5,
        staffId: staffId ? String(staffId) : undefined,
        staffName,
        staffRole: firstStaffRole,
        comment: dto.review.comment || '',
        createdAt: dto.review.created_at || new Date().toISOString(),
      }
    : undefined;

  return {
    id: String(dto.appointment_id ?? dto.id),
    code: dto.appointment_code || dto.code,
    userId: dto.customer?.user_id ? String(dto.customer.user_id) : undefined,
    service: serviceDisplayName,
    doctorId: staffId ? String(staffId) : undefined,
    doctorName: staffName,
    isPreferredStaff: Boolean(firstService?.is_preferred_staff) || preferredSurcharge > 0,
    preferredStaffSurcharge: preferredSurcharge > 0 ? preferredSurcharge : undefined,
    subtotalBeforeVoucher: subtotalAmount > 0 ? subtotalAmount : undefined,
    pa1CompensationDiscount15:
      Number(dto.emergency_discount_amount ?? 0) > 0
        ? Number(dto.emergency_discount_amount)
        : undefined,
    differenceAmount:
      Number(dto.weight_adjustment_delta ?? 0) !== 0
        ? Number(dto.weight_adjustment_delta)
        : undefined,
    adjustedPrice:
      Number(dto.weight_adjustment_delta ?? 0) !== 0 ? finalTotalAmount : undefined,
    weightAdjustmentStatus:
      Number(dto.weight_adjustment_delta ?? 0) !== 0 ? 'accepted' : undefined,
    declaredWeightKg:
      dto.booked_weight_kg !== null && dto.booked_weight_kg !== undefined
        ? Number(dto.booked_weight_kg)
        : dto.pet?.weight_kg !== null && dto.pet?.weight_kg !== undefined
          ? Number(dto.pet.weight_kg)
          : undefined,
    actualWeightKg:
      dto.counter_actual_weight_kg !== null && dto.counter_actual_weight_kg !== undefined
        ? Number(dto.counter_actual_weight_kg)
        : undefined,
    items: mappedItems,
    petType: dto.pet?.species_name || 'Chó',
    petName: dto.pet?.name || `Pet #${dto.pet_id}`,
    date: dateIso,
    timeSlot: `${startTime} - ${endTime}`,
    startTime,
    endTime,
    durationMinutes,
    fullName: dto.customer?.full_name || 'Khách hàng Animora',
    phone: dto.customer?.phone_number || '',
    note: dto.customer_note || undefined,
    paymentTiming,
    paymentState: effectivePaymentState,
    paymentMethod: paymentTiming === 'prepaid' ? 'vnpay' : 'counter',
    estimatedPrice: finalTotalAmount,
    paidAmount: resolvedPaidAmount,
    serviceBalanceDue,
    serviceRefundDue,
    voucherCode: dto.voucher_code || undefined,
    voucherDiscountAmount: Number(dto.voucher_discount_amount || 0),
    cancellationFee: Number(dto.cancellation_fee || 0),
    refundAmount: Number(dto.refunded_amount || 0),
    checkedInAt: dto.checked_in_at || undefined,
    status: mapBackendStatusToFrontend(dto.appointment_status || dto.status),
    cancelledAt: dto.cancelled_at || undefined,
    cancelReason: dto.cancel_reason || undefined,
    internalNote: formatBookingInternalNote(dto.internal_note),
    holdExpiresAt: dto.hold_expires_at || dto.payment_expires_at || undefined,
    review: hydratedReview,
    createdAt: dto.created_at || new Date().toISOString(),
  };
}

export async function fetchBookings(): Promise<Booking[]> {
  try {
    const items = await api<BackendBookingDTO[]>('/bookings?page=1&limit=100');
    return Array.isArray(items) ? items.map(mapBackendBookingToFrontend) : [];
  } catch (err) {
    if (err instanceof ApiClientError && err.statusCode === 401) {
      return [];
    }
    throw err;
  }
}

export async function fetchBookingDetailApi(
  bookingId: number | string
): Promise<BackendBookingDTO | null> {
  try {
    return await api<BackendBookingDTO>(`/bookings/${encodeURIComponent(String(bookingId))}`);
  } catch (err) {
    if (err instanceof ApiClientError && (err.statusCode === 401 || err.statusCode === 404)) {
      return null;
    }
    return null;
  }
}

export async function fetchBookingAvailabilityApi(params: {
  date: string;
  petId?: number;
  expertId?: number;
  serviceId?: number;
  serviceIds?: number[];
}): Promise<BookingAvailabilityResponse> {
  const searchParams = new URLSearchParams({ date: params.date });
  if (params.petId) searchParams.set('pet_id', String(params.petId));
  if (params.expertId) searchParams.set('expert_id', String(params.expertId));
  const cleanIds = (params.serviceIds || []).filter((id) => Number.isInteger(id) && id > 0);
  if (cleanIds.length > 0) {
    searchParams.set('service_ids', cleanIds.join(','));
  } else if (params.serviceId) {
    searchParams.set('service_id', String(params.serviceId));
  }
  return await api<BookingAvailabilityResponse>(
    `/bookings/availability?${searchParams.toString()}`
  );
}

export async function lookupPublicBookingApi(
  code: string,
  phone: string
): Promise<Booking | null> {
  try {
    const dto = await api<BackendBookingDTO>('/bookings/lookup', {
      method: 'POST',
      body: JSON.stringify({ code: code.trim(), phone: phone.trim() }),
    });
    return dto ? mapBackendBookingToFrontend(dto) : null;
  } catch (err) {
    if (err instanceof ApiClientError && err.statusCode === 404) {
      return null;
    }
    throw err;
  }
}

export async function createBookingApi(
  payload: CreateBackendBookingPayload
): Promise<BackendBookingDTO> {
  return await api<BackendBookingDTO>('/bookings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function cancelBookingApi(
  bookingId: number,
  reason?: string
): Promise<{ booking: BackendBookingDTO; cancel_fee: number }> {
  return await api<{ booking: BackendBookingDTO; cancel_fee: number }>(
    `/bookings/${bookingId}/cancel`,
    {
      method: 'PATCH',
      body: JSON.stringify({ reason: reason || '' }),
    }
  );
}

export async function rescheduleBookingApi(
  bookingId: number,
  scheduledAtIso: string,
  reason?: string
): Promise<BackendBookingDTO> {
  return await api<BackendBookingDTO>(`/bookings/${bookingId}/reschedule`, {
    method: 'PATCH',
    body: JSON.stringify({ scheduled_at: scheduledAtIso, reason: reason || '' }),
  });
}

export async function fetchBackendServicesForLookup(): Promise<
  Array<{ id: number; slug: string; name: string; price: number; duration_min: number }>
> {
  const services = await fetchPublicServices({ is_active: true });
  return services.map((srv) => ({
    id: srv.serviceId,
    slug: srv.slug,
    name: srv.name.vi,
    price: srv.priceFrom,
    duration_min: srv.durationMinutes,
  }));
}

export async function fetchBackendMyPetsForLookup(): Promise<
  Array<{ id: number; name: string; species: string }>
> {
  const pets = await fetchPets(false);
  return pets
    .map((p) => ({
      id: Number(p.id),
      name: p.name,
      species: p.species,
    }))
    .filter((p) => Number.isInteger(p.id) && p.id > 0);
}
