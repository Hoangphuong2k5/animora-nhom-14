import type { Booking, Pet } from '@/types';
import {
  assessBookingCancellationPolicy,
  type SharedCancellationPolicyResult,
} from '@/policies/bookingPolicy';
import { normalizeVietnamPhone } from '@/data/receptionist/customerPetOps';

export interface AffectedUpcomingBooking {
  booking: Booking;
  assessment: SharedCancellationPolicyResult;
}

export interface PetHideGuardResult {
  canHide: boolean;
  hardBlockReasons: string[];
  blockingBookings: Booking[];
  affectedUpcomingBookings: AffectedUpcomingBooking[];
  hasPenaltyWarning: boolean;
  totalRetentionFee: number;
  totalRefundAmount: number;
  totalViolationsToAdd: number;
}

function matchesBookingPet(
  booking: Booking,
  pet: Pick<Pet, 'id' | 'name'> & { ownerPhone?: string },
  ownerPhone?: string
): boolean {
  const bookingWithPetId = booking as Booking & { petId?: string };
  if (bookingWithPetId.petId) {
    return bookingWithPetId.petId === pet.id;
  }

  const cleanName = pet.name.trim().toLowerCase();
  const bPetName = (booking.petName || '').trim().toLowerCase();
  const bPetType = (booking.petType || '').trim().toLowerCase();
  const nameMatches =
    (Boolean(bPetName) && bPetName === cleanName) ||
    (Boolean(cleanName) && bPetType.includes(`(${cleanName})`));
  if (!nameMatches) return false;

  // EC-PET-03: Nếu cả thú cưng và lịch hẹn đều có SĐT chủ nuôi thì bắt buộc khớp SĐT để không chặn nhầm trùng tên bé
  const targetPhone = normalizeVietnamPhone(ownerPhone || pet.ownerPhone || '');
  const bookingPhone = normalizeVietnamPhone(booking.phone || '');
  if (targetPhone && bookingPhone) {
    return targetPhone === bookingPhone;
  }

  return true;
}

function parseBookingStartDate(booking: Booking): Date {
  const startRaw = (booking.startTime || booking.timeSlot || '09:00')
    .split(' - ')[0]
    .trim();
  const dt = new Date(`${booking.date}T${startRaw}:00`);
  return Number.isNaN(dt.getTime()) ? new Date() : dt;
}

/**
 * Nghiệp vụ v1.5 Module 1.3 — Ẩn thú cưng (Soft Delete):
 * 1) Chặn cứng nếu thú cưng đang có lịch hẹn ở trạng thái `Đã đến` / `Đang làm`
 *    hoặc có hóa đơn/lịch đã hoàn thành nhưng chưa thanh toán.
 * 2) Nếu còn lịch sắp tới (`Giữ chỗ`, `Đã xác nhận`, `Mới`):
 *    đánh giá chính sách hủy từng lịch bằng `assessBookingCancellationPolicy()` (SSOT)
 *    để hiển thị cảnh báo phí giữ chỗ 30% hoặc +1 violation (< 3h) bắt buộc KH xác nhận.
 */
export function evaluatePetHideGuard(
  pet: Pick<Pet, 'id' | 'name'> & { ownerPhone?: string },
  bookings: Booking[],
  now: Date = new Date(),
  ownerPhone?: string
): PetHideGuardResult {
  const petBookings = bookings.filter((b) =>
    matchesBookingPet(b, pet, ownerPhone)
  );
  const hardBlockReasons: string[] = [];
  const blockingBookings: Booking[] = [];
  const affectedUpcomingBookings: AffectedUpcomingBooking[] = [];

  for (const bk of petBookings) {
    if (bk.status === 'Đã đến' || bk.status === 'Đang làm') {
      blockingBookings.push(bk);
      hardBlockReasons.push(
        `Lịch hẹn ${bk.code || bk.id} (${bk.service}) đang ở trạng thái "${bk.status}".`
      );
      continue;
    }

    if (bk.status === 'Hoàn thành' && bk.paymentState === 'unpaid') {
      blockingBookings.push(bk);
      hardBlockReasons.push(
        `Hóa đơn của lịch hẹn ${bk.code || bk.id} (${bk.service}) chưa được thanh toán.`
      );
      continue;
    }

    if (
      bk.status === 'Giữ chỗ' ||
      bk.status === 'Đã xác nhận' ||
      bk.status === 'Mới' ||
      bk.status === 'Cần điều phối'
    ) {
      const startDateTime = parseBookingStartDate(bk);
      const assessment = assessBookingCancellationPolicy({
        startDateTime,
        paymentTiming: bk.paymentTiming ?? 'postpaid',
        isPaid: bk.paymentState === 'paid',
        price: bk.adjustedPrice ?? bk.estimatedPrice ?? 0,
        now,
      });
      affectedUpcomingBookings.push({ booking: bk, assessment });
    }
  }

  const totalRetentionFee = affectedUpcomingBookings.reduce(
    (sum, item) => sum + item.assessment.feeAmount,
    0
  );
  const totalRefundAmount = affectedUpcomingBookings.reduce(
    (sum, item) => sum + item.assessment.refundAmount,
    0
  );
  const totalViolationsToAdd = affectedUpcomingBookings.reduce(
    (sum, item) => sum + (item.assessment.addsViolation ? 1 : 0),
    0
  );

  return {
    canHide: hardBlockReasons.length === 0,
    hardBlockReasons,
    blockingBookings,
    affectedUpcomingBookings,
    hasPenaltyWarning:
      affectedUpcomingBookings.length > 0 &&
      (totalRetentionFee > 0 || totalViolationsToAdd > 0),
    totalRetentionFee,
    totalRefundAmount,
    totalViolationsToAdd,
  };
}
