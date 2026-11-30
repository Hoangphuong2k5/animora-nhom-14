import type { Product, ProductReview } from '@/types/animora.type';
import type { CustomerOrder, ShopOrderItemSummary } from '@/types/order.type';
import { PRODUCT_REVIEWS } from '@/data/shopData';
import { safeGetStorage, safeSetStorage } from './cartLogic';

export const PRODUCT_REVIEWS_STORAGE_KEY = 'animora_product_reviews_v1';
export const PRODUCT_REVIEWS_SYNC_EVENT = 'animora_product_reviews_sync';

export interface CustomerProductReview extends ProductReview {
  reviewKey: string;
  orderCode: string;
  userId?: string | null;
  productName: string;
  selectedSpec?: string;
  productImage?: string;
  tags?: string[];
}

export interface OrderReviewableItemTarget {
  reviewKey: string;
  order: CustomerOrder;
  item: ShopOrderItemSummary;
  resolvedProduct: Product | null;
  productId: string;
  productSlug?: string;
  productImage?: string;
}

function normalizeKeyPart(value?: string): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getOrderItemReviewKey(
  orderCode: string,
  productId?: string,
  productName?: string,
  selectedSpec?: string
): string {
  const prodPart = normalizeKeyPart(productId) || normalizeKeyPart(productName);
  const specPart = normalizeKeyPart(selectedSpec);
  return `${normalizeKeyPart(orderCode)}::${prodPart}::${specPart}`;
}

export function isOrderEligibleForReview(order: CustomerOrder): boolean {
  return order.status === 'delivered' || order.status === 'received';
}

export function resolveOrderItemProduct(
  item: ShopOrderItemSummary,
  products: Product[]
): Product | null {
  if (item.productId) {
    const byId = products.find((p) => p.id === item.productId);
    if (byId) return byId;
  }
  const cleanName = normalizeKeyPart(item.productName);
  if (!cleanName) return null;
  const exact = products.find(
    (p) =>
      normalizeKeyPart(p.name) === cleanName ||
      normalizeKeyPart(p.nameEn) === cleanName
  );
  if (exact) return exact;
  return (
    products.find(
      (p) =>
        cleanName.includes(normalizeKeyPart(p.name)) ||
        normalizeKeyPart(p.name).includes(cleanName)
    ) ?? null
  );
}

function dispatchProductReviewsSync(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PRODUCT_REVIEWS_SYNC_EVENT));
  }
}

export function readCustomerProductReviewsFromStorage(): CustomerProductReview[] {
  const saved = safeGetStorage<CustomerProductReview[]>(
    PRODUCT_REVIEWS_STORAGE_KEY,
    []
  );
  return Array.isArray(saved) ? saved : [];
}

/**
 * Lưu đánh giá sản phẩm 1 lần duy nhất cho mỗi sản phẩm trong đơn hàng.
 * Không cho phép ghi đè / chỉnh sửa đánh giá đã gửi.
 */
export function createCustomerProductReviewInStorage(
  review: Omit<CustomerProductReview, 'id' | 'date'>
): { ok: boolean; reviews: CustomerProductReview[]; reason?: string } {
  const existing = readCustomerProductReviewsFromStorage();
  const alreadyExists = existing.some((r) => r.reviewKey === review.reviewKey);
  if (alreadyExists) {
    return {
      ok: false,
      reviews: existing,
      reason: 'Sản phẩm này trong đơn hàng đã được đánh giá trước đó.',
    };
  }

  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();

  const nextReview: CustomerProductReview = {
    ...review,
    id: `cust-rev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    date: `${dd}/${mm}/${yyyy}`,
  };

  const next = [nextReview, ...existing];
  safeSetStorage(PRODUCT_REVIEWS_STORAGE_KEY, next);
  dispatchProductReviewsSync();
  return { ok: true, reviews: next };
}

export function getMergedProductReviews(productId: string): ProductReview[] {
  const customerReviews = readCustomerProductReviewsFromStorage().filter(
    (r) => r.productId === productId
  );
  const seedReviews = PRODUCT_REVIEWS.filter((r) => r.productId === productId);
  const merged = [...customerReviews, ...seedReviews];
  return merged.length > 0 ? merged : PRODUCT_REVIEWS.slice(0, 3);
}

