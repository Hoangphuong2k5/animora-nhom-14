import type { Booking, ReviewStaffRole } from '@/types/animora.type';
import type { ServiceEntity } from './servicesData';
import { resolveServiceBySlugOrName } from './serviceBookingData';
import { SEED_OWNERS, SEED_REVIEWS, SEED_SERVICES } from './expertPortalData';
import {
  readExpertStore,
  resolveExpertStoreKey,
} from '@/utils/clinicalSync/expertStorage';

export interface DoctorDirectoryItem {
  id: string;
  canonicalExpertId: string;
  name: string;
  roleTitleVi: string;
  roleTitleEn: string;
  expertType: 'vet' | 'groomer' | 'trainer';
  staffRole: ReviewStaffRole;
  avatar: string;
  specialtyVi: string;
  specialtyEn: string;
  experienceYears: number;
  baseRating: number;
  baseReviewCount: number;
  rating: number;
  reviewCount: number;
  completedCases: number;
  serviceCategories: Array<ServiceEntity['category']>;
  bioVi: string;
  bioEn: string;
}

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

export interface StaffPublicReviewItem {
  id: string;
  author: string;
  rating: 1 | 2 | 3 | 4 | 5;
  serviceRating?: 1 | 2 | 3 | 4 | 5;
  serviceName: string;
  petName?: string;
  tags?: string[];
  comment: string;
  date: string;
  verified: boolean;
}

const BASE_DOCTORS: Omit<
  DoctorDirectoryItem,
  'rating' | 'reviewCount' | 'canonicalExpertId' | 'staffRole'
>[] = [
  {
    id: 'exp-vet-01',
    name: 'BS. Lê Huy Hoàng',
    roleTitleVi: 'Bác sĩ Thú y Nội khoa & Phẫu thuật',
    roleTitleEn: 'Lead Veterinarian (Internal & Surgery)',
    expertType: 'vet',
    avatar:
      'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=300&auto=format&fit=crop&q=80',
    specialtyVi: 'Khám lâm sàng nội khoa, tiêm chủng, da liễu & nha khoa thú nhỏ',
    specialtyEn: 'Internal medicine, vaccinations, dermatology & small pet dental',
    experienceYears: 8,
    baseRating: 4.9,
    baseReviewCount: 64,
    completedCases: 142,
    serviceCategories: ['vet'],
    bioVi: 'Chuyên sâu khám lâm sàng 12 bước Fear-Free và điều trị bệnh lý chó, mèo, thú nhỏ.',
    bioEn: 'Specializes in Fear-Free 12-point exams and clinical treatment for dogs, cats & exotics.',
  },
  {
    id: 'exp-vet-03',
    name: 'BS. Nguyễn Thúc Hoàng Phương',
    roleTitleVi: 'Bác sĩ CKI Ngoại khoa & Chẩn đoán hình ảnh',
    roleTitleEn: 'Senior Vet Surgeon & Diagnostics',
    expertType: 'vet',
    avatar:
      'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=300&auto=format&fit=crop&q=80',
    specialtyVi: 'Siêu âm ổ bụng, ngoại khoa & nha khoa sóng siêu âm',
    specialtyEn: 'Abdominal ultrasound, surgery & ultrasonic dental scaling',
    experienceYears: 9,
    baseRating: 4.95,
    baseReviewCount: 86,
    completedCases: 168,
    serviceCategories: ['vet'],
    bioVi: 'Bác sĩ CKI với 9 năm kinh nghiệm chẩn đoán hình ảnh và nha khoa thú y.',
    bioEn: 'Senior specialist with 9 years in veterinary imaging and dentistry.',
  },
  {
    id: 'exp-vet-02',
    name: 'BS. Ngô Phước Toàn',
    roleTitleVi: 'Bác sĩ Nội khoa Thú nhỏ & Tiêm phòng',
    roleTitleEn: 'Small Pet & Exotic Veterinarian',
    expertType: 'vet',
    avatar:
      'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=300&auto=format&fit=crop&q=80',
    specialtyVi: 'Tiêm chủng vaccine, tẩy giun & khám định kỳ thỏ, hamster, mèo',
    specialtyEn: 'Vaccination protocols, deworming & feline/exotic checkups',
    experienceYears: 6,
    baseRating: 4.8,
    baseReviewCount: 52,
    completedCases: 118,
    serviceCategories: ['vet'],
    bioVi: 'Nhẹ nhàng, tận tâm với các bé mèo và thú nhỏ nhạy cảm.',
    bioEn: 'Gentle Fear-Free care for cats, rabbits, and sensitive small pets.',
  },
  {
    id: 'exp-spa-01',
    name: 'Phan Thị Đình Thùy',
    roleTitleVi: 'Nhân viên chăm sóc thú cưng',
    roleTitleEn: 'Pet Care Staff',
    expertType: 'groomer',
    avatar:
      'https://images.unsplash.com/photo-1594744803329-e58b31de8bf5?w=300&auto=format&fit=crop&q=80',
    specialtyVi: 'Thực hiện toàn bộ dịch vụ chăm sóc: Tắm thảo mộc, Spa, Cắt tỉa lông & Vệ sinh cơ bản',
    specialtyEn: 'Full pet care services: Herbal bath, Spa, Grooming & Basic hygiene',
    experienceYears: 6,
    baseRating: 4.92,
    baseReviewCount: 79,
    completedCases: 160,
    serviceCategories: ['spa'],
    bioVi: 'Nhân viên chăm sóc thú cưng toàn thời gian, thực hiện đầy đủ các dịch vụ tắm, spa, cắt tỉa và vệ sinh chuẩn Animora.',
    bioEn: 'Full-time pet care staff performing all Animora bath, spa, grooming, and basic hygiene services.',
  },
  {
    id: 'exp-spa-02',
    name: 'Nguyễn Văn Tuấn Anh',
    roleTitleVi: 'Nhân viên chăm sóc thú cưng',
    roleTitleEn: 'Pet Care Staff',
    expertType: 'groomer',
    avatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
    specialtyVi: 'Thực hiện toàn bộ dịch vụ chăm sóc: Tắm thảo mộc, Spa, Cắt tỉa lông & Vệ sinh cơ bản',
    specialtyEn: 'Full pet care services: Herbal bath, Spa, Grooming & Basic hygiene',
    experienceYears: 4,
    baseRating: 4.85,
    baseReviewCount: 62,
    completedCases: 95,
    serviceCategories: ['spa'],
    bioVi: 'Nhân viên chăm sóc thú cưng toàn thời gian, thực hiện đầy đủ các dịch vụ tắm, spa, cắt tỉa và vệ sinh chuẩn Animora.',
    bioEn: 'Full-time pet care staff performing all Animora bath, spa, grooming, and basic hygiene services.',
  },
];

