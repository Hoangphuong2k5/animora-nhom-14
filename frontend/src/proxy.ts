import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_KEYS, ROUTES } from "@/constants/config.constant";
import { DEFAULT_REDIRECT_BY_ROLE, ROLES } from "@/constants/roles.constant";
import {
  getCurrentUserWithStatus,
  requestRefreshTokenWithStatus,
} from "@/services/auth.service";
import {
  findExpertTypeRouteRule,
  findMatchedRouteRule,
  hasRole,
  resolveUserRole,
} from "@/utils/rbac";
import type { AuthTokens, User } from "@/types/auth.type";

// Lớp 3 (Expert Type): route chỉ dành cho một số loại chuyên viên (vd: /expert/prescriptions chỉ cho bác sĩ thú y)
function isExpertTypeDenied(pathname: string, user: User | null): boolean {
  const typeRule = findExpertTypeRouteRule(pathname);
  if (!typeRule) return false;
  return !user?.expertType || !typeRule.allowedTypes.includes(user.expertType);
}

function expertTypeDeniedUrl(request: NextRequest): URL {
  const url = new URL("/expert", request.nextUrl.origin);
  const deniedKey = request.nextUrl.pathname.startsWith("/expert/medicine-box")
    ? "medicine-box"
    : request.nextUrl.pathname.startsWith("/expert/health-records")
    ? "health-records"
    : "rx";
  url.searchParams.set("denied", deniedKey);
  return url;
}

const ACCESS_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24, // 1 ngày (khớp JWT_ACCESS_EXPIRES_IN=1d)
};

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 14, // 14 ngày (khớp auth.controller.js)
};

function attachAuthCookies(response: NextResponse, tokens: AuthTokens): void {
  response.cookies.set(
    COOKIE_KEYS.ACCESS_TOKEN,
    tokens.accessToken,
    ACCESS_COOKIE_OPTIONS
  );
  if (tokens.refreshToken) {
    response.cookies.set(
      COOKIE_KEYS.REFRESH_TOKEN,
      tokens.refreshToken,
      REFRESH_COOKIE_OPTIONS
    );
  }
}

function clearAuthCookies(response: NextResponse): void {
  response.cookies.set(COOKIE_KEYS.ACCESS_TOKEN, "", { path: "/", maxAge: 0 });
  response.cookies.set(COOKIE_KEYS.REFRESH_TOKEN, "", { path: "/", maxAge: 0 });
}

function isNextPrefetchRequest(request: NextRequest): boolean {
  const purpose = (request.headers.get("purpose") || "").toLowerCase();
  const secPurpose = (request.headers.get("sec-purpose") || "").toLowerCase();
  return (
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.has("x-middleware-prefetch") ||
    purpose === "prefetch" ||
    secPurpose.includes("prefetch")
  );
}

