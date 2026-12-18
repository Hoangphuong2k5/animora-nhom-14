import { api, apiRaw } from './apiClient';
import {
  SERVICES_DATA,
  resolveServiceImage,
  type ServiceCategoryId,
  type ServiceEntity,
  type ServiceIconType,
  type ServicePriceRow,
} from '@/data/servicesData';
import type { ServicePublicReviewItem as ServicePublicReview } from '@/utils/serviceReviewHelpers';

export type SpeciesCode = 'DOG' | 'CAT' | 'RODENT' | 'RABBIT';

export interface PetSpeciesDTO {
  species_id: number;
  species_code: SpeciesCode;
  species_name: string;
}

export interface WeightTierDTO {
  weight_tier_id: number;
  species_id: number;
  species_code: SpeciesCode;
  species_name: string;
  tier_name: string;
  min_weight_kg: number;
  max_weight_kg: number | null;
  sort_order: number;
}

export interface ServicePriceItemDTO {
  service_price_id?: number;
  service_id?: number;
  species_id: number;
  species_code: SpeciesCode;
  species_name?: string;
  weight_tier_id: number | null;
  tier_name?: string | null;
  min_weight_kg?: number | null;
  max_weight_kg?: number | null;
  sort_order?: number | null;
  price: number;
}

export interface BackendServiceReviewDTO {
  review_id?: number;
  id?: number;
  author?: string;
  customer_name?: string;
  pet_name?: string;
  species_name?: string;
  service_rating?: number;
  rating?: number;
  staff_rating?: number;
  staff_name?: string;
  staff_role?: string;
  comment?: string;
  tags?: string[];
  created_at?: string;
  is_verified?: boolean;
}

export interface BackendServiceDTO {
  id?: number;
  service_id?: number;
  service_code?: string;
  slug?: string;
  name?: string;
  service_name?: string;
  category_name?: string;
  service_category_id?: number;
  service_kind?: string;
  is_weight_based?: boolean;
  duration_min?: number;
  duration_minutes?: number;
  description?: string | null;
  thumbnail_url?: string | null;
  thumbnailUrl?: string | null;
  image?: string | null;
  price?: number;
  min_price?: number;
  is_active?: boolean;
  allow_postpay?: boolean;
  prices?: ServicePriceItemDTO[];
  reviews?: BackendServiceReviewDTO[];
  rating_avg?: number;
  review_count?: number;
}

export interface LiveServiceEntity extends ServiceEntity {
  serviceId: number;
  serviceCode: string;
  speciesPrices: ServicePriceItemDTO[];
  ratingAvg: number;
  reviewCount: number;
  reviews: ServicePublicReview[];
}

export const SERVICE_CODE_TO_SLUG: Record<string, string> = {
  'SV-KHAM-TQ': 'kham-tong-quat',
  'SV-TIEM': 'tiem-phong-vaccine',
  'SV-TAY-GIUN': 'tay-giun-dinh-ky',
  'SV-XN': 'sieu-am-xet-nghiem',
  'SV-TAM': 'tam-ve-sinh',
  'SV-CAT-TIA': 'cat-tia-tao-kieu',
  'SV-SPA': 'spa-tam',
  'SV-TAI-MONG': 've-sinh-tai-mong',
};

export const SLUG_TO_ICON: Record<string, ServiceIconType> = {
  'kham-tong-quat': 'checkup',
  'tiem-phong-vaccine': 'vaccine',
  'tay-giun-dinh-ky': 'deworm',
  'sieu-am-xet-nghiem': 'checkup',
  'tam-ve-sinh': 'spa',
  'cat-tia-tao-kieu': 'spa',
  'spa-tam': 'spa',
  've-sinh-tai-mong': 'spa',
  'nha-khoa-thu-nho': 'dental',
};

const SERVICE_ENGLISH_TITLES: Record<string, string> = {
  'SV-KHAM-TQ': 'General Health Checkup',
  'SV-TIEM': 'Vaccination',
  'SV-TAY-GIUN': 'Deworming & Parasite Care',
  'SV-XN': 'Ultrasound & Basic Lab Tests',
  'SV-TAM': 'Hygienic Bath & Dry',
  'SV-CAT-TIA': 'Styling & Coat Grooming',
  'SV-SPA': 'Herbal Spa & Massage',
  'SV-TAI-MONG': 'Ear Cleaning & Nail Trim',
};

