import type { Booking, ReviewStaffRole, UserAccount } from '@/types/animora.type';
import { resolveServiceBySlugOrName } from '@/data/serviceBookingData';
import { resolveBookingStaffInfo } from '@/data/doctorsDirectory';
import {
  doesBookingBelongToUser,
  isBookingEligibleForReview,
} from './bookingHistoryUtils';

export interface ServicePublicReviewItem {
  id: string;
  serviceSlug: string;
  author: string;
  petInfoVi: string;
  petInfoEn: string;
  serviceRating: 1 | 2 | 3 | 4 | 5;
  staffRating?: 1 | 2 | 3 | 4 | 5;
  staffName?: string;
  staffRole?: ReviewStaffRole;
  serviceTags?: string[];
  staffTags?: string[];
  commentVi: string;
  commentEn: string;
  date: string;
  verified: boolean;
  isCustomerSubmission?: boolean;
}

export interface ServiceRatingSummary {
  averageRating: number;
  totalCount: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

/**
 * Đánh giá mẫu đã xác thực cho 5 dịch vụ Animora (hợp nhất với đánh giá thật từ `bookings`).
 */
export const SERVICE_SEED_REVIEWS: ServicePublicReviewItem[] = [
  {
    id: 'srv-seed-checkup-1',
    serviceSlug: 'kham-tong-quat',
    author: 'Trần Anh Tuấn',
    petInfoVi: 'Bé Rocky · Corgi 3 tuổi',
    petInfoEn: 'Rocky · 3yo Corgi',
    serviceRating: 5,
    staffRating: 5,
    staffName: 'BS. Lê Huy Hoàng',
    staffRole: 'vet',
    serviceTags: ['Quy trình chuyên nghiệp', 'Không gian sạch sẽ'],
    staffTags: ['Khám kỹ lưỡng', 'Tư vấn rõ ràng'],
    commentVi:
      'Phòng khám cách âm rất sạch sẽ, bé không hề bị hoảng sợ. Bác sĩ khám đủ 12 bước và giải thích kết quả siêu âm cực kỳ dễ hiểu.',
    commentEn:
      'Very clean soundproof exam room—my dog stayed calm the whole time. The vet completed all 12 steps and explained everything clearly.',
    date: '2026-11-12',
    verified: true,
  },
  {
    id: 'srv-seed-checkup-2',
    serviceSlug: 'kham-tong-quat',
    author: 'Nguyễn Thảo My',
    petInfoVi: 'Bé Mochi · Mèo Anh lông ngắn',
    petInfoEn: 'Mochi · British Shorthair',
    serviceRating: 5,
    staffRating: 5,
    staffName: 'BS. Ngô Phước Toàn',
    staffRole: 'vet',
    serviceTags: ['Đúng giờ hẹn', 'Bé rất thoải mái'],
    staffTags: ['Nhẹ nhàng với bé', 'Tận tâm'],
    commentVi:
      'Đặt lịch online nên đến nơi được đón ngay không phải chờ. Bàn khám có sưởi ấm nên bé mèo nằm yên cho bác sĩ nghe tim phổi.',
    commentEn:
      'Booked online and got seen right on time. The warmed exam table kept my cat relaxed throughout the checkup.',
    date: '2026-11-08',
    verified: true,
  },
  {
    id: 'srv-seed-checkup-3',
    serviceSlug: 'kham-tong-quat',
    author: 'Phạm Hải Đăng',
    petInfoVi: 'Bé Bông · Poodle 2 tuổi',
    petInfoEn: 'Bong · 2yo Poodle',
    serviceRating: 4,
    staffRating: 5,
    staffName: 'BS. Nguyễn Thúc Hoàng Phương',
    staffRole: 'vet',
    serviceTags: ['Chi phí minh bạch', 'Quy trình chuyên nghiệp'],
    staffTags: ['Chẩn đoán chính xác'],
    commentVi:
      'Chi phí báo rõ theo từng mức cân nặng trước khi làm. Cuối tuần hơi đông một chút nhưng trải nghiệm khám và cập nhật sổ sức khỏe rất tốt.',
    commentEn:
      'Transparent pricing by weight tier. Slightly busy on weekends, yet the clinical exam and digital health record sync were great.',
    date: '2026-10-29',
    verified: true,
  },
  {
    id: 'srv-seed-spa-1',
    serviceSlug: 'spa-tam',
    author: 'Lê Hoàng Long',
    petInfoVi: 'Bé Bơ · Poodle Toy',
    petInfoEn: 'Bo · Toy Poodle',
    serviceRating: 5,
    staffRating: 5,
    staffName: 'Phan Thị Đình Thùy',
    staffRole: 'care_staff',
    serviceTags: ['Không gian sạch sẽ', 'Bé rất thoải mái'],
    staffTags: ['Tắm sạch & thơm', 'Cắt tỉa thẩm mỹ'],
    commentVi:
      'Gói tắm thảo mộc mùi dịu nhẹ, không gắt. Chị Thùy tỉa mặt tròn Teddy rất đều tay, lông bé mềm mượt thơm suốt cả tuần.',
    commentEn:
      'Gentle herbal bath scent and an adorable Teddy bear trim. Coat stayed silky and fresh all week.',
    date: '2026-11-15',
    verified: true,
  },
  {
    id: 'srv-seed-spa-2',
    serviceSlug: 'spa-tam',
    author: 'Vũ Bích Ngọc',
    petInfoVi: 'Bé Lucky · Golden Retriever',
    petInfoEn: 'Lucky · Golden Retriever',
    serviceRating: 5,
    staffRating: 5,
    staffName: 'Nguyễn Văn Tuấn Anh',
    staffRole: 'care_staff',
    serviceTags: ['Quy trình chuyên nghiệp', 'Đúng giờ hẹn'],
    staffTags: ['Kiên nhẫn với bé', 'Chu đáo'],
    commentVi:
      'Bé nhà mình nặng hơn 25kg khá hiếu động nhưng anh Tuấn Anh xử lý rất nhẹ nhàng, cập nhật đủ 4 bước chăm sóc cho mình yên tâm.',
    commentEn:
      'My 25kg Golden is super energetic, yet the care staff handled him patiently and kept me updated through all 4 steps.',
    date: '2026-11-06',
    verified: true,
  },
  {
    id: 'srv-seed-dental-1',
    serviceSlug: 'nha-khoa-thu-nho',
    author: 'Đỗ Mai Khanh',
    petInfoVi: 'Bé Milo · Phốc sóc 4 tuổi',
    petInfoEn: 'Milo · 4yo Pomeranian',
    serviceRating: 5,
    staffRating: 5,
    staffName: 'BS. Nguyễn Thúc Hoàng Phương',
    staffRole: 'vet',
    serviceTags: ['Quy trình chuyên nghiệp', 'Chi phí minh bạch'],
    staffTags: ['Khám kỹ lưỡng', 'Chẩn đoán chính xác'],
    commentVi:
      'Lấy cao răng bằng sóng siêu âm xong hơi thở bé thơm hẳn, nướu hết đỏ. Bác sĩ hướng dẫn cách vệ sinh răng tại nhà rất chi tiết.',
    commentEn:
      'Ultrasonic scaling cleared tartar completely and fixed bad breath. Great post-care brushing tips from the vet.',
    date: '2026-11-10',
    verified: true,
  },
  {
    id: 'srv-seed-dental-2',
    serviceSlug: 'nha-khoa-thu-nho',
    author: 'Hoàng Minh Trí',
    petInfoVi: 'Bé Kem · Mèo Ba Tư',
    petInfoEn: 'Kem · Persian Cat',
    serviceRating: 5,
    staffRating: 5,
    staffName: 'BS. Lê Huy Hoàng',
    staffRole: 'vet',
    serviceTags: ['Không gian sạch sẽ', 'Bé rất thoải mái'],
    staffTags: ['Nhẹ nhàng với bé', 'Tận tâm'],
    commentVi:
      'Quy trình kiểm tra tiền mê và theo dõi hồi tỉnh rất bài bản, gia đình cảm thấy hoàn toàn yên tâm khi gửi bé.',
    commentEn:
      'Thorough pre-anesthetic screening and recovery monitoring gave us complete peace of mind.',
    date: '2026-10-25',
    verified: true,
  },
  {
    id: 'srv-seed-vaccine-1',
    serviceSlug: 'tiem-phong-vaccine',
    author: 'Nguyễn Minh Anh',
    petInfoVi: 'Bé Chibi · Mèo Munchkin',
    petInfoEn: 'Chibi · Munchkin Cat',
    serviceRating: 5,
    staffRating: 5,
    staffName: 'BS. Ngô Phước Toàn',
    staffRole: 'vet',
    serviceTags: ['Đúng giờ hẹn', 'Quy trình chuyên nghiệp'],
    staffTags: ['Nhẹ nhàng với bé', 'Tư vấn rõ ràng'],
    commentVi:
      'Vaccine có tem nguồn gốc rõ ràng, bác sĩ kiểm tra thân nhiệt kỹ trước khi tiêm và tự cập nhật lịch mũi nhắc tiếp theo trên sổ sức khỏe.',
    commentEn:
      'Verified vaccine batch labels, thorough pre-shot temperature check, and automatic next-due reminder in the health passport.',
    date: '2026-11-11',
    verified: true,
  },
  {
    id: 'srv-seed-vaccine-2',
    serviceSlug: 'tiem-phong-vaccine',
    author: 'Trần Quốc Bảo',
    petInfoVi: 'Bé Su · Shiba Inu',
    petInfoEn: 'Su · Shiba Inu',
    serviceRating: 4,
    staffRating: 5,
    staffName: 'BS. Lê Huy Hoàng',
    staffRole: 'vet',
    serviceTags: ['Chi phí minh bạch', 'Không gian sạch sẽ'],
    staffTags: ['Tận tâm'],
    commentVi:
      'Bác sĩ tiêm mát tay, bé không bị mệt sau tiêm. Có phòng theo dõi 30 phút sau tiêm rất chuyên nghiệp.',
    commentEn:
      'Quick painless shot and a comfortable 30-minute post-vaccination observation lounge.',
    date: '2026-10-22',
    verified: true,
  },
  {
    id: 'srv-seed-deworm-1',
    serviceSlug: 'tay-giun-dinh-ky',
    author: 'Phan Lan Phương',
    petInfoVi: 'Bé Nấm · Thỏ Holland Lop',
    petInfoEn: 'Nam · Holland Lop Rabbit',
    serviceRating: 5,
    staffRating: 5,
    staffName: 'BS. Ngô Phước Toàn',
    staffRole: 'vet',
    serviceTags: ['Chi phí minh bạch', 'Đúng giờ hẹn'],
    staffTags: ['Nhẹ nhàng với bé', 'Tư vấn rõ ràng'],
    commentVi:
      'Cân đo chuẩn theo gram để chia liều thuốc an toàn cho thỏ nhỏ, nhanh gọn và nhắc lịch tẩy giun kỳ sau rất tiện.',
    commentEn:
      'Precise weight-based dosing safe for small rabbits, quick visit, and convenient reminder for the next cycle.',
    date: '2026-11-04',
    verified: true,
  },
];

/**
 * Kiểm tra một lịch hẹn (đơn hoặc combo `items`) có chứa dịch vụ `serviceSlug` hay không.
 */
export function doesBookingMatchServiceSlug(
  booking: Booking,
  serviceSlug: string
): boolean {
  const targetSlug = (serviceSlug || '').trim().toLowerCase();
  if (!targetSlug) return false;

  if (Array.isArray(booking.items) && booking.items.length > 0) {
    if (
      booking.items.some(
        (it) =>
          (it.serviceSlug || '').trim().toLowerCase() === targetSlug ||
          resolveServiceBySlugOrName(it.serviceSlug || it.serviceName).slug ===
            targetSlug
      )
    ) {
      return true;
    }
  }

  const resolved = resolveServiceBySlugOrName(
    booking.serviceSlug || booking.service
  );
  return resolved.slug.toLowerCase() === targetSlug;
}

/**
 * Tìm các lịch hẹn đã Hoàn thành của đúng user & đúng dịch vụ nhưng chưa đánh giá.
 * Dùng cho CTA "Viết đánh giá ngay" trên trang chi tiết dịch vụ (/dich-vu/[slug]).
 */
export function findPendingReviewBookingsForService(
  serviceSlug: string,
  bookings: Booking[],
  currentUser: UserAccount | null
): Booking[] {
  if (!currentUser) return [];
  return bookings
    .filter(
      (b) =>
        doesBookingBelongToUser(b, currentUser) &&
        isBookingEligibleForReview(b) &&
        !b.review &&
        doesBookingMatchServiceSlug(b, serviceSlug)
    )
    .sort((a, b) =>
      (b.completedAt || b.date || '').localeCompare(a.completedAt || a.date || '')
    );
}

/**
 * Hợp nhất đánh giá dịch vụ thực tế từ `bookings` và bộ seed chuẩn.
 * Hàm thuần — không đọc localStorage, không phát sinh sự kiện window.
 */
export function getServicePublicReviews(
  serviceSlug: string,
  bookings: Booking[] = []
): ServicePublicReviewItem[] {
  const targetSlug = (serviceSlug || '').trim().toLowerCase();
  const customerReviews: ServicePublicReviewItem[] = [];

  for (const b of bookings) {
    if (!b.review || !doesBookingMatchServiceSlug(b, targetSlug)) continue;
    const staffInfo = resolveBookingStaffInfo(b);
    const serviceRating = (b.review.serviceRating ?? b.review.rating) as
      | 1
      | 2
      | 3
      | 4
      | 5;
    const petLabel = b.petName ? `Bé ${b.petName}` : b.petType || 'Thú cưng';
    const petInfoVi = b.petBreed ? `${petLabel} · ${b.petBreed}` : petLabel;
    const petInfoEn = b.petName
      ? b.petBreed
        ? `${b.petName} · ${b.petBreed}`
        : b.petName
      : 'Animora Pet';

    customerReviews.push({
      id: `cust-srv-rev-${b.code || b.id}`,
      serviceSlug: targetSlug,
      author: b.fullName || 'Khách hàng Animora',
      petInfoVi,
      petInfoEn,
      serviceRating,
      staffRating: b.review.rating,
      staffName: b.review.staffName || staffInfo.primary.staffName,
      staffRole: b.review.staffRole || staffInfo.primary.staffRole,
      serviceTags: b.review.serviceTags,
      staffTags: b.review.tags,
      commentVi: b.review.comment,
      commentEn: b.review.comment,
      date: (b.review.createdAt || b.date || '').slice(0, 10),
      verified: true,
      isCustomerSubmission: true,
    });
  }

  const seedForService = SERVICE_SEED_REVIEWS.filter(
    (r) => r.serviceSlug === targetSlug
  );

  return [
    ...customerReviews.sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    ...seedForService,
  ];
}

/**
 * Tính điểm trung bình và phân bố 1★–5★ của 1 dịch vụ (live theo `bookings`).
 */
export function getServiceRatingSummary(
  serviceSlug: string,
  bookings: Booking[] = []
): ServiceRatingSummary {
  const reviews = getServicePublicReviews(serviceSlug, bookings);
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  let sum = 0;
  for (const r of reviews) {
    distribution[r.serviceRating] += 1;
    sum += r.serviceRating;
  }

  const totalCount = reviews.length;
  const averageRating =
    totalCount > 0 ? Math.round((sum / totalCount) * 10) / 10 : 5.0;

  return {
    averageRating,
    totalCount,
    distribution,
  };
}

