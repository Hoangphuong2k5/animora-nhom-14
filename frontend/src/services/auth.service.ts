import "server-only";
import { cookies } from "next/headers";
import { CONFIG, COOKIE_KEYS } from "@/constants/config.constant";
import type { AuthTokens, LoginPayload, User } from "@/types/auth.type";
import { fetchWrapper } from "@/utils/fetch";
import { resolveExpertType, resolveUserRole } from "@/utils/rbac";

function extractAuthCookies(response: Response): Partial<AuthTokens> {
  const tokens: Partial<AuthTokens> = {};
  const headersWithGetSetCookie = response.headers as Headers & {
    getSetCookie?: () => string[];
  };

  let setCookieList: string[] = [];
  if (typeof headersWithGetSetCookie.getSetCookie === "function") {
    setCookieList = headersWithGetSetCookie.getSetCookie();
  } else {
    const rawHeader = response.headers.get("set-cookie");
    if (rawHeader) {
      setCookieList = rawHeader.split(/,\s*(?=[^;,]+=)/);
    }
  }

  for (const entry of setCookieList) {
    const firstPart = entry.split(";")[0]?.trim() || "";
    const eqIndex = firstPart.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = firstPart.slice(0, eqIndex).trim();
    const value = decodeURIComponent(firstPart.slice(eqIndex + 1).trim());
    if (name === COOKIE_KEYS.ACCESS_TOKEN || name === "accessToken") {
      tokens.accessToken = value;
    } else if (name === COOKIE_KEYS.REFRESH_TOKEN || name === "refreshToken") {
      tokens.refreshToken = value;
    }
  }
  return tokens;
}

function normalizeServerUser(rawUser: User): User {
  const role = resolveUserRole(rawUser);
  const expertType = resolveExpertType(rawUser);
  return {
    ...rawUser,
    id: rawUser.id ?? rawUser.user_id ?? "",
    fullName: rawUser.fullName ?? rawUser.full_name ?? "",
    role,
    ...(expertType ? { expertType } : {}),
  };
}

export async function loginService(
  payload: LoginPayload
): Promise<(AuthTokens & { user?: User }) | null> {
  try {
    const rawIdentifier = (
      payload.identifier ||
      payload.email ||
      payload.phone ||
      ""
    ).trim();
    const isEmail = rawIdentifier.includes("@");
    const requestBody = {
      identifier: rawIdentifier,
      ...(isEmail ? { email: payload.email || rawIdentifier } : {}),
      ...(!isEmail && rawIdentifier
        ? { phone: payload.phone || rawIdentifier }
        : {}),
      password: payload.password,
    };

    const response = await fetch(`${CONFIG.API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
      cache: "no-store",
    });

    if (!response.ok) return null;
    const cookieTokens = extractAuthCookies(response);
    const json = await response.json().catch(() => null);
    const rawUser: User | undefined =
      json?.data?.user ?? json?.data ?? json?.user ?? undefined;
    const accessToken =
      cookieTokens.accessToken ?? json?.data?.accessToken ?? json?.accessToken;
    const refreshToken =
      cookieTokens.refreshToken ??
      json?.data?.refreshToken ??
      json?.refreshToken ??
      "";

    if (!accessToken) return null;
    return {
      accessToken,
      refreshToken,
      user: rawUser ? normalizeServerUser(rawUser) : undefined,
    };
  } catch {
    return null;
  }
}

export interface AuthSessionLookupResult {
  user: User | null;
  status: number;
  isNetworkError: boolean;
}

export interface RefreshTokenLookupResult {
  tokens: AuthTokens | null;
  status: number;
  isNetworkError: boolean;
}

export async function requestRefreshTokenWithStatus(
  refreshToken?: string
): Promise<RefreshTokenLookupResult> {
  if (!refreshToken) {
    return { tokens: null, status: 401, isNetworkError: false };
  }

  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}/auth/refresh-token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Cookie: `${COOKIE_KEYS.REFRESH_TOKEN}=${refreshToken}`,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return { tokens: null, status: response.status, isNetworkError: false };
    }

    const cookieTokens = extractAuthCookies(response);
    const json = await response.json().catch(() => null);
    const accessToken =
      cookieTokens.accessToken ?? json?.data?.accessToken ?? json?.accessToken;
    if (!accessToken) {
      return { tokens: null, status: 500, isNetworkError: false };
    }

    return {
      tokens: {
        accessToken,
        refreshToken:
          cookieTokens.refreshToken ??
          json?.data?.refreshToken ??
          json?.refreshToken ??
          refreshToken,
      },
      status: response.status,
      isNetworkError: false,
    };
  } catch {
    return { tokens: null, status: 0, isNetworkError: true };
  }
}

export async function requestRefreshToken(
  refreshToken?: string
): Promise<AuthTokens | null> {
  const result = await requestRefreshTokenWithStatus(refreshToken);
  return result.tokens;
}

export async function getCurrentUserWithStatus(
  overrideToken?: string
): Promise<AuthSessionLookupResult> {
  let token = overrideToken;
  if (!token) {
    try {
      const cookieStore = await cookies();
      token = cookieStore.get(COOKIE_KEYS.ACCESS_TOKEN)?.value;
    } catch {
      // In middleware or proxy context if cookies() is unavailable
    }
  }

  if (!token) {
    return { user: null, status: 401, isNetworkError: false };
  }

  try {
    const response = overrideToken
      ? await fetch(`${CONFIG.API_BASE_URL}/auth/me`, {
          cache: "no-store",
          headers: {
            Accept: "application/json",
            Cookie: `${COOKIE_KEYS.ACCESS_TOKEN}=${overrideToken}`,
            Authorization: `Bearer ${overrideToken}`,
          },
        })
      : await fetchWrapper("/auth/me", {
          cache: "no-store",
        });

    if (!response.ok) {
      return { user: null, status: response.status, isNetworkError: false };
    }
    const json = await response.json();
    const rawUser: User | null =
      json?.data?.user ??
      json?.data ??
      json?.user ??
      (json?.id || json?.user_id || json?.email ? json : null);
    if (!rawUser) {
      return { user: null, status: response.status, isNetworkError: false };
    }

    return {
      user: normalizeServerUser(rawUser),
      status: response.status,
      isNetworkError: false,
    };
  } catch {
    return { user: null, status: 0, isNetworkError: true };
  }
}

export async function getCurrentUser(
  overrideToken?: string
): Promise<User | null> {
  const result = await getCurrentUserWithStatus(overrideToken);
  return result.user;
}
