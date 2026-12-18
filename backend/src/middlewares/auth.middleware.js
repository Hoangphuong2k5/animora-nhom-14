// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import { env } from '../config/environment.js';
import { AppDataSource } from '../config/data-source.js';
import { JwtProvider } from '../providers/jwt.provider.js';
import authRepository from '../repositories/auth.repository.js';

const AUTH_STATE_CACHE_TTL_MS = 15_000;
const authStateCache = new Map();

/**
 * Xóa cache trạng thái tài khoản ngay khi Admin khóa/mở khóa, đổi vai trò hoặc đặt lại mật khẩu.
 */
export const invalidateUserAuthCache = (userId = null) => {
  if (userId === null || userId === undefined) {
    authStateCache.clear();
    return;
  }
  authStateCache.delete(Number(userId));
};

const getLiveAuthGuardState = async (userId) => {
  const key = Number(userId);
  if (!Number.isInteger(key) || key <= 0) return null;

  const now = Date.now();
  const cached = authStateCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached;
  }

  const row = await authRepository.findAuthGuardStateByUserId(key);
  if (!row) {
    authStateCache.delete(key);
    return null;
  }

  const state = {
    accountStatus: String(row.account_status || 'ACTIVE').toUpperCase(),
    roleCode: String(row.role_code || '').toUpperCase(),
    expiresAt: now + AUTH_STATE_CACHE_TTL_MS,
  };
  authStateCache.set(key, state);
  return state;
};

const clearAuthCookies = (res) => {
  if (typeof res?.clearCookie === 'function') {
    res.clearCookie('accessToken', { path: '/' });
    res.clearCookie('refreshToken', { path: '/' });
  }
};

/**
 * Giải mã & đối soát trạng thái JWT accessToken dùng chung cho auth bắt buộc và tùy chọn.
 */
async function resolveAuthorizedUser(req) {
  const accessToken =
    req.cookies?.accessToken ||
    (req.headers?.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.split(' ')[1]
      : null);

  if (!accessToken) {
    return {
      ok: false,
      status: StatusCodes.UNAUTHORIZED,
      message: 'Unauthorized! (Token not found in Cookie)',
      errorCode: 'UNAUTHORIZED',
      clearCookie: false,
    };
  }

  try {
    const accessTokenDecoded = await JwtProvider.verifyToken(
      accessToken,
      env.JWT_ACCESS_SECRET
    );

    const tokenUserId = Number(accessTokenDecoded?.id ?? accessTokenDecoded?.user_id);
    if (AppDataSource?.isInitialized && Number.isInteger(tokenUserId) && tokenUserId > 0) {
      const liveState = await getLiveAuthGuardState(tokenUserId);
      if (!liveState) {
        return {
          ok: false,
          status: StatusCodes.UNAUTHORIZED,
          message: 'Tài khoản không còn tồn tại trong hệ thống, vui lòng đăng nhập lại!',
          errorCode: 'USER_NOT_FOUND',
          clearCookie: true,
        };
      }
      if (liveState.accountStatus === 'LOCKED' || liveState.accountStatus === 'BANNED') {
        return {
          ok: false,
          status: StatusCodes.FORBIDDEN,
          message: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Quản trị viên để được hỗ trợ.',
          errorCode: 'ACCOUNT_LOCKED',
          clearCookie: true,
        };
      }
      if (liveState.accountStatus === 'INACTIVE' || liveState.accountStatus === 'DELETED') {
        return {
          ok: false,
          status: StatusCodes.FORBIDDEN,
          message: 'Tài khoản của bạn hiện đang ngừng hoạt động.',
          errorCode: 'ACCOUNT_DISABLED',
          clearCookie: true,
        };
      }
      if (liveState.roleCode) {
        accessTokenDecoded.role = liveState.roleCode;
        accessTokenDecoded.role_code = liveState.roleCode;
      }
    }

    return { ok: true, decoded: accessTokenDecoded };
  } catch (error) {
    if (error.message?.includes('jwt expired') || error.name === 'TokenExpiredError') {
      return {
        ok: false,
        status: StatusCodes.GONE,
        message: 'Need to refresh token',
        errorCode: 'NEED_TO_REFRESH_TOKEN',
        clearCookie: false,
      };
    }
    return {
      ok: false,
      status: StatusCodes.UNAUTHORIZED,
      message: 'Unauthorized! Please login',
      errorCode: 'INVALID_TOKEN',
      clearCookie: false,
    };
  }
}

const isAuthorized = async (req, res, next) => {
  const result = await resolveAuthorizedUser(req);
  if (!result.ok) {
    if (result.clearCookie) clearAuthCookies(res);
    res.status(result.status).json({
      message: result.message,
      errorCode: result.errorCode,
    });
    return;
  }
  req.jwtDecoded = result.decoded;
  req.user = result.decoded;
  next();
};

/**
 * Middleware xác thực tùy chọn cho các endpoint công khai có cá nhân hóa (vd: POST /api/v1/ai/chat).
 * Nếu có accessToken hợp lệ sẽ gắn req.user; nếu không có/hết hạn vẫn cho qua với req.user = null.
 */
const optionalVerifyToken = async (req, _res, next) => {
  const result = await resolveAuthorizedUser(req);
  if (result.ok) {
    req.jwtDecoded = result.decoded;
    req.user = result.decoded;
  } else {
    req.jwtDecoded = null;
    req.user = null;
  }
  next();
};

export const authMiddleware = {
  isAuthorized,
  optionalVerifyToken,
  verifyToken: isAuthorized, // Alias giữ tương thích
  authenticate: isAuthorized,
  invalidateUserAuthCache,
};

export const verifyToken = isAuthorized;
export const authenticate = isAuthorized;
export { optionalVerifyToken };
export default authMiddleware;
