export type ShopOrderStatus =
  | 'pending'
  | 'packing'
  | 'shipping'
  | 'delivered'
  | 'received'
  | 'returned'
  | 'cancelled';

export interface ShopOrderItemReviewSummary {
  reviewId: number;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  reviewStatus?: string;
  createdAt?: string;
}

export interface ShopOrderItemSummary {
  shopOrderItemId?: number;
  productId?: string;
  productName: string;
  selectedSpec?: string;
  quantity: number;
  price: number;
  image?: string;
  prescriptionCode?: string;
  review?: ShopOrderItemReviewSummary | null;
}

export interface CustomerOrder {
  id: string;
  orderCode: string;
  userId?: string | null;
  customerName: string;
  phone: string;
  email?: string;
  shippingAddress: string;
  items: ShopOrderItemSummary[];
  subtotal?: number;
  shippingFee?: number;
  discountAmount?: number;
  couponCode?: string;
  totalAmount: number;
  paymentMethod: 'COD' | 'Banking';
  paymentStatus?: string;
  fulfillmentMethod?: 'delivery' | 'pickup';
  /** Cờ chống trừ đúp / cộng giả tồn kho (v1.5: chỉ trừ kho khi chuyển sang 'packing') */
  stockDeducted?: boolean;
  note?: string;
  status: ShopOrderStatus;
  createdAt: string;
  packingAt?: string;
  shippingAt?: string;
  deliveredAt?: string;
  receivedAt?: string;
  returnedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
}

export type ReturnRefundStatus = 'pending' | 'approved' | 'rejected';

export type ReturnRequestType = 'return_refund' | 'exchange' | 'cancel';

/** Phân loại xử lý tồn kho khi duyệt trả hàng (ver1.4.1 - 🔴6): hàng lỗi tuyệt đối không cộng lại tồn bán */
export type ReturnStockDisposition = 'restock_sellable' | 'defective_writeoff';

export interface ReturnRefundRequest {
  id: string;
  requestCode: string;
  orderCode: string;
  userId?: string | null;
  customerName: string;
  phone: string;
  productName: string;
  requestType?: ReturnRequestType;
  /** Mặc định 'defective_writeoff' với hàng lỗi; chỉ 'restock_sellable' với đơn hủy hoặc hàng nguyên seal */
  stockDisposition?: ReturnStockDisposition;
  reason: string;
  refundAmount: number;
  status: ReturnRefundStatus;
  adminNote?: string;
  /** Lý do ngoại lệ bắt buộc nếu QL duyệt đổi trả đã quá hạn 7 ngày (EC-SHP-04) */
  exceptionReason?: string;
  createdAt: string;
  updatedAt?: string;
}
