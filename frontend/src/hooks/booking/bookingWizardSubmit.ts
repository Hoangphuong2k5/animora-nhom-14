import type { Booking, UserAccount } from '@/types';
import type { ServiceEntity } from '@/data/servicesData';
import {
  calculateServiceEndTime,
  formatBookingPhoneOnBlur,
  generateServiceBookingCode,
  getServiceDurationMinutes,
} from '@/data/serviceBookingData';
import { ONLINE_HOLD_MINUTES } from '@/utils/bookingPolicy';
import {
  type WizardMultiServicePlan,
  resolveWizardStaffAssignment,
} from './bookingWizardPricing';
import type {
  CounterBookingContext,
  ServiceBookingDraft,
} from './useServiceBookingWizard';

/**
 * Xây dựng bản ghi Booking chuẩn v1.5 cho luồng Online & Quầy:
 * - Gắn đầy đủ `items[]` (đa dịch vụ nối tiếp), `isPreferredStaff`, `preferredStaffSurcharge` (+10%).
 * - Phân công nhân sự qua `assignAvailableStaff()` (không lấy cứng `doctors[0]`).
 * - Online Trả trước (`prepaid`): trạng thái đầu `Giữ chỗ`, `paymentState = 'unpaid'`, `holdExpiresAt = now + 10 phút`.
 * - Online Trả sau (`postpaid`): trạng thái đầu `Đã xác nhận`, `paymentState = 'unpaid'`.
 */
export function buildLocalWizardBooking(params: {
  draft: ServiceBookingDraft;
  selectedService: ServiceEntity;
  plan: WizardMultiServicePlan;
  paymentTiming: 'prepaid' | 'postpaid';
  bookings: Booking[];
  currentUser: UserAccount | null;
  counterContext?: CounterBookingContext;
  voucherCode?: string;
  voucherDiscountAmount?: number;
}): Booking {
  const {
    draft,
    selectedService,
    plan,
    paymentTiming,
    bookings,
    currentUser,
    counterContext,
    voucherCode,
    voucherDiscountAmount = 0,
  } = params;

  const now = new Date();
  const nowIso = now.toISOString();
  const isCounter = Boolean(counterContext?.isCounterChannel);
  const isWalkInNow = isCounter && counterContext?.bookingMode === 'walk_in_now';
  const isPreferred = Boolean(draft.isPreferredStaff && draft.doctorId);

  const totalDuration =
    plan.totalDurationMinutes ||
    selectedService.durationMinutes ||
    getServiceDurationMinutes(selectedService.slug);
  const startTime = draft.timeSlot;
  const endTime = calculateServiceEndTime(startTime, totalDuration);
  const formattedSlot = `${startTime} - ${endTime}`;

  const primaryItem = plan.items[0];
  let resolvedDoctorId = primaryItem?.doctorId || (isPreferred ? draft.doctorId : undefined);
  let resolvedDoctorName =
    primaryItem?.staffName || (isPreferred ? draft.doctorName : undefined);

  if (!resolvedDoctorId) {
    const alloc = resolveWizardStaffAssignment({
      category: selectedService.category === 'spa' ? 'spa' : 'vet',
      dateIso: draft.date,
      startTime,
      endTime,
      allBookings: bookings,
      isPreferredStaff: isPreferred,
      preferredStaffId: isPreferred ? draft.doctorId : undefined,
    });
    if (alloc.assignedStaff) {
      resolvedDoctorId = alloc.assignedStaff.expertId;
      resolvedDoctorName = alloc.assignedStaff.name;
    }
  }

  const serviceDisplayName =
    plan.services.length > 1
      ? plan.services.map((s) => s.name.vi).join(' + ')
      : selectedService.name.vi;

  const isOnlinePrepaidHold = !isCounter && paymentTiming === 'prepaid';
  const holdExpiresAt = isOnlinePrepaidHold
    ? new Date(now.getTime() + ONLINE_HOLD_MINUTES * 60_000).toISOString()
    : undefined;

  const initialStatus: Booking['status'] = isWalkInNow
    ? 'Đã đến'
    : isOnlinePrepaidHold
    ? 'Giữ chỗ'
    : 'Đã xác nhận';

  const initialPaymentState: Booking['paymentState'] =
    isCounter && paymentTiming === 'prepaid' ? 'paid' : 'unpaid';

  return {
    id: `bk-${Date.now()}`,
    code: generateServiceBookingCode(bookings.length),
    userId: counterContext?.targetCustomer?.id || currentUser?.id || null,
    serviceSlug: selectedService.slug,
    service: serviceDisplayName,
    doctorId: resolvedDoctorId,
    doctorName: resolvedDoctorName,
    isPreferredStaff: isPreferred,
    preferredStaffSurcharge: plan.preferredStaffSurcharge,
    items: plan.items.length > 0 ? plan.items : undefined,
    petType: draft.petType,
    petName: draft.petName.trim(),
    petBreed: draft.petBreed.trim() || undefined,
    petAge: draft.petAge.trim() || undefined,
    petWeight: draft.petWeight.trim() || undefined,
    petAllergies: draft.petAllergies.trim() || undefined,
    weightRange: selectedService.dependsOnWeight ? draft.weightRange : undefined,
    date: draft.date,
    timeSlot: formattedSlot,
    startTime,
    endTime,
    durationMinutes: totalDuration,
    fullName: draft.fullName.trim(),
    phone: formatBookingPhoneOnBlur(draft.phoneDigits),
    email: draft.email.trim(),
    preferredContact: draft.preferredContact,
    note: draft.note.trim() || undefined,
    vaccinatedConfirmed:
      plan.services.some((s) => s.id === 'spa') ? draft.vaccinatedConfirmed : undefined,
    paymentTiming,
    paymentState: initialPaymentState,
    paymentMethod:
      paymentTiming === 'prepaid'
        ? draft.paymentMethod === 'counter'
          ? 'vnpay'
          : draft.paymentMethod
        : 'counter',
    estimatedPrice: Math.max(0, plan.grandTotal - voucherDiscountAmount),
    voucherCode: voucherCode || undefined,
    voucherDiscountAmount: voucherDiscountAmount > 0 ? voucherDiscountAmount : undefined,
    subtotalBeforeVoucher: voucherDiscountAmount > 0 ? plan.grandTotal : undefined,
    status: initialStatus,
    holdExpiresAt,
    confirmedAt: initialStatus === 'Đã xác nhận' ? nowIso : undefined,
    checkedInAt: isWalkInNow ? nowIso : undefined,
    checkedInBy: isWalkInNow ? counterContext?.receptionistName : undefined,
    bookingChannel: isCounter ? 'counter' : 'online',
    bookingMode: isWalkInNow ? 'walk_in_now' : 'scheduled',
    createdByRole: isCounter ? 'receptionist' : 'owner',
    createdByUserId: isCounter
      ? counterContext?.receptionistId || String(currentUser?.id || 'rec-01')
      : currentUser?.id || undefined,
    createdByName: isCounter
      ? counterContext?.receptionistName
      : currentUser?.fullName,
    createdAt: nowIso,
  };
}

