import type { UserAccount } from '@/types/animora.type';

/** Maps a Backend user object (including `{ user, tokens }` envelopes & 7 DB role codes) into the Animora UI UserAccount shape. */
export function mapBackendUserToAccount(
  rawUser: unknown,
  passwordFallback = ''
): UserAccount {
  const container = (rawUser ?? {}) as Record<string, unknown>;
  const raw =
    container.user && typeof container.user === 'object'
      ? (container.user as Record<string, unknown>)
      : container;

  const rawRoleSource =
    typeof raw.role_code === 'string' && raw.role_code.trim()
      ? raw.role_code
      : typeof raw.role === 'string'
        ? raw.role
        : 'customer';
  const rawRole = rawRoleSource.trim().toLowerCase();

  const roleMap: Record<string, UserAccount['role']> = {
    kh: 'owner',
    customer: 'owner',
    owner: 'owner',
    bs: 'vet',
    doctor: 'vet',
    expert: 'vet',
    vet: 'vet',
    ad: 'admin',
    admin: 'admin',
    ql: 'manager',
    manager: 'manager',
    nvcs: 'care_staff',
    carestaff: 'care_staff',
    care_staff: 'care_staff',
    staff: 'care_staff',
    warehouse: 'care_staff',
    support: 'care_staff',
    sup: 'supplier',
    supplier: 'supplier',
    lt: 'receptionist',
    receptionist: 'receptionist',
  };

  const idValue = raw.id ?? raw.user_id ?? raw._id;
  const fullNameRaw = raw.fullName ?? raw.full_name;
  const phoneRaw = raw.phone ?? raw.phone_number;
  const createdAtRaw = raw.createdAt ?? raw.created_at;
  const isOAuth =
    typeof raw.is_oauth === 'boolean'
      ? raw.is_oauth
      : typeof raw.isOAuth === 'boolean'
        ? raw.isOAuth
        : undefined;
  const hasPassword =
    typeof raw.has_password === 'boolean'
      ? raw.has_password
      : typeof raw.hasPassword === 'boolean'
        ? raw.hasPassword
        : undefined;
  const avatarRaw = raw.avatar ?? raw.avatar_url;
  const userCodeRaw = raw.user_code ?? raw.userCode;

  return {
    id:
      idValue !== undefined && idValue !== null && String(idValue).trim() !== ''
        ? String(idValue)
        : `user-${Date.now()}`,
    ...(typeof userCodeRaw === 'string' && userCodeRaw.trim()
      ? { userCode: userCodeRaw.trim() }
      : {}),
    fullName:
      typeof fullNameRaw === 'string' && fullNameRaw.trim()
        ? fullNameRaw.trim()
        : 'Animora User',
    email: typeof raw.email === 'string' ? raw.email : '',
    phone: typeof phoneRaw === 'string' ? phoneRaw : '',
    passwordHash: passwordFallback,
    role: roleMap[rawRole] ?? 'owner',
    ...(typeof isOAuth === 'boolean' ? { isOAuth } : {}),
    ...(typeof hasPassword === 'boolean' ? { hasPassword } : {}),
    ...(typeof avatarRaw === 'string' && avatarRaw.trim()
      ? { avatar: avatarRaw.trim() }
      : {}),
    createdAt: createdAtRaw
      ? String(createdAtRaw).split('T')[0]
      : new Date().toISOString().split('T')[0],
    addresses: Array.isArray(raw.addresses) ? raw.addresses : [],
  };
}
