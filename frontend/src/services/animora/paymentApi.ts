import { api } from './apiClient';

export interface BackendPaymentDTO {
  id: number;
  PaymentID: number;
  payment_code: string;
  customer_id: number;
  appointment_id: number | null;
  order_id: number | null;
  payment_method_id: number;
  method_code: string | null;
  method_name: string | null;
  amount: number;
  status: string;
  paid_at: string | null;
  confirmed_by: number | null;
  confirmed_at: string | null;
  created_at: string | null;
}

export interface CreatePayosLinkPayload {
  appointment_id?: number;
  shop_order_id?: number;
  return_url?: string;
  cancel_url?: string;
}

export interface CreatePayosLinkResponse {
  appointment_id?: number;
  appointment_code?: string;
  shop_order_id?: number;
  shop_order_code?: string;
  order_code: number;
  orderCode: number;
  amount: number;
  checkout_url: string;
  checkoutUrl: string;
  qr_code?: string;
  qrCode?: string;
  account_number?: string;
  accountNumber?: string;
  account_name?: string;
  accountName?: string;
  payment_link_id?: string;
  status?: string;
}

export interface PayosPaymentStatusResponse {
  id?: string;
  orderCode: number;
  amount: number;
  amountPaid?: number;
  amountRemaining?: number;
  status: 'PAID' | 'PENDING' | 'PROCESSING' | 'CANCELLED' | 'EXPIRED' | string;
  createdAt?: string;
  transactions?: Array<{
    reference?: string;
    amount?: number;
    accountNumber?: string;
    description?: string;
    transactionDateTime?: string;
  }>;
}

/**
 * Tạo link thanh toán VietQR động qua PayOS (Backend: POST /api/v1/payments/payos/create-payment-link).
 */
export async function createPayosPaymentLinkApi(
  payload: CreatePayosLinkPayload
): Promise<CreatePayosLinkResponse> {
  return await api<CreatePayosLinkResponse>('/payments/payos/create-payment-link', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Tra cứu trạng thái giao dịch PayOS trực tiếp từ Backend/PayOS (GET /api/v1/payments/payos/:orderCode).
 */
export async function getPayosPaymentStatusApi(
  orderCode: string | number
): Promise<PayosPaymentStatusResponse> {
  return await api<PayosPaymentStatusResponse>(
    `/payments/payos/${encodeURIComponent(String(orderCode))}`,
    { method: 'GET' }
  );
}

export async function fetchMyPaymentsApi(
  page = 1,
  limit = 20
): Promise<BackendPaymentDTO[]> {
  return await api<BackendPaymentDTO[]>(
    `/payments/my?page=${page}&limit=${limit}`
  );
}

export async function confirmCashPaymentApi(
  paymentId: number,
  note?: string
): Promise<BackendPaymentDTO> {
  return await api<BackendPaymentDTO>(`/payments/${paymentId}/confirm-cash`, {
    method: 'PATCH',
    body: JSON.stringify({ note: note || '' }),
  });
}
