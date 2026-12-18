import type { Product, ProductReview } from '@/types/animora.type';
import type { CustomerOrder, ShopOrderItemSummary } from '@/types/order.type';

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
