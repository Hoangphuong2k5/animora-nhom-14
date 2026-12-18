import type { Booking, BookingServiceLineItem, BookingWeightRangeId } from '@/types';
import type { ServiceEntity } from '@/data/servicesData';
import { estimateServicePrice, resolveServiceBySlugOrName } from '@/data/serviceBookingData';
import {
  type BlockedShiftWindow,
  PREFERRED_STAFF_SURCHARGE_RATE,
  buildSequentialMultiServiceItems,
  type LiveStaffPoolMember,
} from '@/policies/bookingPolicy';
import type { LiveDoctorDirectoryItem } from '@/services/animora/doctorApi';
import { evaluateCustomerViolationStatus } from '@/data/receptionist/violationOps';
import type { CustomerViolationAssessment } from '@/data/receptionist/types';

export interface WizardMultiServicePlan {
  services: ServiceEntity[];
  items: BookingServiceLineItem[];
  totalDurationMinutes: number;
  baseSubtotal: number;
  preferredStaffSurcharge: number;
  grandTotal: number;
  scheduleError?: string;
}

/**
 * SSOT tính toán kế hoạch đa dịch vụ nối tiếp + phụ phí chọn đích danh (+10%) + phân công nhân sự
 * bằng cách ủy thác hoàn toàn cho `buildSequentialMultiServiceItems()` & `assignAvailableStaff()` trong `bookingPolicy.ts`.
 */
export function computeWizardMultiServicePlan(params: {
  primaryServiceSlug: string;
  extraServiceSlugs?: string[];
  activeServices: ServiceEntity[];
  petType: string;
  weightRange: BookingWeightRangeId;
  petWeightKg?: number;
  dateIso: string;
  startTime: string;
  isPreferredStaff: boolean;
  preferredStaffId?: string;
  allBookings: Booking[];
  liveDoctors?: LiveDoctorDirectoryItem[];
  leaveBlockedStaffIds?: Array<string | number>;
  blockedShifts?: BlockedShiftWindow[];
}): WizardMultiServicePlan {
  const uniqueSlugs = Array.from(
    new Set([params.primaryServiceSlug, ...(params.extraServiceSlugs ?? [])].filter(Boolean))
  );

  const services: ServiceEntity[] = uniqueSlugs.map(
    (slug) =>
      params.activeServices.find((s) => s.slug === slug) ||
      resolveServiceBySlugOrName(slug)
  );

  const totalDurationMinutes = services.reduce(
    (sum, s) => sum + (s.durationMinutes || 45),
    0
  );

  const rawPricingItems = services.map((srv) => {
    const basePrice = estimateServicePrice(
      srv,
      params.weightRange,
      params.petType,
      params.petWeightKg
    );
    const cat: 'vet' | 'spa' = srv.category === 'spa' ? 'spa' : 'vet';
    return {
      serviceSlug: srv.slug,
      serviceName: srv.name.vi,
      category: cat,
      durationMinutes: srv.durationMinutes || 45,
      basePrice,
      isPreferredStaff: params.isPreferredStaff && Boolean(params.preferredStaffId),
      preferredStaffId: params.isPreferredStaff ? params.preferredStaffId : undefined,
      weightBased: srv.dependsOnWeight,
    };
  });

  const fallbackBase = rawPricingItems.reduce((sum, x) => sum + x.basePrice, 0);
  const fallbackSurcharge =
    params.isPreferredStaff && params.preferredStaffId
      ? Math.round(fallbackBase * PREFERRED_STAFF_SURCHARGE_RATE)
      : 0;

  if (!params.dateIso || !params.startTime) {
    return {
      services,
      items: [],
      totalDurationMinutes,
      baseSubtotal: fallbackBase,
      preferredStaffSurcharge: fallbackSurcharge,
      grandTotal: fallbackBase + fallbackSurcharge,
    };
  }

  const liveStaffPool: LiveStaffPoolMember[] | undefined =
    params.liveDoctors && params.liveDoctors.length > 0
      ? params.liveDoctors
          .filter((d) => Number(d.userId) > 0)
          .map((d) => ({
            userId: Number(d.userId),
            staffId: Number(d.staffId) || undefined,
            name: d.name,
            role: d.staffRole === 'vet' ? 'vet' : 'care',
          }))
      : undefined;

  const seq = buildSequentialMultiServiceItems({
    dateIso: params.dateIso,
    firstStartTime: params.startTime,
    allBookings: params.allBookings,
    services: rawPricingItems,
    liveStaffPool,
    leaveBlockedStaffIds: params.leaveBlockedStaffIds,
    blockedShifts: params.blockedShifts,
  });

  if (!seq.ok) {
    return {
      services,
      items: [],
      totalDurationMinutes,
      baseSubtotal: fallbackBase,
      preferredStaffSurcharge: fallbackSurcharge,
      grandTotal: fallbackBase + fallbackSurcharge,
      scheduleError: seq.error,
    };
  }

  return {
    services,
    items: seq.items,
    totalDurationMinutes,
    baseSubtotal: seq.totalBasePrice,
    preferredStaffSurcharge: seq.totalPreferredSurcharge,
    grandTotal: seq.grandTotal,
  };
}

export function evaluateWizardCustomerViolation(
  rawPhone: string,
  bookings: Booking[],
  now: Date = new Date()
): CustomerViolationAssessment {
  return evaluateCustomerViolationStatus(rawPhone, bookings, now);
}