function findBaseDoctorByIdOrName(
  doctorId?: string,
  doctorName?: string,
  fallbackCategory?: ServiceEntity['category']
) {
  if (doctorId) {
    const direct = BASE_DOCTORS.find((d) => d.id === doctorId);
    if (direct) return direct;
    const canonical = resolveExpertStoreKey(doctorId).expertId;
    const byCanonical = BASE_DOCTORS.find(
      (d) => resolveExpertStoreKey(d.id).expertId === canonical
    );
    if (byCanonical) return byCanonical;
  }
  if (doctorName) {
    const norm = doctorName.trim().toLowerCase();
    const byName = BASE_DOCTORS.find(
      (d) =>
        d.name.toLowerCase() === norm ||
        d.name.toLowerCase().includes(norm) ||
        norm.includes(d.name.toLowerCase())
    );
    if (byName) return byName;
  }
  if (fallbackCategory === 'spa') {
    return BASE_DOCTORS.find((d) => d.expertType === 'groomer') || BASE_DOCTORS[3];
  }
  if (fallbackCategory === 'vet') {
    return BASE_DOCTORS[0];
  }
  return undefined;
}

function toTarget(
  doc: (typeof BASE_DOCTORS)[number],
  serviceName?: string
): ResolvedBookingStaffTarget {
  const staffRole: ReviewStaffRole = doc.expertType === 'vet' ? 'vet' : 'care_staff';
  return {
    staffId: doc.id,
    canonicalExpertId: resolveExpertStoreKey(doc.id).expertId,
    staffName: doc.name,
    staffRole,
    avatar: doc.avatar,
    roleTitleVi: doc.roleTitleVi,
    roleTitleEn: doc.roleTitleEn,
    serviceName,
  };
}

