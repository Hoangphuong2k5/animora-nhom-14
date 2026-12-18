import { api } from './apiClient';

export interface BackendCartItemDTO {
  cart_item_id: number;
  cartItemId: number;
  id: number;
  customer_id: number;
  product_id: number;
  productId: number;
  prescription_item_id: number | null;
  prescriptionItemId: number | null;
  prescription_id: number | null;
  prescription_code: string | null;
  quantity: number;
  sku: string;
  product_code: string;
  product_name: string;
  brand: string | null;
  unit_name: string | null;
  product_type: string;
  thumbnail_url: string | null;
  unit_price: number;
  line_total: number;
  requires_prescription: boolean;
  stock_quantity: number;
  is_hidden: boolean;
  added_at?: string;
  updated_at?: string;
}

export interface BackendCartResponse {
  customer_id: number;
  items: BackendCartItemDTO[];
  total_items: number;
  subtotal: number;
}

export async function fetchCartApi(): Promise<BackendCartResponse> {
  return await api<BackendCartResponse>('/cart');
}

export async function addCartItemApi(payload: {
  productId: number;
  quantity?: number;
  prescriptionItemId?: number | null;
}): Promise<{ cart_item_id: number; product_id: number; quantity: number }> {
  return await api<{ cart_item_id: number; product_id: number; quantity: number }>('/cart/items', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCartItemApi(
  cartItemId: number,
  quantity: number
): Promise<{ cart_item_id: number; quantity?: number; deleted?: boolean }> {
  return await api<{ cart_item_id: number; quantity?: number; deleted?: boolean }>(
    `/cart/items/${cartItemId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }
  );
}

export async function removeCartItemApi(cartItemId: number): Promise<{ deleted: boolean }> {
  return await api<{ deleted: boolean }>(`/cart/items/${cartItemId}`, {
    method: 'DELETE',
  });
}

export async function clearCartApi(): Promise<{ cleared: boolean }> {
  return await api<{ cleared: boolean }>('/cart', {
    method: 'DELETE',
  });
}
