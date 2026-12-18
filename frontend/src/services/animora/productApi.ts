import { api, apiRaw } from './apiClient';
import type {
  Product,
  ProductCategory,
  ProductReview,
  ShopPetGroup,
} from '@/types';

export interface BackendProductCategoryDTO {
  product_category_id: number;
  category_name: string;
  description?: string | null;
  product_count?: number;
}

export interface BackendProductReviewDTO {
  review_id?: number;
  id?: number;
  product_id?: number;
  author?: string;
  customer_name?: string;
  pet_info?: string;
  rating?: number;
  stars?: number;
  comment?: string;
  text?: string;
  created_at?: string;
}

export interface BackendProductDTO {
  id?: number | string;
  product_id?: number;
  slug?: string;
  sku?: string;
  product_code?: string;
  product_category_id?: number;
  category_name?: string;
  category?: string;
  name?: string;
  product_name?: string;
  brand?: string | null;
  unit_name?: string | null;
  spec?: string | null;
  product_type?: 'RETAIL' | 'MEDICINE' | 'VACCINE' | string;
  description?: string | null;
  thumbnail_url?: string | null;
  image?: string | null;
  price?: number;
  unit_price?: number;
  original_price?: number | null;
  originalPrice?: number | null;
  oldPrice?: number;
  discount_percent?: number;
  discountPercent?: number;
  requires_prescription?: boolean;
  requiresPrescription?: boolean;
  target_species_codes?: string | null;
  petTypes?: ShopPetGroup[];
  stock?: number;
  stock_quantity?: number;
  is_hidden?: boolean;
  rating?: number;
  rating_avg?: number;
  review_count?: number;
  reviewCount?: number;
  reviews?: BackendProductReviewDTO[];
}

const FALLBACK_PRODUCT_IMAGE = '/assets/products/nutripet-organic-2kg.png';

export function calcDiscountPercent(
  price: number,
  oldPrice?: number | null
): number {
  const safePrice = Number(price || 0);
  const safeOldPrice = Number(oldPrice || 0);
  if (!Number.isFinite(safeOldPrice) || safeOldPrice <= safePrice) {
    return 0;
  }
  return Math.max(
    1,
    Math.round(((safeOldPrice - safePrice) / safeOldPrice) * 100)
  );
}

export function toVietnameseSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapCategoryNameToProductCategory(
  categoryName: string,
  productName: string,
  productType: string,
  requiresPrescription: boolean
): ProductCategory {
  const cat = categoryName.trim().toLowerCase();
  const prod = productName.trim().toLowerCase();
  const pType = productType.trim().toUpperCase();

  if (
    requiresPrescription ||
    pType === 'MEDICINE' ||
    pType === 'VACCINE' ||
    cat.includes('thuốc') ||
    cat.includes('vắc-xin') ||
    cat.includes('vaccine')
  ) {
    return 'medicine';
  }
  if (cat.includes('đồ chơi') || cat.includes('toy')) return 'toys';
  if (cat.includes('thức ăn') || cat.includes('đồ ăn') || cat.includes('food')) {
    return 'food';
  }
  if (
    cat.includes('chăm sóc') ||
    cat.includes('vệ sinh') ||
    cat.includes('dinh dưỡng') ||
    cat.includes('đồ uống') ||
    cat.includes('care')
  ) {
    return 'care';
  }
  if (cat.includes('phụ kiện') || cat.includes('accessories')) {
    if (
      prod.includes('bóng') ||
      prod.includes('đồ chơi') ||
      prod.includes('cào móng') ||
      prod.includes('vòng chạy')
    ) {
      return 'toys';
    }
    return 'accessories';
  }
  return 'accessories';
}

function mapSpeciesCodesToShopPetGroups(
  rawCodes?: string | null,
  preMapped?: ShopPetGroup[]
): ShopPetGroup[] {
  if (Array.isArray(preMapped) && preMapped.length > 0) {
    return preMapped;
  }
  const codes = String(rawCodes ?? '')
    .toUpperCase()
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  const groups = new Set<ShopPetGroup>();
  for (const code of codes) {
    if (code === 'DOG') groups.add('dog');
    if (code === 'CAT') groups.add('cat');
    if (code === 'RABBIT' || code === 'RODENT') groups.add('rabbit_rodent');
  }
  if (groups.size === 0) {
    return ['dog', 'cat', 'rabbit_rodent'];
  }
  return Array.from(groups);
}