/**
 * Chuẩn hóa thông tin Bác sĩ thú y / Nhân viên chăm sóc phụ trách của lịch hẹn
 * (hỗ trợ cả lịch đơn lẫn lịch combo nhiều dịch vụ trong `booking.items`).
 */
export function resolveBookingStaffInfo(booking: Booking): ResolvedBookingStaffInfo {
  const primaryService = resolveServiceBySlugOrName(
    booking.serviceSlug || booking.service
  );
  const targets: ResolvedBookingStaffTarget[] = [];
  const seenCanonicals = new Set<string>();

  if (Array.isArray(booking.items) && booking.items.length > 0) {
    for (const item of booking.items) {
      const matched = findBaseDoctorByIdOrName(
        item.doctorId,
        item.staffName,
        item.category
      );
      if (matched) {
        const target = toTarget(matched, item.serviceName);
        if (!seenCanonicals.has(target.canonicalExpertId)) {
          seenCanonicals.add(target.canonicalExpertId);
          targets.push(target);
        }
      } else {
        const isCare = item.category === 'spa';
        const fallbackId = item.doctorId || (isCare ? 'exp-spa-01' : 'exp-vet-01');
        const canonical = resolveExpertStoreKey(fallbackId).expertId;
        if (!seenCanonicals.has(canonical)) {
          seenCanonicals.add(canonical);
          targets.push({
            staffId: fallbackId,
            canonicalExpertId: canonical,
            staffName:
              item.staffName ||
              (isCare ? 'Nhân viên chăm sóc Animora' : 'Bác sĩ thú y Animora'),
            staffRole: isCare ? 'care_staff' : 'vet',
            roleTitleVi: isCare ? 'Nhân viên chăm sóc thú cưng' : 'Bác sĩ thú y',
            roleTitleEn: isCare ? 'Pet Care Staff' : 'Veterinarian',
            serviceName: item.serviceName,
          });
        }
      }
    }
  }

  if (targets.length === 0) {
    const matched = findBaseDoctorByIdOrName(
      booking.review?.staffId || booking.doctorId,
      booking.review?.staffName || booking.doctorName,
      primaryService.category
    );
    if (matched) {
      targets.push(toTarget(matched, primaryService.name.vi));
    } else {
      const isCare =
        booking.review?.staffRole === 'care_staff' ||
        primaryService.category === 'spa';
      const fallbackId = booking.doctorId || (isCare ? 'exp-spa-01' : 'exp-vet-01');
      targets.push({
        staffId: fallbackId,
        canonicalExpertId: resolveExpertStoreKey(fallbackId).expertId,
        staffName:
          booking.review?.staffName ||
          booking.doctorName ||
          (isCare ? 'Nhân viên chăm sóc Animora' : 'Đội ngũ Bác sĩ Thú y Animora'),
        staffRole: isCare ? 'care_staff' : 'vet',
        roleTitleVi: isCare ? 'Nhân viên chăm sóc thú cưng' : 'Bác sĩ thú y',
        roleTitleEn: isCare ? 'Pet Care Staff' : 'Veterinarian',
        serviceName: primaryService.name.vi,
      });
    }
  }

  return {
    primary: targets[0],
    targets,
  };
}

function getBookingRatingForCanonicalExpert(
  booking: Booking,
  canonicalExpertId: string
): 1 | 2 | 3 | 4 | 5 | null {
  if (!booking.review || booking.review.rating < 1) return null;

  if (Array.isArray(booking.review.staffReviews) && booking.review.staffReviews.length > 0) {
    const entry = booking.review.staffReviews.find(
      (s) => resolveExpertStoreKey(s.staffId).expertId === canonicalExpertId
    );
    if (entry) return entry.rating;
    return null;
  }

  const info = resolveBookingStaffInfo(booking);
  if (info.primary.canonicalExpertId === canonicalExpertId) {
    return booking.review.rating;
  }
  return null;
}

