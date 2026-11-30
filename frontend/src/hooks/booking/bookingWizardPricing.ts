import type { Booking, BookingServiceLineItem, BookingWeightRangeId } from '@/types';
import type { ServiceEntity } from '@/data/servicesData';
import { estimateServicePrice, resolveServiceBySlugOrName } from '@/data/serviceBookingData';
import {
  PREFERRED_STAFF_SURCHARGE_RATE,
  assignAvailableStaff,
  buildSequentialMultiServiceItems,
} from '@/utils/bookingPolicy';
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
  dateIso: string;
  startTime: string;
  isPreferredStaff: boolean;
  preferredStaffId?: string;
  allBookings: Booking[];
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
      params.petType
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

  const seq = buildSequentialMultiServiceItems({
    dateIso: params.dateIso,
    firstStartTime: params.startTime,
    allBookings: params.allBookings,
    services: rawPricingItems,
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

export function resolveWizardStaffAssignment(params: {
  category: 'vet' | 'spa';
  dateIso: string;
  startTime: string;
  endTime: string;
  allBookings: Booking[];
  isPreferredStaff: boolean;
  preferredStaffId?: string;
}) {
  return assignAvailableStaff({
    category: params.category,
    dateIso: params.dateIso,
    startTime: params.startTime,
    endTime: params.endTime,
    allBookings: params.allBookings,
    preferredStaffId: params.isPreferredStaff ? params.preferredStaffId : undefined,
  });
}

export function evaluateWizardCustomerViolation(
  rawPhone: string,
  bookings: Booking[],
  now: Date = new Date()
): CustomerViolationAssessment {
  return evaluateCustomerViolationStatus(rawPhone, bookings, now);
}

