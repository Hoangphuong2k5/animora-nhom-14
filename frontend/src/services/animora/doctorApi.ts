import { api } from './apiClient';
import { resolveStaffAvatarFallback } from '@/utils/mediaFallbacks';
import type {
  DoctorDirectoryItem,
  StaffPublicReviewItem,
} from '@/data/doctorsDirectory';

export interface BackendDoctorReviewDTO {
  review_id?: number;
  id?: number;
  author?: string;
  customer_name?: string;
  rating?: number;
  staff_rating?: number;
  service_rating?: number;
  service_name?: string;
  pet_name?: string;
  tags?: string[];
  comment?: string;
  created_at?: string;
  is_verified?: boolean;
}

export interface BackendDoctorDTO {
  staff_id?: number;
  user_id?: number;
  id?: number | string;
  staff_code?: string;
  full_name?: string;
  fullName?: string;
  name?: string;
  staff_role?: 'BS' | 'NVCS' | string;
  role_code?: string;
  specialization?: string | null;
  biography?: string | null;
  avatar_url?: string | null;
  avatar?: string | null;
  hire_date?: string | null;
  experience_years?: number | null;
  rating_avg?: number | null;
  rating?: number | null;
  review_count?: number | null;
  completed_cases?: number | null;
  recent_reviews?: BackendDoctorReviewDTO[];
  reviews?: BackendDoctorReviewDTO[];
}

export interface LiveDoctorDirectoryItem extends DoctorDirectoryItem {
  staffId: number;
  userId: number;
  staffCode: string;
  reviews: StaffPublicReviewItem[];
}

function calcExperienceYears(hireDate?: string | null, explicit?: number | null): number {
  if (typeof explicit === 'number' && Number.isFinite(explicit) && explicit > 0) {
    return explicit;
  }
  if (!hireDate) return 3;
  const parsed = new Date(hireDate);
  if (Number.isNaN(parsed.getTime())) return 3;
  const diffYears = Math.max(1, new Date().getFullYear() - parsed.getFullYear());
  return diffYears;
}

function mapDoctorReview(raw: BackendDoctorReviewDTO): StaffPublicReviewItem {
  const ratingVal = Number(raw.staff_rating ?? raw.rating ?? 5);
  const clamped = Math.min(5, Math.max(1, Math.round(ratingVal))) as 1 | 2 | 3 | 4 | 5;
  return {
    id: String(raw.review_id ?? raw.id ?? `doc-rev-${Math.random().toString(36).slice(2, 8)}`),
    author: raw.author || raw.customer_name || 'Khách hàng Animora',
    rating: clamped,
    serviceRating:
      typeof raw.service_rating === 'number'
        ? (Math.min(5, Math.max(1, Math.round(raw.service_rating))) as 1 | 2 | 3 | 4 | 5)
        : undefined,
    serviceName: raw.service_name || 'Dịch vụ Animora',
    petName: raw.pet_name || undefined,
    tags: Array.isArray(raw.tags) ? raw.tags : undefined,
    comment: raw.comment || '',
    date: raw.created_at ? String(raw.created_at).split('T')[0] : '',
    verified: raw.is_verified !== false,
  };
}