export function getDoctorsWithLiveRatings(
  bookings: Booking[] = [],
  serviceCategory?: ServiceEntity['category']
): DoctorDirectoryItem[] {
  const list: DoctorDirectoryItem[] = BASE_DOCTORS.map((doc) => {
    const canonicalExpertId = resolveExpertStoreKey(doc.id).expertId;
    const staffRole: ReviewStaffRole = doc.expertType === 'vet' ? 'vet' : 'care_staff';

    const storeReviews =
      typeof window !== 'undefined'
        ? readExpertStore(canonicalExpertId).reviews
        : SEED_REVIEWS.filter((r) => r.expertId === canonicalExpertId);

    const matchedBookings = bookings
      .map((b) => ({
        booking: b,
        rating: getBookingRatingForCanonicalExpert(b, canonicalExpertId),
      }))
      .filter((x): x is { booking: Booking; rating: 1 | 2 | 3 | 4 | 5 } => x.rating !== null);

    // Chống đếm trùng giữa storeReviews (đã sync rev-cust-*) và bookingReviews
    const bookingKeys = new Set<string>();
    for (const { booking } of matchedBookings) {
      bookingKeys.add(booking.id);
      if (booking.code) bookingKeys.add(`rev-cust-${booking.code}`);
      bookingKeys.add(`rev-cust-${booking.id}`);
    }

    const uniqueStoreReviews = storeReviews.filter(
      (r) => !bookingKeys.has(r.appointmentId) && !bookingKeys.has(r.id)
    );

    const extraCount = uniqueStoreReviews.length + matchedBookings.length;
    const extraSum =
      uniqueStoreReviews.reduce((s, r) => s + r.rating, 0) +
      matchedBookings.reduce((s, x) => s + x.rating, 0);

    const totalCount = doc.baseReviewCount + extraCount;
    const weightedAvg =
      totalCount > 0
        ? (doc.baseRating * doc.baseReviewCount + extraSum) / totalCount
        : doc.baseRating;

    return {
      ...doc,
      canonicalExpertId,
      staffRole,
      rating: Math.round(weightedAvg * 100) / 100,
      reviewCount: totalCount,
    };
  });

  const filtered = serviceCategory
    ? list.filter((d) => d.serviceCategories.includes(serviceCategory))
    : list;

  return filtered.sort((a, b) => b.rating - a.rating);
}

/**
 * Tổng hợp danh sách đánh giá công khai của 1 Bác sĩ / Nhân viên chăm sóc
 * từ `bookings` thực tế và `ExpertStore` (chống trùng theo appointmentId).
 */
export function getStaffPublicReviews(
  doctorId: string,
  bookings: Booking[] = []
): StaffPublicReviewItem[] {
  const canonicalExpertId = resolveExpertStoreKey(doctorId).expertId;
  const items: StaffPublicReviewItem[] = [];
  const seenKeys = new Set<string>();

  for (const b of bookings) {
    const rating = getBookingRatingForCanonicalExpert(b, canonicalExpertId);
    if (rating === null || !b.review) continue;

    const entry = b.review.staffReviews?.find(
      (s) => resolveExpertStoreKey(s.staffId).expertId === canonicalExpertId
    );
    seenKeys.add(b.id);
    if (b.code) seenKeys.add(`rev-cust-${b.code}`);
    seenKeys.add(`rev-cust-${b.id}`);

    items.push({
      id: `bk-rev-${b.code || b.id}-${canonicalExpertId}`,
      author: b.fullName || 'Khách hàng Animora',
      rating,
      serviceRating: b.review.serviceRating,
      serviceName: entry?.serviceName || b.service,
      petName: b.petName,
      tags: b.review.tags,
      comment: b.review.comment,
      date: (b.review.createdAt || b.date || '').slice(0, 10),
      verified: true,
    });
  }

  const storeReviews =
    typeof window !== 'undefined'
      ? readExpertStore(canonicalExpertId).reviews
      : SEED_REVIEWS.filter((r) => r.expertId === canonicalExpertId);

  for (const r of storeReviews) {
    if (seenKeys.has(r.appointmentId) || seenKeys.has(r.id)) continue;
    const owner = SEED_OWNERS.find((o) => o.id === r.ownerId);
    const srv = SEED_SERVICES.find((s) => s.id === r.serviceId);
    items.push({
      id: r.id,
      author: owner?.fullName || 'Khách hàng Animora',
      rating: Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5,
      serviceName: srv?.name.vi || 'Dịch vụ chăm sóc Animora',
      comment: r.comment,
      date: (r.createdAt || '').slice(0, 10),
      verified: true,
    });
  }

  return items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
