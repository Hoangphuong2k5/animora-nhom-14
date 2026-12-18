import { api } from './apiClient';
import type {
  CustomerOrder,
  ReturnRefundRequest,
  ShopOrderStatus,
} from '@/types/order.type';

export interface OrderPayload {
  items?: Array<{
    productId: string | number;
    quantity: number;
    selectedSpec?: string;
    prescriptionItemId?: number | null;
  }>;
  totalAmount?: number;
  customerName?: string;
  recipientName?: string;
  phone?: string;
  recipientPhone?: string;
  address?: string;
  shippingAddress?: string | null;
  deliveryMethod?: 'EXTERNAL_SHIPPING' | 'COUNTER_PICKUP';
  paymentMethod?: 'COD' | 'BANKING_ONLINE';
  voucherCode?: string | null;
  customerNote?: string | null;
}

export interface BackendShopOrderItemDTO {
  shop_order_item_id: number;
  shopOrderItemId?: number;
  product_id: number;
  prescription_id?: number | null;
  prescription_item_id?: number | null;
  product_name_snapshot: string;
  sku_snapshot?: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  thumbnail_url?: string | null;
  brand?: string | null;
  unit_name?: string | null;
  requires_prescription?: boolean;
  review?: {
    product_review_id: number;
    shop_order_item_id: number;
    product_id: number;
    rating: number;
    comment?: string | null;
    review_status?: string;
    created_at?: string | null;
  } | null;
}

export interface BackendShopOrderDTO {
  shop_order_id: number;
  id?: number;
  order_code: string;
  customer_id: number;
  delivery_method: 'EXTERNAL_SHIPPING' | 'COUNTER_PICKUP' | string;
  recipient_name: string;
  recipient_phone: string;
  shipping_address?: string | null;
  subtotal_amount: number;
  voucher_id?: number | null;
  voucher_code?: string | null;
  discount_amount: number;
  shipping_fee: number;
  total_amount: number;
  payment_method: 'COD' | 'BANKING_ONLINE' | string;
  payment_status: string;
  order_status: string;
  packed_at?: string | null;
  shipped_at?: string | null;
  delivered_at?: string | null;
  received_at?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  customer_note?: string | null;
  created_at?: string;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  items?: BackendShopOrderItemDTO[];
}

export interface BackendReturnRequestDTO {
  return_request_id: number;
  id?: number;
  return_code: string;
  shop_order_id: number;
  order_code?: string;
  customer_id: number;
  customer_name?: string;
  reason_type: 'DEFECTIVE' | 'WRONG_ITEM' | 'CUSTOMER_CHANGE' | string;
  reason_detail: string;
  evidence_urls_json?: string | null;
  refund_amount: number;
  return_status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED' | string;
  review_note?: string | null;
  reviewed_at?: string | null;
  created_at?: string;
  items?: Array<{
    return_request_item_id: number;
    shop_order_item_id: number;
    return_quantity: number;
    item_condition: 'INTACT' | 'DEFECTIVE' | string;
    refund_line_amount: number;
    product_id?: number;
    product_name_snapshot?: string;
  }>;
}

export interface ValidateVoucherResponse {
  valid: boolean;
  discountAmount: number;
  voucher: {
    id: number;
    code: string;
    name: string;
    scope: string;
    discountType: string;
    discountValue: number;
    maxDiscount: number | null;
    minOrderValue: number;
  };
}

export interface AvailableVoucherDTO {
  id: number;
  voucher_id?: number;
  code: string;
  name?: string;
  scope?: string;
  applicableScope?: string;
  discountType?: string;
  discount_type?: string;
  discountValue?: number;
  discount_value?: number;
  maxDiscount?: number | null;
  max_discount_amount?: number | null;
  minOrderValue?: number;
  min_order_amount?: number;
  startAt?: string | null;
  endAt?: string | null;
  usageLimit?: number | null;
  usedCount?: number;
  isActive?: boolean;
  isEmergencyComp?: boolean;
  is_emergency_comp?: boolean;
  targetCustomerPhone?: string | null;
  sourceBookingCode?: string | null;
  effectiveStatus?: string;
}

function mapSqlOrderStatus(status: string): ShopOrderStatus {
  switch (String(status || '').toUpperCase()) {
    case 'PACKING':
      return 'packing';
    case 'SHIPPING':
      return 'shipping';
    case 'DELIVERED':
      return 'delivered';
    case 'RECEIVED':
      return 'received';
    case 'CANCELLED':
      return 'cancelled';
    case 'RETURNED':
      return 'returned';
    default:
      return 'pending';
  }
}

