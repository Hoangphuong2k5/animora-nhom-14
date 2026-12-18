import { api } from './apiClient';

export interface SupplierProfileRow {
  supplier_id: number;
  user_id: number;
  supplier_code: string;
  supplier_name: string;
  contact_person?: string | null;
  phone_number?: string | null;
  email?: string | null;
  address?: string | null;
  tax_code?: string | null;
  is_default_pharma?: boolean | number;
  is_active?: boolean | number;
  account_owner_name?: string;
  account_status?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SupplierPoItemRow {
  po_item_id: number;
  po_id: number;
  product_id: number;
  product_code?: string;
  sku?: string;
  product_name: string;
  unit_name?: string;
  ordered_quantity: number;
  supplier_confirmed_quantity?: number | null;
  received_good_quantity: number;
  received_defective_quantity: number;
  unit_cost: number;
  line_total: number;
  item_note?: string | null;
}

export interface SupplierPoHistoryRow {
  po_history_id: number;
  po_id: number;
  old_status?: string | null;
  new_status: string;
  changed_by_user_id: number;
  changed_by_name?: string;
  changed_by_role?: string | null;
  change_note?: string | null;
  changed_at: string;
}

export interface SupplierPoRow {
  po_id: number;
  po_code: string;
  supplier_id: number;
  supplier_name?: string;
  supplier_code?: string;
  created_by_ql_id?: number;
  created_by_ql_name?: string;
  po_status: string;
  expected_delivery_date?: string | null;
  total_amount: number;
  supplier_has_adjustment?: boolean | number;
  supplier_note?: string | null;
  ql_accepted_adjustment_at?: string | null;
  sent_at?: string | null;
  supplier_responded_at?: string | null;
  shipped_at?: string | null;
  received_at?: string | null;
  stocked_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at?: string;
  total_items?: number;
  items?: SupplierPoItemRow[];
  history?: SupplierPoHistoryRow[];
}

export type SupplierSupplyStatus = 'AVAILABLE' | 'LOW_STOCK' | 'DISCONTINUED';

export interface SupplierProductRow {
  product_id: number;
  product_code: string;
  sku?: string;
  product_name: string;
  product_category_id?: number;
  category_name?: string;
  brand?: string | null;
  unit_name?: string;
  product_type?: string;
  description?: string | null;
  thumbnail_url?: string | null;
  unit_price: number;
  cost_price?: number | null;
  stock_quantity: number;
  min_stock_threshold?: number;
  default_supplier_id?: number | null;
  is_hidden?: boolean | number;
  in_clinic_catalog?: boolean | number;
  requires_prescription?: boolean | number;
  target_species_codes?: string | null;
  available_stock: number;
  supplier_unit_cost: number;
  lead_time_days: number;
  supply_status: SupplierSupplyStatus;
  supplier_note?: string | null;
  catalog_updated_at?: string | null;
}

export interface SupplierStatsRow {
  total_pos: number;
  pending_response_count: number;
  responded_count: number;
  shipping_count: number;
  received_count?: number;
  partially_stocked_count?: number;
  completed_count: number;
  closed_short_count?: number;
  rejected_count?: number;
  cancelled_count: number;
  total_revenue: number;
}

export async function fetchSupplierProfileApi(): Promise<SupplierProfileRow> {
  return api<SupplierProfileRow>('/supplier/profile', { method: 'GET' });
}

export async function updateSupplierProfileApi(payload: {
  contactPerson?: string;
  phoneNumber?: string;
  address?: string;
  taxCode?: string;
}): Promise<SupplierProfileRow> {
  return api<SupplierProfileRow>('/supplier/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchSupplierPurchaseOrdersApi(params?: {
  status?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
  offset?: number;
}): Promise<SupplierPoRow[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.fromDate) qs.set('fromDate', params.fromDate);
  if (params?.toDate) qs.set('toDate', params.toDate);
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.offset) qs.set('offset', String(params.offset));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<SupplierPoRow[]>(`/supplier/purchase-orders${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export async function fetchSupplierPurchaseOrderDetailApi(poId: number | string): Promise<SupplierPoRow> {
  return api<SupplierPoRow>(`/supplier/purchase-orders/${poId}`, { method: 'GET' });
}

export async function respondSupplierPurchaseOrderApi(
  poId: number | string,
  payload: {
    items: Array<{ productId: number; confirmedQuantity: number }>;
    expectedDeliveryDate?: string | null;
    supplierNote?: string | null;
  }
) {
  return api(`/supplier/purchase-orders/${poId}/respond`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function shipSupplierPurchaseOrderApi(
  poId: number | string,
  payload: {
    trackingNumber?: string;
    shippingNote?: string;
  }
) {
  return api(`/supplier/purchase-orders/${poId}/ship`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchSupplierProductsApi(params?: {
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<SupplierProductRow[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.offset) qs.set('offset', String(params.offset));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const data = await api<SupplierProductRow[]>(`/supplier/products${suffix}`, { method: 'GET' });
  return Array.isArray(data) ? data : [];
}

export interface CreateSupplierCatalogProductPayload {
  productName: string;
  categoryKey: 'food' | 'accessories' | 'toys' | 'care' | 'hygiene' | 'medicine';
  unitName?: string;
  brand?: string | null;
  description?: string | null;
  targetSpeciesCodes?: string;
  availableStock: number;
  supplierUnitCost: number;
  leadTimeDays: number;
  supplyStatus?: 'AVAILABLE' | 'LOW_STOCK';
  supplierNote?: string | null;
}

export async function createSupplierCatalogProductApi(
  payload: CreateSupplierCatalogProductPayload
): Promise<SupplierProductRow> {
  return api<SupplierProductRow>('/supplier/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateSupplierCatalogItemApi(
  productId: number | string,
  payload: {
    availableStock: number;
    supplierUnitCost: number;
    leadTimeDays: number;
    supplyStatus: SupplierSupplyStatus;
    supplierNote?: string | null;
  }
): Promise<SupplierProductRow> {
  return api<SupplierProductRow>(`/supplier/products/${productId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchSupplierStatisticsApi(): Promise<SupplierStatsRow> {
  return api<SupplierStatsRow>('/supplier/statistics', { method: 'GET' });
}
