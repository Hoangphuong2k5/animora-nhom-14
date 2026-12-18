'use client';

import { useEffect, useState } from 'react';
import type { Booking, ReviewStaffRole } from '@/types';
import { resolveServiceBySlugOrName } from '@/data/serviceBookingData';
import {
  fetchPublicDoctors,
  type LiveDoctorDirectoryItem,
} from '@/services/animora/doctorApi';
import { resolveStaffAvatarFallback } from '@/utils/mediaFallbacks';

export interface ResolvedBookingStaffTarget {
  staffId: string;
  canonicalExpertId: string;
  staffName: string;
  staffRole: ReviewStaffRole;
  avatar?: string;
  roleTitleVi: string;
  roleTitleEn: string;
  serviceName?: string;
}

export interface ResolvedBookingStaffInfo {
  primary: ResolvedBookingStaffTarget;
  targets: ResolvedBookingStaffTarget[];
}

let cachedLiveDoctors: LiveDoctorDirectoryItem[] | null = null;
let inflightDoctorsPromise: Promise<LiveDoctorDirectoryItem[]> | null = null;

export async function loadLiveDoctorsDirectory(): Promise<LiveDoctorDirectoryItem[]> {
  if (cachedLiveDoctors) return cachedLiveDoctors;
  if (!inflightDoctorsPromise) {
    inflightDoctorsPromise = fetchPublicDoctors()
      .then((rows) => {
        cachedLiveDoctors = Array.isArray(rows) ? rows : [];
        return cachedLiveDoctors;
      })
      .catch(() => {
        inflightDoctorsPromise = null;
        return [];
      });
  }
  return inflightDoctorsPromise;
}

export function useLiveDoctorsDirectory(): LiveDoctorDirectoryItem[] {
  const [doctors, setDoctors] = useState<LiveDoctorDirectoryItem[]>(
    () => cachedLiveDoctors || []
  );

  useEffect(() => {
    if (cachedLiveDoctors) {
      return;
    }
    let active = true;
    void loadLiveDoctorsDirectory().then((list) => {
      if (active && list.length > 0) setDoctors(list);
    });
    return () => {
      active = false;
    };
  }, []);

  return doctors;
}

function findLiveDoctor(
  liveDoctors: LiveDoctorDirectoryItem[],
  staffId?: string,
  staffName?: string
): LiveDoctorDirectoryItem | undefined {
  if (!liveDoctors.length) return undefined;
  const cleanId = staffId ? String(staffId).trim() : '';
  if (cleanId) {
    const byId = liveDoctors.find(
      (d) =>
        String(d.userId) === cleanId ||
        String(d.staffId) === cleanId ||
        String(d.id) === cleanId ||
        String(d.staffCode).toLowerCase() === cleanId.toLowerCase()
    );
    if (byId) return byId;
  }
  const cleanName = staffName ? staffName.trim().toLowerCase() : '';
  if (cleanName) {
    const byName = liveDoctors.find(
      (d) =>
        d.name.toLowerCase() === cleanName ||
        d.name.toLowerCase().includes(cleanName) ||
        cleanName.includes(d.name.toLowerCase())
    );
    if (byName) return byName;
  }
  return undefined;
}

/**
 * Chuẩn hóa 100% thông tin Bác sĩ thú y / Nhân viên chăm sóc thật từ API `bookings`
 * kết hợp làm giàu avatar/chức danh từ `GET /api/v1/doctors` (KHÔNG fallback về BASE_DOCTORS mock).
 */
export function resolveLiveBookingStaffInfo(
  booking: Booking,
  liveDoctors: LiveDoctorDirectoryItem[] = cachedLiveDoctors || []
): ResolvedBookingStaffInfo {
  const primaryService = resolveServiceBySlugOrName(
    booking.serviceSlug || booking.service
  );
  const targets: ResolvedBookingStaffTarget[] = [];
  const seenKeys = new Set<string>();

  if (Array.isArray(booking.items) && booking.items.length > 0) {
    for (const item of booking.items) {
      const liveDoc = findLiveDoctor(liveDoctors, item.doctorId, item.staffName);
      const isCare = liveDoc
        ? liveDoc.staffRole === 'care_staff'
        : item.category === 'spa';
      const staffRole: ReviewStaffRole = isCare ? 'care_staff' : 'vet';
      const resolvedId = String(
        item.doctorId || liveDoc?.userId || liveDoc?.id || (isCare ? 'care-unassigned' : 'vet-unassigned')
      );
      const resolvedName =
        item.staffName?.trim() ||
        liveDoc?.name ||
        (isCare ? 'Nhân viên chăm sóc Animora' : 'Bác sĩ thú y Animora');
      const dedupeKey = `${resolvedId}:${resolvedName.toLowerCase()}`;

      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        targets.push({
          staffId: resolvedId,
          canonicalExpertId: String(liveDoc?.canonicalExpertId || resolvedId),
          staffName: resolvedName,
          staffRole,
          avatar:
            liveDoc?.avatar ||
            resolveStaffAvatarFallback({
              role: staffRole,
              staffCode: liveDoc?.staffCode,
              staffId: resolvedId,
              userId: liveDoc?.userId,
              fullName: resolvedName,
            }),
          roleTitleVi:
            liveDoc?.roleTitleVi ||
            (isCare ? 'Nhân viên chăm sóc thú cưng' : 'Bác sĩ thú y'),
          roleTitleEn:
            liveDoc?.roleTitleEn ||
            (isCare ? 'Pet Care Staff' : 'Veterinarian'),
          serviceName: item.serviceName,
        });
      }
    }
  }

  if (targets.length === 0) {
    const rawId = booking.review?.staffId || booking.doctorId;
    const rawName = booking.review?.staffName || booking.doctorName;
    const liveDoc = findLiveDoctor(liveDoctors, rawId, rawName);
    const isCare = liveDoc
      ? liveDoc.staffRole === 'care_staff'
      : booking.review?.staffRole === 'care_staff' || primaryService.category === 'spa';
    const resolvedId = String(
      rawId || liveDoc?.userId || liveDoc?.id || (isCare ? 'care-unassigned' : 'vet-unassigned')
    );
    const resolvedName =
      rawName?.trim() ||
      liveDoc?.name ||
      (isCare ? 'Nhân viên chăm sóc Animora' : 'Đội ngũ Bác sĩ Thú y Animora');

    targets.push({
      staffId: resolvedId,
      canonicalExpertId: String(liveDoc?.canonicalExpertId || resolvedId),
      staffName: resolvedName,
      staffRole: isCare ? 'care_staff' : 'vet',
      avatar:
        liveDoc?.avatar ||
        resolveStaffAvatarFallback({
          role: isCare ? 'care_staff' : 'vet',
          staffCode: liveDoc?.staffCode,
          staffId: resolvedId,
          userId: liveDoc?.userId,
          fullName: resolvedName,
        }),
      roleTitleVi:
        liveDoc?.roleTitleVi ||
        (isCare ? 'Nhân viên chăm sóc thú cưng' : 'Bác sĩ thú y'),
      roleTitleEn:
        liveDoc?.roleTitleEn ||
        (isCare ? 'Pet Care Staff' : 'Veterinarian'),
      serviceName: primaryService.name.vi,
    });
  }

  return {
    primary: targets[0],
    targets,
  };
}