export function mapBackendProductToFrontend(dto: BackendProductDTO): Product {
  const productId = String(dto.product_id ?? dto.id ?? dto.product_code ?? '');
  const name = String(dto.product_name ?? dto.name ?? 'Sản phẩm Animora').trim();
  const slug =
    dto.slug?.trim() ||
    toVietnameseSlug(name) ||
    dto.product_code?.toLowerCase() ||
    productId;
  const requiresPrescription = Boolean(
    dto.requires_prescription ?? dto.requiresPrescription
  );
  const stock = Number(dto.stock_quantity ?? dto.stock ?? 0);
  const category = mapCategoryNameToProductCategory(
    dto.category_name ?? dto.category ?? '',
    name,
    dto.product_type ?? '',
    requiresPrescription
  );
  const imageUrl =
    dto.thumbnail_url?.trim() || dto.image?.trim() || FALLBACK_PRODUCT_IMAGE;
  const unitName = dto.unit_name?.trim() || dto.spec?.trim() || 'Tiêu chuẩn';
  const price = Number(dto.unit_price ?? dto.price ?? 0);
  const rawOriginalPrice =
    dto.oldPrice ?? dto.original_price ?? dto.originalPrice;
  const parsedOriginalPrice =
    rawOriginalPrice !== null && rawOriginalPrice !== undefined
      ? Number(rawOriginalPrice)
      : NaN;
  const hasDiscount =
    Number.isFinite(parsedOriginalPrice) && parsedOriginalPrice > price;
  const oldPrice = hasDiscount ? parsedOriginalPrice : undefined;
  const discountPercent = hasDiscount
    ? Number(
        dto.discountPercent ??
          dto.discount_percent ??
          calcDiscountPercent(price, parsedOriginalPrice)
      )
    : undefined;

  return {
    id: productId,
    slug,
    name,
    price,
    ...(oldPrice !== undefined ? { oldPrice } : {}),
    ...(discountPercent !== undefined ? { discountPercent } : {}),
    category,
    petTypes: mapSpeciesCodesToShopPetGroups(
      dto.target_species_codes,
      dto.petTypes
    ),
    brand: dto.brand?.trim() || 'Animora',
    spec: unitName,
    specEn: unitName,
    image: imageUrl,
    images: [imageUrl],
    badges: stock <= 0 ? ['out_of_stock'] : undefined,
    stock,
    description:
      dto.description?.trim() ||
      `${name} — Sản phẩm chính hãng được kiểm định bởi đội ngũ thú y Animora.`,
    rating: Number(dto.rating_avg ?? dto.rating ?? 0),
    reviewCount: Number(dto.review_count ?? dto.reviewCount ?? 0),
    createdAtOrder: Number(dto.product_id ?? 0),
    requiresPrescription,
    ...(requiresPrescription && dto.product_code
      ? { medicineId: dto.product_code }
      : {}),
  };
}

export function mapBackendProductReview(
  raw: BackendProductReviewDTO,
  productId: string
): ProductReview {
  const stars = Math.min(
    5,
    Math.max(1, Math.round(Number(raw.rating ?? raw.stars ?? 5)))
  );
  return {
    id: String(raw.review_id ?? raw.id ?? `rev-${Math.random().toString(36).slice(2, 8)}`),
    productId: String(raw.product_id ?? productId),
    author: raw.author || raw.customer_name || 'Khách hàng Animora',
    petInfoVi: raw.pet_info || 'Khách hàng đã mua tại Animora',
    petInfoEn: raw.pet_info || 'Verified Animora shopper',
    stars,
    textVi: raw.comment || raw.text || '',
    textEn: raw.comment || raw.text || '',
    date: raw.created_at ? String(raw.created_at).split('T')[0] : '',
  };
}

export interface FetchPublicProductsParams {
  category?: string;
  product_category_id?: number;
  species?: 'DOG' | 'CAT' | 'RODENT' | 'RABBIT';
  search?: string;
  sort?: 'price_asc' | 'price_desc' | 'rating_desc' | 'newest';
  include_rx?: boolean;
  include_out_of_stock?: boolean;
  page?: number;
  limit?: number;
}

export async function fetchPublicProducts(
  params?: FetchPublicProductsParams
): Promise<Product[]> {
  const qs = new URLSearchParams({
    page: String(params?.page ?? 1),
    limit: String(params?.limit ?? 100),
  });
  if (params?.category) qs.set('category', params.category);
  if (params?.product_category_id) {
    qs.set('product_category_id', String(params.product_category_id));
  }
  if (params?.species) qs.set('species', params.species);
  if (params?.search) qs.set('search', params.search);
  if (params?.sort) qs.set('sort', params.sort);
  if (params?.include_rx) qs.set('include_rx', 'true');
  if (params?.include_out_of_stock) qs.set('include_out_of_stock', 'true');

  const envelope = await apiRaw<BackendProductDTO[] | { items?: BackendProductDTO[] }>(
    `/products?${qs.toString()}`,
    { method: 'GET' }
  );
  const rawList = Array.isArray(envelope.data)
    ? envelope.data
    : Array.isArray(envelope.data?.items)
      ? envelope.data.items
      : [];
  return rawList.map(mapBackendProductToFrontend);
}

/**
 * Legacy helper name kept for callers importing `fetchProducts` from `./productApi`.
 * Calls live `/api/v1/products` without any mock fallback.
 */
export async function fetchProducts(): Promise<Product[]> {
  return fetchPublicProducts({ include_out_of_stock: true, limit: 100 });
}

export async function fetchPublicProductBySlugOrId(
  idOrSlug: string | number
): Promise<{ product: Product; reviews: ProductReview[] }> {
  const dto = await api<BackendProductDTO>(
    `/products/${encodeURIComponent(String(idOrSlug))}`,
    { method: 'GET' }
  );
  const product = mapBackendProductToFrontend(dto);
  const reviews = Array.isArray(dto.reviews)
    ? dto.reviews.map((r) => mapBackendProductReview(r, product.id))
    : [];
  return { product, reviews };
}

export async function fetchProductCategories(): Promise<BackendProductCategoryDTO[]> {
  const rows = await api<BackendProductCategoryDTO[]>('/product-categories', {
    method: 'GET',
  });
  return Array.isArray(rows) ? rows : [];
}