export function mapBackendDoctorToDirectoryItem(
  dto: BackendDoctorDTO
): LiveDoctorDirectoryItem {
  const staffId = Number(dto.staff_id ?? dto.id ?? 0);
  const userId = Number(dto.user_id ?? 0);
  const staffCode = String(dto.staff_code ?? `STF-${staffId}`);
  const rawRole = String(dto.staff_role ?? dto.role_code ?? 'BS').toUpperCase();
  const isVet = rawRole === 'BS' || rawRole === 'VET' || rawRole === 'DOCTOR';

  const name = String(dto.full_name ?? dto.fullName ?? dto.name ?? 'Chuyên viên Animora').trim();
  const specialty =
    dto.specialization?.trim() ||
    (isVet
      ? 'Khám lâm sàng, tiêm chủng & điều trị đa loài'
      : 'Tắm thảo mộc, cắt tỉa tạo kiểu & chăm sóc nhẹ nhàng');
  const bio =
    dto.biography?.trim() ||
    (isVet
      ? 'Bác sĩ thú y tận tâm với quy trình Fear-Free cho Chó, Mèo, Chuột và Thỏ.'
      : 'Nhân viên chăm sóc chuyên nghiệp, nhẹ nhàng giảm căng thẳng cho thú cưng.');

  const rating = Number(dto.rating_avg ?? dto.rating ?? 5);
  const reviewListRaw = Array.isArray(dto.reviews)
    ? dto.reviews
    : Array.isArray(dto.recent_reviews)
      ? dto.recent_reviews
      : [];
  const reviews = reviewListRaw.map(mapDoctorReview);
  const reviewCount = Number(dto.review_count ?? reviews.length ?? 0);
  const completedCases = Number(dto.completed_cases ?? 0);

  return {
    id: String(staffId || dto.id || staffCode),
    staffId,
    userId,
    staffCode,
    canonicalExpertId: String(staffId || dto.id || staffCode),
    name,
    roleTitleVi: isVet ? 'Bác sĩ Thú y' : 'Nhân viên Chăm sóc & Spa',
    roleTitleEn: isVet ? 'Veterinarian' : 'Pet Care & Spa Specialist',
    expertType: isVet ? 'vet' : 'groomer',
    staffRole: isVet ? 'vet' : 'care_staff',
    avatar:
      dto.avatar_url?.trim() ||
      dto.avatar?.trim() ||
      resolveStaffAvatarFallback({
        role: isVet ? 'vet' : 'care_staff',
        staffCode,
        staffId,
        userId,
        fullName: name,
      }),
    specialtyVi: specialty,
    specialtyEn: specialty,
    experienceYears: calcExperienceYears(dto.hire_date, dto.experience_years),
    baseRating: rating,
    baseReviewCount: reviewCount,
    rating,
    reviewCount,
    completedCases,
    serviceCategories: isVet ? ['vet'] : ['spa'],
    bioVi: bio,
    bioEn: bio,
    reviews,
  };
}

export async function fetchPublicDoctors(params?: {
  role?: 'BS' | 'NVCS';
  type?: 'vet' | 'groomer';
  search?: string;
}): Promise<LiveDoctorDirectoryItem[]> {
  const qs = new URLSearchParams();
  if (params?.role) qs.set('role', params.role);
  if (params?.type) qs.set('type', params.type);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString() ? `?${qs.toString()}` : '';

  const rows = await api<BackendDoctorDTO[]>(`/doctors${query}`, { method: 'GET' });
  return Array.isArray(rows) ? rows.map(mapBackendDoctorToDirectoryItem) : [];
}

export interface PublicPublishedReviewDTO {
  review_id: number;
  appointment_id: number;
  rating: number;
  comment: string;
  created_at?: string | null;
  customer_name: string;
  customer_avatar?: string | null;
  pet_name?: string | null;
  pet_avatar?: string | null;
  species_name?: string | null;
  breed_name?: string | null;
  staff_name?: string | null;
  staff_role?: string | null;
  service_name?: string | null;
}

export interface PublicPublishedReviewsResponse {
  total_reviews: number;
  average_rating: number;
  items: PublicPublishedReviewDTO[];
}

export async function fetchPublicServiceReviews(
  limit = 12
): Promise<PublicPublishedReviewsResponse> {
  const data = await api<PublicPublishedReviewsResponse>(
    `/doctors/reviews?limit=${Math.min(30, Math.max(1, limit))}`,
    { method: 'GET' }
  );
  return {
    total_reviews: Number(data?.total_reviews || 0),
    average_rating: Number(data?.average_rating || 0),
    items: Array.isArray(data?.items) ? data.items : [],
  };
}

export async function fetchPublicDoctorById(
  id: string | number
): Promise<LiveDoctorDirectoryItem> {
  const dto = await api<BackendDoctorDTO>(
    `/doctors/${encodeURIComponent(String(id))}`,
    { method: 'GET' }
  );
  return mapBackendDoctorToDirectoryItem(dto);
}
