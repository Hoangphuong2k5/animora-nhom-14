"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COOKIE_KEYS, ROUTES } from "@/constants/config.constant";
import {
  DEFAULT_REDIRECT_BY_ROLE,
  type ExpertType,
} from "@/constants/roles.constant";
import {
  getCurrentUser,
  loginService,
  requestRefreshToken,
} from "@/services/auth.service";
import type { ActionState } from "@/types/auth.type";
import { fetchWrapper } from "@/utils/fetch";
import { resolveUserRole } from "@/utils/rbac";

const VN_PHONE_REGEX = /^(0|\+84)[3|5|7|8|9][0-9]{8}$/;

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập email hoặc số điện thoại")
    .refine(
      (val) =>
        val.includes("@")
          ? z.email().safeParse(val).success
          : VN_PHONE_REGEX.test(val.replace(/\s+/g, "")),
      "Vui lòng nhập email hợp lệ hoặc số điện thoại Việt Nam 10 số"
    ),
  password: z.string().min(6, "Mật khẩu phải có ít nhất 6 ký tự"),
});

export async function loginAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const rawIdentifier = String(
    formData.get("identifier") ?? formData.get("email") ?? ""
  ).trim();
  const rawInput = {
    identifier: rawIdentifier,
    password: String(formData.get("password") ?? ""),
  };

  // 1. Validate dữ liệu bằng Zod
  const parsed = await loginSchema.safeParseAsync(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Vui lòng kiểm tra lại thông tin nhập",
      errors: Object.fromEntries(
        parsed.error.issues.map((issue) => [
          String(issue.path[0]),
          issue.message,
        ])
      ),
    };
  }

  const isEmail = parsed.data.identifier.includes("@");
  const normalizedPhone = parsed.data.identifier.replace(/\s+/g, "");

  // 2. Gọi API xác thực tới Backend
  const authData = await loginService({
    identifier: isEmail ? parsed.data.identifier : normalizedPhone,
    ...(isEmail
      ? { email: parsed.data.identifier }
      : { phone: normalizedPhone }),
    password: parsed.data.password,
  });

  if (!authData?.accessToken) {
    return {
      success: false,
      message: "Email/Số điện thoại hoặc mật khẩu không chính xác",
    };
  }

  // 3. Ghi cặp Token vào HttpOnly Cookie an toàn chống XSS
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_KEYS.ACCESS_TOKEN, authData.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60, // 1 giờ
  });

  if (authData.refreshToken) {
    cookieStore.set(COOKIE_KEYS.REFRESH_TOKEN, authData.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 ngày
    });
  }

  // 4. Xác định trang điều hướng mặc định theo Role của người dùng
  const currentUser =
    authData.user ??
    (await getCurrentUser(authData.accessToken)) ?? {
      id: "",
      email: isEmail ? parsed.data.identifier : "",
      fullName: "",
    };
  const role = resolveUserRole(currentUser);

  return {
    success: true,
    message: "Đăng nhập thành công!",
    redirectTo: DEFAULT_REDIRECT_BY_ROLE[role],
  };
}

async function performServerLogout(): Promise<void> {
  const cookieStore = await cookies();

  try {
    await fetchWrapper("/auth/logout", { method: "POST" });
  } catch {
    // Bỏ qua lỗi mạng nếu token đã hết hạn sẵn
  }

  cookieStore.set(COOKIE_KEYS.ACCESS_TOKEN, "", { path: "/", maxAge: 0 });
  cookieStore.set(COOKIE_KEYS.REFRESH_TOKEN, "", { path: "/", maxAge: 0 });
  cookieStore.delete({ name: COOKIE_KEYS.ACCESS_TOKEN, path: "/" });
  cookieStore.delete({ name: COOKIE_KEYS.REFRESH_TOKEN, path: "/" });
  revalidatePath("/", "layout");
}

export async function logoutAction(): Promise<void> {
  await performServerLogout();

  // QUAN TRỌNG: Đặt redirect() ngoài khối try/catch để không bắt nhầm NEXT_REDIRECT
  redirect(ROUTES.LOGIN);
}

export async function getAccessToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE_KEYS.ACCESS_TOKEN)?.value;
}

export async function makeRefreshToken(): Promise<boolean> {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(COOKIE_KEYS.REFRESH_TOKEN)?.value;
  if (!refreshToken) return false;

  const newTokens = await requestRefreshToken(refreshToken);
  if (!newTokens?.accessToken) {
    cookieStore.delete(COOKIE_KEYS.ACCESS_TOKEN);
    cookieStore.delete(COOKIE_KEYS.REFRESH_TOKEN);
    return false;
  }

  cookieStore.set(COOKIE_KEYS.ACCESS_TOKEN, newTokens.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60,
  });

  if (newTokens.refreshToken) {
    cookieStore.set(COOKIE_KEYS.REFRESH_TOKEN, newTokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }

  return true;
}

export interface ServerSessionInfo {
  isLoggedIn: boolean;
  id?: string | number;
  role: "admin" | "manager" | "user" | "expert" | "supplier" | "receptionist" | "guest";
  expertType?: ExpertType;
  employmentType?: "full_time";
  email?: string;
  fullName?: string;
}

/**
 * Server Action đọc phiên làm việc thật từ HttpOnly Cookie + Backend `/auth/me`.
 */
export async function getServerSessionInfoAction(): Promise<ServerSessionInfo> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_KEYS.ACCESS_TOKEN)?.value;
  if (!token) {
    return { isLoggedIn: false, role: "guest" };
  }
  const user = await getCurrentUser(token);
  if (!user) {
    return { isLoggedIn: false, role: "guest" };
  }
  return {
    isLoggedIn: true,
    id: user.id,
    role:
      user.role === "admin"
        ? "admin"
        : user.role === "manager"
        ? "manager"
        : user.role === "expert"
        ? "expert"
        : user.role === "supplier"
        ? "supplier"
        : user.role === "receptionist"
        ? "receptionist"
        : "user",
    expertType: user.expertType,
    employmentType: user.employmentType,
    email: user.email,
    fullName: user.fullName,
  };
}

/**
 * Alias tương thích cho các cổng Wave 4 đang gọi `devGetSessionInfoAction`.
 * Hoàn toàn đọc phiên thật từ Backend `/auth/me`, không còn mock bypass.
 */
export async function devGetSessionInfoAction(): Promise<ServerSessionInfo> {
  return getServerSessionInfoAction();
}

/**
 * Server Action đăng xuất gọi `/auth/logout` thu hồi session Backend và xóa HttpOnly Cookie.
 */
export async function devLogoutAction(): Promise<{ success: boolean }> {
  await performServerLogout();
  return { success: true };
}