function toSlugFallback(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatDurationLabel(minutes: number, isVi: boolean): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hrs = minutes / 60;
    return isVi ? `${hrs} giờ` : `${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
  }
  return isVi ? `${minutes} phút` : `${minutes} mins`;
}

function resolveCategory(dto: BackendServiceDTO): Exclude<ServiceCategoryId, 'all'> {
  const kind = String(dto.service_kind ?? '').toUpperCase();
  if (kind === 'CARE' || kind === 'SPA') return 'spa';
  if (kind === 'MEDICAL' || kind === 'VET') return 'vet';
  const catName = String(dto.category_name ?? '').toLowerCase();
  if (catName.includes('spa') || catName.includes('chăm sóc')) return 'spa';
  return 'vet';
}

function mapReviewDto(
  dto: BackendServiceReviewDTO,
  serviceSlug: string,
  serviceName: string
): ServicePublicReview {
  const ratingRaw = Number(dto.service_rating ?? dto.rating ?? 5);
  const clampedRating = Math.min(5, Math.max(1, Math.round(ratingRaw))) as 1 | 2 | 3 | 4 | 5;
  const staffRoleRaw = String(dto.staff_role ?? '').toUpperCase();
  const staffRole =
    staffRoleRaw === 'BS' || staffRoleRaw === 'VET'
      ? 'vet'
      : staffRoleRaw === 'NVCS' || staffRoleRaw === 'CARE_STAFF'
        ? 'care_staff'
        : undefined;

  void serviceName; // ServicePublicReviewItem không lưu tên dịch vụ (đã có serviceSlug)
  return {
    id: String(dto.review_id ?? dto.id ?? `rev-${Math.random().toString(36).slice(2, 8)}`),
    serviceSlug,
    author: dto.author || dto.customer_name || 'Khách hàng Animora',
    petInfoVi: [dto.pet_name, dto.species_name].filter(Boolean).join(' · ') || 'Thú cưng Animora',
    petInfoEn: [dto.pet_name, dto.species_name].filter(Boolean).join(' · ') || 'Animora Pet',
    serviceRating: clampedRating,
    staffName: dto.staff_name || undefined,
    staffRole,
    staffRating:
      typeof dto.staff_rating === 'number'
        ? (Math.min(5, Math.max(1, Math.round(dto.staff_rating))) as 1 | 2 | 3 | 4 | 5)
        : undefined,
    serviceTags: Array.isArray(dto.tags) ? dto.tags : undefined,
    commentVi: dto.comment || '',
    commentEn: dto.comment || '',
    date: dto.created_at ? String(dto.created_at).split('T')[0] : '',
    verified: dto.is_verified !== false,
  };
}

export function mapBackendServiceToLiveEntity(dto: BackendServiceDTO): LiveServiceEntity {
  const serviceId = Number(dto.service_id ?? dto.id ?? 0);
  const serviceCode = String(dto.service_code ?? '').trim();
  const serviceName = String(dto.service_name ?? dto.name ?? 'Dịch vụ Animora').trim();
  const slug =
    dto.slug?.trim() ||
    (serviceCode && SERVICE_CODE_TO_SLUG[serviceCode]) ||
    toSlugFallback(serviceName) ||
    String(serviceId);

  const category = resolveCategory(dto);
  const baseTemplate = SERVICES_DATA.find(
    (s) => s.slug === slug || (category === 'spa' && slug.includes('tam') && s.slug === 'spa-tam')
  );

  const durationMinutes = Number(dto.duration_minutes ?? dto.duration_min ?? 30);
  const speciesPrices: ServicePriceItemDTO[] = Array.isArray(dto.prices)
    ? dto.prices.map((p) => ({
        ...p,
        price: Number(p.price ?? 0),
      }))
    : [];

  const priceValues = speciesPrices
    .map((p) => Number(p.price))
    .filter((v) => Number.isFinite(v) && v > 0);
  const priceFrom =
    priceValues.length > 0
      ? Math.min(...priceValues)
      : Number(dto.min_price ?? dto.price ?? 0);

  const dogPriceRows: ServicePriceRow[] = speciesPrices
    .filter((p) => p.species_code === 'DOG')
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((p) => ({
      weightRangeVi: p.tier_name || 'Tiêu chuẩn (Chó)',
      weightRangeEn: p.tier_name || 'Standard (Dog)',
      price: Number(p.price),
    }));

  const fallbackPriceRows: ServicePriceRow[] =
    dogPriceRows.length > 0
      ? dogPriceRows
      : speciesPrices.length > 0
        ? speciesPrices.slice(0, 4).map((p) => ({
            weightRangeVi: `${p.species_name || p.species_code}${p.tier_name ? ` · ${p.tier_name}` : ''}`,
            weightRangeEn: `${p.species_code}${p.tier_name ? ` · ${p.tier_name}` : ''}`,
            price: Number(p.price),
          }))
        : [
            {
              weightRangeVi: 'Giá tiêu chuẩn',
              weightRangeEn: 'Standard price',
              price: priceFrom,
            },
          ];

  const isWeightBased = Boolean(dto.is_weight_based);
  const descText = dto.description?.trim();
  const reviews = Array.isArray(dto.reviews)
    ? dto.reviews.map((r) => mapReviewDto(r, slug, serviceName))
    : [];

  return {
    id: serviceId > 0 ? String(serviceId) : slug,
    serviceId,
    serviceCode: serviceCode || `SV-${serviceId}`,
    slug,
    image: resolveServiceImage({
      image: dto.thumbnail_url ?? dto.thumbnailUrl ?? dto.image,
      slug,
      serviceCode,
      category,
    }),
    minAdvanceHours: 3,
    name: {
      vi: serviceName,
      en: SERVICE_ENGLISH_TITLES[serviceCode] || baseTemplate?.name.en || serviceName,
    },
    category,
    categoryLabel:
      category === 'vet'
        ? { vi: dto.category_name || 'Khám lâm sàng', en: 'Veterinary & Clinical' }
        : { vi: dto.category_name || 'Chăm sóc & Spa', en: 'Care & Spa' },
    icon: SLUG_TO_ICON[slug] ?? baseTemplate?.icon ?? (category === 'spa' ? 'spa' : 'checkup'),
    shortDescription: {
      vi:
        descText ||
        baseTemplate?.shortDescription.vi ||
        `Dịch vụ ${serviceName} chuyên biệt cho Chó, Mèo, Chuột và Thỏ tại Animora.`,
      en:
        baseTemplate?.shortDescription.en ||
        `Specialized ${SERVICE_ENGLISH_TITLES[serviceCode] || serviceName} for Dogs, Cats, Rodents & Rabbits.`,
    },
    description: {
      vi: descText
        ? [descText]
        : baseTemplate?.description.vi || [
            `Dịch vụ ${serviceName} được thực hiện bởi đội ngũ chuyên môn Animora theo quy trình Fear-Free chuẩn 4 loài.`,
          ],
      en: baseTemplate?.description.en || [
        `${SERVICE_ENGLISH_TITLES[serviceCode] || serviceName} delivered by Animora specialists using Fear-Free multi-species protocols.`,
      ],
    },
    duration: {
      vi: formatDurationLabel(durationMinutes, true),
      en: formatDurationLabel(durationMinutes, false),
    },
    durationMinutes,
    priceFrom,
    dependsOnWeight: isWeightBased,
    defaultPaymentTiming:
      dto.allow_postpay === false
        ? 'prepaid'
        : 'postpaid',
    suitablePets: {
      vi: 'Chó, Mèo, Chuột, Thỏ',
      en: 'Dogs, Cats, Rodents & Rabbits',
    },
    included: baseTemplate?.included ?? {
      vi: [
        'Kiểm tra tổng thể & đối chiếu cân nặng trước khi thực hiện',
        'Cập nhật tự động vào Sổ sức khỏe điện tử của bé',
      ],
      en: [
        'Pre-service wellness & weight check',
        'Auto-synced to your pet digital health passport',
      ],
    },
    steps: baseTemplate?.steps ?? [
      {
        titleVi: 'Tiếp nhận & kiểm tra ban đầu',
        titleEn: 'Check-in & Initial Assessment',
        textVi: 'Kiểm tra tình trạng sức khỏe, cân nặng và lưu ý đặc biệt của bé.',
        textEn: 'Check pet wellness, weight, and any special care notes.',
      },
      {
        titleVi: 'Thực hiện chuyên môn',
        titleEn: 'Specialist Delivery',
        textVi: 'Bác sĩ / Nhân viên chăm sóc thực hiện đúng quy trình Fear-Free.',
        textEn: 'Doctor or Care Staff delivers the service using Fear-Free steps.',
      },
      {
        titleVi: 'Hoàn tất & cập nhật Sổ sức khỏe',
        titleEn: 'Wrap-up & Passport Sync',
        textVi: 'Bàn giao bé và ghi nhận kết quả vào lịch sử chăm sóc.',
        textEn: 'Hand over your pet and record outcomes in their health log.',
      },
    ],
    priceTable: fallbackPriceRows,
    tips: baseTemplate?.tips ?? {
      vi: [
        'Đặt lịch Online trước tối thiểu 3 giờ (T2–T7, 08:00–17:00, nghỉ trưa 12:00–13:00).',
      ],
      en: [
        'Book online at least 3 hours ahead (Mon–Sat, 08:00–17:00, lunch break 12:00–13:00).',
      ],
    },
    faq: baseTemplate?.faq ?? [],
    speciesPrices,
    ratingAvg: Number(dto.rating_avg ?? 5),
    reviewCount: Number(dto.review_count ?? reviews.length),
    reviews,
  };
}

export async function fetchWeightTiers(): Promise<WeightTierDTO[]> {
  const rows = await api<WeightTierDTO[]>('/weight-tiers', { method: 'GET' });
  return Array.isArray(rows) ? rows : [];
}

export async function fetchPetSpecies(): Promise<PetSpeciesDTO[]> {
  const rows = await api<PetSpeciesDTO[]>('/pet-species', { method: 'GET' });
  return Array.isArray(rows) ? rows : [];
}

export async function fetchPublicServices(params?: {
  category?: string;
  service_kind?: string;
  search?: string;
  species_id?: number;
  is_active?: boolean;
}): Promise<LiveServiceEntity[]> {
  const qs = new URLSearchParams({ limit: '50', page: '1' });
  if (params?.is_active !== undefined) {
    qs.set('is_active', String(params.is_active));
  } else {
    qs.set('is_active', 'true');
  }
  if (params?.category) qs.set('category', params.category);
  if (params?.service_kind) qs.set('service_kind', params.service_kind);
  if (params?.search) qs.set('search', params.search);
  if (params?.species_id) qs.set('species_id', String(params.species_id));

  const envelope = await apiRaw<BackendServiceDTO[] | { items?: BackendServiceDTO[] }>(
    `/services?${qs.toString()}`,
    { method: 'GET' }
  );
  const rawList = Array.isArray(envelope.data)
    ? envelope.data
    : Array.isArray(envelope.data?.items)
      ? envelope.data.items
      : [];
  return rawList.map(mapBackendServiceToLiveEntity);
}

export async function fetchPublicServiceBySlugOrId(
  idOrSlug: string | number
): Promise<LiveServiceEntity> {
  const dto = await api<BackendServiceDTO>(
    `/services/${encodeURIComponent(String(idOrSlug))}`,
    { method: 'GET' }
  );
  return mapBackendServiceToLiveEntity(dto);
}

export async function fetchAllServicesRawApi(options?: {
  includeInactive?: boolean;
}): Promise<BackendServiceDTO[]> {
  const qs = new URLSearchParams({ limit: '100', page: '1' });
  if (options?.includeInactive) {
    qs.set('include_inactive', 'true');
  }
  const envelope = await apiRaw<BackendServiceDTO[] | { items?: BackendServiceDTO[] }>(
    `/services?${qs.toString()}`,
    { method: 'GET' }
  );
  if (Array.isArray(envelope.data)) return envelope.data;
  if (Array.isArray(envelope.data?.items)) return envelope.data.items;
  return [];
}

export interface AdminServicePriceInput {
  species_code: SpeciesCode;
  weight_tier_id?: number | null;
  sort_order?: number | null;
  price: number;
}

export async function createAdminServiceApi(payload: {
  name: string;
  category?: string;
  service_kind: 'medical' | 'care';
  is_weight_based?: boolean;
  description?: string;
  thumbnail_url?: string | null;
  price?: number;
  prices?: AdminServicePriceInput[];
  duration_min: number;
  allow_postpay?: boolean;
  is_active?: boolean;
  reason?: string;
}) {
  return api<BackendServiceDTO>('/services', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminServiceApi(
  serviceId: number | string,
  payload: {
    name?: string;
    category?: string;
    service_kind?: 'medical' | 'care';
    is_weight_based?: boolean;
    description?: string;
    price?: number;
    prices?: AdminServicePriceInput[];
    duration_min?: number;
    allow_postpay?: boolean;
    is_active?: boolean;
    reason?: string;
  }
) {
  return api<BackendServiceDTO>(`/services/${serviceId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminServiceStatusApi(
  serviceId: number | string,
  isActive: boolean,
  reason?: string
) {
  return api<BackendServiceDTO>(`/services/${serviceId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active: isActive, ...(reason ? { reason } : {}) }),
  });
}

export async function bulkAdjustServicePricesApi(payload: {
  scope: 'all' | 'vet' | 'spa' | 'medical' | 'care';
  percent: number;
  reason: string;
}): Promise<{
  scope: string;
  percent: number;
  affectedServices: number;
  affectedPriceRows: number;
}> {
  return api('/services/bulk-price-adjust', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminServiceApi(serviceId: number | string, reason?: string) {
  const qs = reason ? `?reason=${encodeURIComponent(reason)}` : '';
  return api(`/services/${serviceId}${qs}`, { method: 'DELETE' });
}