// Danh sách URL chỉ dành cho khách chưa đăng nhập
const GUEST_ROUTES = ["/dang-nhap", "/dang-ky", "/login", "/register"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const matchedRule = findMatchedRouteRule(pathname);
  const isProtected = Boolean(matchedRule);
  const isGuestOnly = GUEST_ROUTES.includes(pathname);
  const isPrefetch = isNextPrefetchRequest(request);

  const accessToken = request.cookies.get(COOKIE_KEYS.ACCESS_TOKEN)?.value;

  // Các trang Public / giao diện khách hàng:
  // - Guest (không có accessToken) -> đi tiếp ngay, không gọi API
  // - Đã đăng nhập với role nội bộ (admin, manager, expert) -> chuyển hướng về portal riêng của role đó
  if (!isProtected && !isGuestOnly) {
    if (
      pathname === ROUTES.FORBIDDEN ||
      pathname.startsWith(`${ROUTES.FORBIDDEN}/`) ||
      !accessToken
    ) {
      return NextResponse.next();
    }

    const { user: publicUser } = await getCurrentUserWithStatus(accessToken);
    if (publicUser) {
      const role = resolveUserRole(publicUser);
      const isReceptionistBookingOnCustomerUi =
        role === ROLES.RECEPTIONIST &&
        (pathname === "/dat-lich" || pathname.startsWith("/dat-lich/"));
      if (role !== ROLES.USER && !isReceptionistBookingOnCustomerUi) {
        return NextResponse.redirect(
          new URL(
            DEFAULT_REDIRECT_BY_ROLE[role] || ROUTES.HOME,
            request.nextUrl.origin
          )
        );
      }
    }

    return NextResponse.next();
  }

  const initialLookup = accessToken
    ? await getCurrentUserWithStatus(accessToken)
    : { user: null, status: 401, isNetworkError: false };
  let user = initialLookup.user;

  // Lớp 1 (Authentication): Chưa xác thực được user -> Thử Silent Refresh Token nếu đi vào vùng bảo vệ
  if (!user) {
    if (isProtected && matchedRule) {
      // Lỗi mạng hoặc Backend 5xx tạm thời -> tuyệt đối không xóa cookie hay đăng xuất người dùng
      if (initialLookup.isNetworkError || initialLookup.status >= 500) {
        return NextResponse.next();
      }

      // Tài khoản bị khóa / vô hiệu hóa (403) -> xóa cookie và chuyển về đăng nhập
      if (initialLookup.status === 403) {
        const loginUrl = new URL(ROUTES.LOGIN, request.nextUrl.origin);
        loginUrl.searchParams.set("continue", `${pathname}${request.nextUrl.search}`);
        const redirectRes = NextResponse.redirect(loginUrl);
        clearAuthCookies(redirectRes);
        return redirectRes;
      }

      // Không xoay vòng đốt refreshToken hay xóa cookie trong các request prefetch nền của Next.js <Link>
      if (isPrefetch) {
        return NextResponse.next();
      }

      const refreshToken = request.cookies.get(COOKIE_KEYS.REFRESH_TOKEN)?.value;
      if (!refreshToken) {
        const loginUrl = new URL(ROUTES.LOGIN, request.nextUrl.origin);
        loginUrl.searchParams.set("continue", `${pathname}${request.nextUrl.search}`);
        const redirectRes = NextResponse.redirect(loginUrl);
        if (accessToken) {
          redirectRes.cookies.set(COOKIE_KEYS.ACCESS_TOKEN, "", {
            path: "/",
            maxAge: 0,
          });
        }
        return redirectRes;
      }

      const refreshResult = await requestRefreshTokenWithStatus(refreshToken);

      // Lỗi mạng/5xx khi refresh -> giữ nguyên cookie, để client tự đồng bộ lại
      if (refreshResult.isNetworkError || refreshResult.status >= 500) {
        return NextResponse.next();
      }

      const newTokens = refreshResult.tokens;
      // Refresh bị Backend từ chối (401/403) -> Xóa sạch cookie cũ và đá về Login kèm ?continue=
      if (!newTokens?.accessToken) {
        const loginUrl = new URL(ROUTES.LOGIN, request.nextUrl.origin);
        loginUrl.searchParams.set("continue", `${pathname}${request.nextUrl.search}`);

        const redirectRes = NextResponse.redirect(loginUrl);
        clearAuthCookies(redirectRes);
        return redirectRes;
      }

      // Refresh thành công -> Kiểm tra tiếp quyền RBAC của user với token mới!
      const refreshedLookup = await getCurrentUserWithStatus(newTokens.accessToken);
      user = refreshedLookup.user;

      if (refreshedLookup.isNetworkError || refreshedLookup.status >= 500) {
        const requestHeaders = new Headers(request.headers);
        requestHeaders.set("x-token", newTokens.accessToken);
        const passthroughRes = NextResponse.next({
          request: { headers: requestHeaders },
        });
        attachAuthCookies(passthroughRes, newTokens);
        return passthroughRes;
      }

      if (!user || !hasRole(user, matchedRule.allowedRoles)) {
        const isUserOnlyRoute =
          matchedRule.allowedRoles.length === 1 &&
          matchedRule.allowedRoles[0] === ROLES.USER;
        const role = user ? resolveUserRole(user) : null;
        const redirectTarget =
          user && isUserOnlyRoute && role && role !== ROLES.USER
            ? DEFAULT_REDIRECT_BY_ROLE[role] || ROUTES.FORBIDDEN
            : ROUTES.FORBIDDEN;
        const forbiddenRes = NextResponse.redirect(
          new URL(redirectTarget, request.nextUrl.origin)
        );
        attachAuthCookies(forbiddenRes, newTokens);
        return forbiddenRes;
      }

      // Đủ quyền -> Gắn x-token vào Request Header để Server Component bên dưới đọc được ngay!
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set("x-token", newTokens.accessToken);

      const response = isExpertTypeDenied(pathname, user)
        ? NextResponse.redirect(expertTypeDeniedUrl(request))
        : NextResponse.next({
            request: {
              headers: requestHeaders,
            },
          });

      attachAuthCookies(response, newTokens);
      return response;
    }

    return NextResponse.next();
  }

  // Trường hợp vào trang Guest (/login, /register) khi đã đăng nhập -> Đẩy về trang mặc định theo Role (/admin hoặc /)
  if (isGuestOnly) {
    const role = resolveUserRole(user);
    const targetPath = DEFAULT_REDIRECT_BY_ROLE[role] || ROUTES.HOME;
    return NextResponse.redirect(new URL(targetPath, request.nextUrl.origin));
  }

  // Lớp 2 (Authorization / RBAC): Đã đăng nhập nhưng Role không nằm trong danh sách cho phép
  if (matchedRule && !hasRole(user, matchedRule.allowedRoles)) {
    const isUserOnlyRoute =
      matchedRule.allowedRoles.length === 1 &&
      matchedRule.allowedRoles[0] === ROLES.USER;
    const role = resolveUserRole(user);
    const redirectTarget =
      isUserOnlyRoute && role !== ROLES.USER
        ? DEFAULT_REDIRECT_BY_ROLE[role] || ROUTES.FORBIDDEN
        : ROUTES.FORBIDDEN;

    return NextResponse.redirect(
      new URL(redirectTarget, request.nextUrl.origin)
    );
  }

  // Lớp 3 (Expert Type): Chuyên viên không phải bác sĩ thú y truy cập trang kê đơn -> quay về Tổng quan kèm cảnh báo
  if (isExpertTypeDenied(pathname, user)) {
    return NextResponse.redirect(expertTypeDeniedUrl(request));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Chạy qua tất cả đường dẫn ngoại trừ api, static files và ảnh tĩnh
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
