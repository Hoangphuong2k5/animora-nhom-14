import { api } from './apiClient';

export interface BackendNotificationDTO {
  id: number;
  notification_id: number;
  recipient_user_id: number;
  severity: 'INFO' | 'WARNING' | 'URGENT' | string;
  notification_type: string;
  title: string;
  content: string;
  reference_type?: string | null;
  reference_id?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export async function fetchNotificationsApi(params?: {
  page?: number;
  limit?: number;
  is_read?: boolean;
}): Promise<BackendNotificationDTO[]> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  qs.set('limit', String(params?.limit ?? 30));
  if (params?.is_read !== undefined) qs.set('is_read', String(params.is_read));

  const res = await api<BackendNotificationDTO[] | { items?: BackendNotificationDTO[] }>(
    `/notifications?${qs.toString()}`
  );
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res.items)) return res.items;
  return [];
}

export async function fetchUnreadNotificationCountApi(): Promise<number> {
  const res = await api<{ unread_count?: number; count?: number }>('/notifications/unread-count');
  return Number(res?.unread_count ?? res?.count ?? 0);
}

export async function markNotificationReadApi(notificationId: number): Promise<void> {
  await api(`/notifications/${notificationId}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsReadApi(): Promise<void> {
  await api('/notifications/read-all', { method: 'PATCH' });
}