export function mapBackendOrderToCustomerOrder(dto: BackendShopOrderDTO): CustomerOrder {
  const status = mapSqlOrderStatus(dto.order_status);
  const stockDeducted = ['PACKING', 'SHIPPING', 'DELIVERED', 'RECEIVED', 'RETURNED'].includes(
    String(dto.order_status || '').toUpperCase()
  );

  return {
    id: String(dto.shop_order_id ?? dto.id),
    orderCode: dto.order_code,
    userId: String(dto.customer_id),
    customerName: dto.recipient_name || dto.customer_name || 'Khách hàng Animora',
    phone: dto.recipient_phone || dto.customer_phone || '',
    email: dto.customer_email || undefined,
    shippingAddress:
      dto.shipping_address ||
      (dto.delivery_method === 'COUNTER_PICKUP'
        ? 'Nhận trực tiếp tại quầy phòng khám Animora'
        : ''),
    fulfillmentMethod: dto.delivery_method === 'COUNTER_PICKUP' ? 'pickup' : 'delivery',
    stockDeducted,
    items: (dto.items || []).map((it) => ({
      productId: String(it.product_id),
      shopOrderItemId: it.shop_order_item_id,
      productName: it.product_name_snapshot,
      selectedSpec: it.unit_name || undefined,
      quantity: Number(it.quantity),
      price: Number(it.unit_price),
      image: it.thumbnail_url || undefined,
      prescriptionCode: it.prescription_id ? `RX-${it.prescription_id}` : undefined,
      review: it.review
        ? {
            reviewId: Number(it.review.product_review_id),
            rating: Math.min(5, Math.max(1, Math.round(Number(it.review.rating || 5)))) as
              | 1
              | 2
              | 3
              | 4
              | 5,
            comment: it.review.comment || '',
            reviewStatus: it.review.review_status || 'PUBLISHED',
            createdAt: it.review.created_at || undefined,
          }
        : null,
    })),
    subtotal: Number(dto.subtotal_amount || 0),
    shippingFee: Number(dto.shipping_fee ?? 0),
    discountAmount: Number(dto.discount_amount || 0),
    couponCode: dto.voucher_code || undefined,
    totalAmount: Number(dto.total_amount || 0),
    paymentMethod: dto.payment_method === 'BANKING_ONLINE' ? 'Banking' : 'COD',
    paymentStatus: dto.payment_status ? String(dto.payment_status).toUpperCase() : undefined,
    note: dto.customer_note || undefined,
    status,
    createdAt: dto.created_at ? String(dto.created_at).slice(0, 16).replace('T', ' ') : '',
    packingAt: dto.packed_at ? String(dto.packed_at).slice(0, 16).replace('T', ' ') : undefined,
    shippingAt: dto.shipped_at ? String(dto.shipped_at).slice(0, 16).replace('T', ' ') : undefined,
    deliveredAt: dto.delivered_at
      ? String(dto.delivered_at).slice(0, 16).replace('T', ' ')
      : undefined,
    receivedAt: dto.received_at
      ? String(dto.received_at).slice(0, 16).replace('T', ' ')
      : undefined,
    cancelledAt: dto.cancelled_at
      ? String(dto.cancelled_at).slice(0, 16).replace('T', ' ')
      : undefined,
    cancelReason: dto.cancel_reason || undefined,
  };
}

export function mapBackendReturnToReturnRequest(
  dto: BackendReturnRequestDTO
): ReturnRefundRequest {
  const statusMap: Record<string, ReturnRefundRequest['status']> = {
    PENDING: 'pending',
    APPROVED: 'approved',
    REJECTED: 'rejected',
    COMPLETED: 'approved',
  };
  const firstItem = dto.items?.[0];
  return {
    id: String(dto.return_request_id ?? dto.id),
    requestCode: dto.return_code,
    orderCode: dto.order_code || `ORD-${dto.shop_order_id}`,
    customerName: dto.customer_name || 'Khách hàng Animora',
    phone: '',
    productName: firstItem?.product_name_snapshot || 'Sản phẩm trong đơn',
    reason: dto.reason_detail,
    refundAmount: Number(dto.refund_amount || 0),
    status: statusMap[String(dto.return_status || 'PENDING').toUpperCase()] || 'pending',
    createdAt: dto.created_at ? String(dto.created_at).slice(0, 16).replace('T', ' ') : '',
    adminNote: dto.review_note || undefined,
  };
}

