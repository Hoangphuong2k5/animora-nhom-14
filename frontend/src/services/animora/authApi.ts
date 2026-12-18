import { api } from './apiClient';
import { ShippingAddress, UserAccount } from '@/types';

export interface RegisterPayload {
  email: string;
  password: string;
  confirmPassword?: string;
  fullName: string;
  phone: string;
}

export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string;
  avatar?: string;
  dateOfBirth?: string;
  gender?: string;
  defaultAddress?: string;
  biography?: string;
  specialization?: string;
}

export interface CreateAddressPayload {
  addressLabel?: string;
  receiverName: string;
  phone: string;
  streetAddress: string;
  ward?: string;
  district?: string;
  city: string;
  isDefault?: boolean;
}

export type UpdateAddressPayload = Partial<CreateAddressPayload>;

type BackendUserRecord = Record<string, unknown>;

type BackendAuthResponse =
  | UserAccount
  | BackendUserRecord
  | {
      user?: UserAccount | BackendUserRecord;
      accessToken?: string;
      refreshToken?: string;
    };

function unwrapAuthUser(payload: BackendAuthResponse): BackendUserRecord {
  if (payload && typeof payload === 'object' && 'user' in payload && payload.user) {
    return payload.user as BackendUserRecord;
  }
  return (payload ?? {}) as BackendUserRecord;
}

export function mapBackendAddressToShipping(raw: Record<string, unknown>): ShippingAddress {
  const idVal = raw.id ?? raw.address_id ?? '';
  const street = String(
    raw.streetAddress ?? raw.street_address ?? raw.address_line ?? ''
  ).trim();
  const ward = raw.ward ? String(raw.ward).trim() : '';
  const district = raw.district ? String(raw.district).trim() : '';
  const city = String(raw.city ?? raw.province ?? '').trim();

  const composedParts = [street, ward, district, city].filter(Boolean);
  const fullLine =
    composedParts.length > 0 && !street.includes(city) && city
      ? composedParts.join(', ')
      : street || composedParts.join(', ');

  return {
    id: String(idVal),
    label: String(
      raw.addressLabel ?? raw.address_label ?? raw.label ?? 'Nhà riêng'
    ),
    recipientName: String(
      raw.receiverName ?? raw.receiver_name ?? raw.recipient_name ?? ''
    ),
    phone: String(raw.phone ?? raw.recipient_phone ?? ''),
    addressLine: fullLine,
    ...(ward ? { ward } : {}),
    ...(district ? { district } : {}),
    ...(city ? { city } : {}),
    isDefault: Boolean(raw.isDefault ?? raw.is_default),
  };
}

export async function loginUser(identifier: string, password: string): Promise<BackendUserRecord> {
  const clean = identifier.trim();
  const isEmail = clean.includes('@');
  const data = await api<BackendAuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: clean,
      ...(isEmail ? { email: clean } : { phone: clean.replace(/\s+/g, '') }),
      password,
    }),
  });
  return unwrapAuthUser(data);
}

export async function registerUser(payload: RegisterPayload): Promise<BackendUserRecord> {
  const data = await api<BackendAuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      confirmPassword: payload.confirmPassword || payload.password,
    }),
  });
  return unwrapAuthUser(data);
}

export async function googleLoginUser(credential: string): Promise<BackendUserRecord> {
  const data = await api<BackendAuthResponse>('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken: credential }),
  });
  return unwrapAuthUser(data);
}

export async function getMeUser(): Promise<BackendUserRecord> {
  const data = await api<BackendAuthResponse>('/auth/me', {
    method: 'GET',
  });
  return unwrapAuthUser(data);
}

export async function forgotPasswordUser(email: string): Promise<void> {
  await api<unknown>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordUser(
  token: string,
  newPassword: string,
  confirmPassword: string
): Promise<void> {
  await api<unknown>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword, confirmPassword }),
  });
}

export async function changePasswordUser(
  oldPassword: string,
  newPassword: string,
  confirmPassword: string
): Promise<void> {
  await api<unknown>('/auth/change-password', {
    method: 'PUT',
    body: JSON.stringify({ oldPassword, newPassword, confirmPassword }),
  });
}

export async function logoutUser(): Promise<void> {
  await api<unknown>('/auth/logout', {
    method: 'POST',
  });
}

export async function getProfileUser(): Promise<BackendUserRecord> {
  const data = await api<BackendAuthResponse>('/users/profile', {
    method: 'GET',
  });
  return unwrapAuthUser(data);
}

export async function updateProfileUser(
  payload: UpdateProfilePayload
): Promise<BackendUserRecord> {
  const data = await api<BackendAuthResponse>('/users/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return unwrapAuthUser(data);
}

export async function getAddressesUser(): Promise<ShippingAddress[]> {
  const rows = await api<Array<Record<string, unknown>>>('/users/addresses', {
    method: 'GET',
  });
  return Array.isArray(rows) ? rows.map(mapBackendAddressToShipping) : [];
}

export async function createAddressUser(
  payload: CreateAddressPayload
): Promise<ShippingAddress> {
  const row = await api<Record<string, unknown>>('/users/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return mapBackendAddressToShipping(row ?? {});
}

export async function updateAddressUser(
  addressId: string | number,
  payload: UpdateAddressPayload
): Promise<ShippingAddress> {
  const row = await api<Record<string, unknown>>(
    `/users/addresses/${encodeURIComponent(String(addressId))}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return mapBackendAddressToShipping(row ?? {});
}

export async function deleteAddressUser(addressId: string | number): Promise<void> {
  await api<unknown>(`/users/addresses/${encodeURIComponent(String(addressId))}`, {
    method: 'DELETE',
  });
}