export async function createOrderApi(payload: OrderPayload): Promise<BackendShopOrderDTO> {
  return await api<BackendShopOrderDTO>('/orders', {
    method: 'POST',
    body: JSON.stringify({
      deliveryMethod: payload.deliveryMethod || 'EXTERNAL_SHIPPING',
      paymentMethod: payload.paymentMethod || 'COD',
      recipientName: payload.recipientName || payload.customerName,
      recipientPhone: payload.recipientPhone || payload.phone,
      shippingAddress: payload.shippingAddress ?? payload.address ?? null,
      voucherCode: payload.voucherCode || null,
      customerNote: payload.customerNote || null,
      items: payload.items?.map((it) => ({
        productId: Number(it.productId),
        quantity: Number(it.quantity),
        prescriptionItemId: it.prescriptionItemId ?? null,
      })),
    }),
  });
}

export async function createOrder(
  order: OrderPayload
): Promise<{ orderCode: string; status: string; order: BackendShopOrderDTO }> {
  const created = await createOrderApi(order);
  return {
    orderCode: created.order_code,
    status: mapSqlOrderStatus(created.order_status),
    order: created,
  };
}

export async function fetchMyOrdersApi(): Promise<CustomerOrder[]> {
  const rows = await api<BackendShopOrderDTO[]>('/orders?limit=100');
  return Array.isArray(rows) ? rows.map(mapBackendOrderToCustomerOrder) : [];
}

export async function fetchOrderDetailApi(orderId: number | string): Promise<CustomerOrder> {
  const dto = await api<BackendShopOrderDTO>(`/orders/${encodeURIComponent(String(orderId))}`);
  return mapBackendOrderToCustomerOrder(dto);
}

export async function cancelOrderApi(
  orderId: number | string,
  reason?: string
): Promise<CustomerOrder> {
  const dto = await api<BackendShopOrderDTO>(
    `/orders/${encodeURIComponent(String(orderId))}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify({ reason: reason || '' }),
    }
  );
  return mapBackendOrderToCustomerOrder(dto);
}

export async function confirmReceiveOrderApi(orderId: number | string): Promise<CustomerOrder> {
  const dto = await api<BackendShopOrderDTO>(
    `/orders/${encodeURIComponent(String(orderId))}/receive`,
    {
      method: 'POST',
    }
  );
  return mapBackendOrderToCustomerOrder(dto);
}

export async function fetchMyReturnsApi(): Promise<ReturnRefundRequest[]> {
  const rows = await api<BackendReturnRequestDTO[]>('/returns');
  return Array.isArray(rows) ? rows.map(mapBackendReturnToReturnRequest) : [];
}

export async function createReturnRequestApi(payload: {
  shopOrderId: number;
  reasonType: 'DEFECTIVE' | 'WRONG_ITEM' | 'CUSTOMER_CHANGE';
  reasonDetail: string;
  evidenceUrls?: string[];
  items: Array<{
    shopOrderItemId: number;
    returnQuantity: number;
    itemCondition: 'INTACT' | 'DEFECTIVE';
  }>;
}): Promise<ReturnRefundRequest> {
  const dto = await api<BackendReturnRequestDTO>('/returns', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return mapBackendReturnToReturnRequest(dto);
}

export async function createProductReviewApi(payload: {
  shopOrderId: number;
  shopOrderItemId?: number;
  productId: number;
  rating: number;
  comment?: string;
}): Promise<{ review_id: number }> {
  return await api<{ review_id: number }>('/reviews/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createServiceReviewApi(payload: {
  appointmentId: number;
  serviceId?: number;
  rating: number;
  comment?: string;
}): Promise<{ review_id: number }> {
  return await api<{ review_id: number }>('/reviews/services', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAvailableVouchersApi(params?: {
  scope?: 'shop' | 'service' | 'all';
  customerPhone?: string | null;
}): Promise<AvailableVoucherDTO[]> {
  const qs = new URLSearchParams();
  if (params?.scope) qs.set('scope', params.scope);
  if (params?.customerPhone) qs.set('customerPhone', params.customerPhone);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<AvailableVoucherDTO[]>(`/vouchers/available${suffix}`, {
    method: 'GET',
  });
  return Array.isArray(data) ? data : [];
}

export async function validateVoucherApi(payload: {
  code: string;
  subtotal: number;
  scope?: 'shop' | 'service';
  customerPhone?: string | null;
}): Promise<ValidateVoucherResponse> {
  return await api<ValidateVoucherResponse>('/vouchers/validate', {
    method: 'POST',
    body: JSON.stringify({
      code: payload.code,
      subtotal: payload.subtotal,
      scope: payload.scope || 'shop',
      ...(payload.customerPhone ? { customerPhone: payload.customerPhone } : {}),
    }),
  });
}
