import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import dayjs from 'dayjs';
import { env } from '../config/environment.js';
import { JwtProvider } from '../providers/jwt.provider.js';
import { GoogleProvider } from '../providers/google.provider.js';
import mailerProvider from '../providers/mailer.provider.js';
import authRepository from '../repositories/auth.repository.js';
import ApiError from '../utils/ApiError.js';
import {
  ROLES,
  ROLE_TITLES,
  DEFAULT_REDIRECTS,
  USER_STATUS,
  toDbRoleCode,
  toDbAccountStatus,
} from '../utils/constants.js';

/**
 * Sinh cặp Access Token và Refresh Token cho người dùng
 */
const generateTokens = async (user) => {
  const userId = user.id ?? user.user_id ?? user.UserID;
  const roleCode = toDbRoleCode(user.role || user.role_code || user.dbRole);
  const roleName = user.role_name || ROLE_TITLES[roleCode] || 'Khách hàng';

  const payload = {
    id: userId,
    user_id: userId,
    user_code: user.user_code || `USR-${userId}`,
    email: user.email || null,
    phone: user.phone || user.phone_number || null,
    role: roleCode,
    role_code: roleCode,
    role_name: roleName,
    redirect_url: DEFAULT_REDIRECTS[roleCode] || '/customer',
  };

  const accessToken = await JwtProvider.generateToken(
    payload,
    env.JWT_ACCESS_SECRET,
    env.JWT_ACCESS_EXPIRES_IN || '1d'
  );

  const refreshToken = await JwtProvider.generateToken(
    payload,
    env.JWT_REFRESH_SECRET,
    env.JWT_REFRESH_EXPIRES_IN || '14 days'
  );

  return { accessToken, refreshToken };
};

/**
 * Chuẩn hóa thông tin User trả về cho Frontend tương ứng với từng Role
 */
const formatUserResponse = (user) => {
  if (!user) return null;
  const { password_hash, PasswordHash, ...rest } = user;
  const roleCode = toDbRoleCode(user.role || user.role_code || user.dbRole);
  const roleName = user.role_name || ROLE_TITLES[roleCode] || 'Khách hàng';
  const fullName = user.fullName || user.full_name || '';

  const response = {
    id: user.id ?? user.user_id ?? user.UserID,
    user_id: user.id ?? user.user_id ?? user.UserID,
    user_code: user.user_code || null,
    full_name: fullName,
    fullName,
    email: user.email || null,
    phone: user.phone || user.phone_number || null,
    phone_number: user.phone || user.phone_number || null,
    avatar: user.avatar_url || user.avatar || null,
    avatar_url: user.avatar_url || user.avatar || null,
    role: roleCode,
    role_code: roleCode,
    role_name: roleName,
    status: user.status || user.account_status || 'ACTIVE',
    account_status: user.status || user.account_status || 'ACTIVE',
    is_email_verified: Boolean(user.is_email_verified),
    redirect_url: DEFAULT_REDIRECTS[roleCode] || '/customer',
  };

  // 1. Phân hệ Khách hàng (KH)
  if (roleCode === ROLES.KH) {
    response.customer_id = user.customer_id ?? null;
    response.is_postpaid_locked = Boolean(user.is_postpaid_locked);
    response.is_walk_in = Boolean(user.is_walk_in);
  }

  // 2. Phân hệ Nhân viên vận hành (BS, NVCS, LT, QL)
  if ([ROLES.BS, ROLES.NVCS, ROLES.LT, ROLES.QL].includes(roleCode)) {
    response.staff_id = user.staff_id ?? null;
    response.staff_code = user.staff_code ?? null;
    response.staff_role = user.staff_role || roleCode;
    response.specialization = user.specialization ?? null;
    if (user.current_salary !== undefined && user.current_salary !== null) {
      response.current_salary = Number(user.current_salary);
    }
  }

  // 3. Phân hệ Nhà cung cấp (SUP)
  if (roleCode === ROLES.SUP) {
    response.supplier_id = user.supplier_id ?? null;
    response.supplier_code = user.supplier_code ?? null;
    response.supplier_name = user.supplier_name ?? fullName;
  }

  return response;
};

const assertAccountActive = (user) => {
  const status = (user.status || user.account_status || '').toUpperCase();
  if (status === USER_STATUS.LOCKED || status === 'BANNED') {
    throw new ApiError(403, 'Tài khoản của bạn đã bị khóa do vi phạm chính sách hoặc quá số lần đăng nhập', 'ACCOUNT_LOCKED');
  }
  if (status === USER_STATUS.INACTIVE || status === 'DELETED') {
    throw new ApiError(403, 'Tài khoản của bạn hiện đang ngừng hoạt động', 'ACCOUNT_DISABLED');
  }
  if (status === USER_STATUS.PENDING_OTP) {
    throw new ApiError(403, 'Tài khoản chưa hoàn tất xác thực OTP', 'ACCOUNT_PENDING_OTP');
  }
};

/**
 * [ACC-01] Đăng ký tài khoản khách hàng mới (Khách nuôi thú cưng)
 */
const register = async ({ email, password, fullName, full_name, phone, phone_number }) => {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const finalFullName = (fullName || full_name || '').trim();

  let normalizedPhone = (phone || phone_number || '').trim();
  if (normalizedPhone.startsWith('+84')) {
    normalizedPhone = '0' + normalizedPhone.slice(3);
  }
  if (!normalizedPhone) normalizedPhone = null;

  // Kiểm tra trùng email
  if (normalizedEmail) {
    const existingEmail = await authRepository.findByEmail(normalizedEmail);
    if (existingEmail) {
      throw new ApiError(
        409,
        'Email này đã được đăng ký trong hệ thống, vui lòng sử dụng email khác!',
        'EMAIL_ALREADY_EXISTS'
      );
    }
  }

  // Kiểm tra trùng số điện thoại
  if (normalizedPhone) {
    const existingPhone = await authRepository.findByPhone(normalizedPhone);
    if (existingPhone) {
      throw new ApiError(
        409,
        'Số điện thoại này đã được sử dụng cho một tài khoản khác!',
        'PHONE_ALREADY_EXISTS'
      );
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const createdUser = await authRepository.createUser({
    email: normalizedEmail,
    password_hash: passwordHash,
    fullName: finalFullName,
    full_name: finalFullName,
    phone: normalizedPhone,
    phone_number: normalizedPhone,
    role: ROLES.KH,
    role_code: ROLES.KH,
    status: USER_STATUS.ACTIVE,
  });

  const tokens = await generateTokens(createdUser);

  // Tạo phiên đăng nhập trong dbo.user_sessions
  try {
    const refreshTokenHash = crypto.createHash('sha256').update(tokens.refreshToken).digest('hex');
    await authRepository.createSession({
      user_id: createdUser.id ?? createdUser.user_id,
      refresh_token_hash: refreshTokenHash,
      expires_at: dayjs().add(14, 'day').toDate(),
    });
  } catch (sessErr) {
    console.warn('[SESSION_WARNING] Không tạo được user_session:', sessErr.message);
  }

  return {
    user: formatUserResponse(createdUser),
    tokens,
  };
};

/**
 * [ACC-02] Đăng nhập hệ thống & cấp JWT Token tương ứng với từng Role
 */
const login = async ({ email, phone, identifier, password }, reqInfo = {}) => {
  const loginKey = (email || identifier || phone || '').trim();
  if (!loginKey) {
    throw new ApiError(400, 'Vui lòng cung cấp email hoặc số điện thoại để đăng nhập', 'MISSING_IDENTIFIER');
  }

  // Tìm user theo email hoặc phone
  let user = null;
  if (loginKey.includes('@')) {
    user = await authRepository.findByEmail(loginKey);
  } else {
    user = await authRepository.findByPhone(loginKey);
    if (!user) {
      user = await authRepository.findByEmail(loginKey);
    }
  }

  if (!user) {
    throw new ApiError(401, 'Email/Số điện thoại hoặc mật khẩu không chính xác', 'INVALID_CREDENTIALS');
  }

  // Kiểm tra trạng thái tài khoản
  assertAccountActive(user);

  const hash = user.password_hash || user.PasswordHash;
  if (!hash) {
    throw new ApiError(401, 'Tài khoản chưa thiết lập mật khẩu đăng nhập', 'NO_PASSWORD_SET');
  }

  const isMatch = await bcrypt.compare(password, hash);
  if (!isMatch) {
    if (typeof authRepository.incrementFailedAttempts === 'function') {
      await authRepository.incrementFailedAttempts(user.id ?? user.user_id, user.failed_login_attempts).catch(() => {});
    }
    throw new ApiError(401, 'Email/Số điện thoại hoặc mật khẩu không chính xác', 'INVALID_CREDENTIALS');
  }

  // Cập nhật last_login_at
  if (typeof authRepository.updateLastLogin === 'function') {
    await authRepository.updateLastLogin(user.id ?? user.user_id).catch(() => {});
  }

  const tokens = await generateTokens(user);

  // Lưu phiên đăng nhập
  try {
    const refreshTokenHash = crypto.createHash('sha256').update(tokens.refreshToken).digest('hex');
    await authRepository.createSession({
      user_id: user.id ?? user.user_id,
      refresh_token_hash: refreshTokenHash,
      device_info: reqInfo.deviceInfo || 'Web Browser',
      ip_address: reqInfo.ip || '127.0.0.1',
      expires_at: dayjs().add(14, 'day').toDate(),
    });
  } catch (sessErr) {
    console.warn('[SESSION_WARNING] Không tạo được user_session:', sessErr.message);
  }

  return {
    user: formatUserResponse(user),
    tokens,
  };
};

/**
 * [ACC-03] Đăng xuất tài khoản
 */
const logout = async (userId, refreshToken) => {
  if (refreshToken) {
    try {
      const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await authRepository.revokeSession(refreshTokenHash, 'USER_LOGOUT');
    } catch {}
  }
  return {
    loggedOut: true,
    userId,
  };
};

/**
 * [ACC-06] Đổi mật khẩu tài khoản
 */
const changePassword = async (userId, payload) => {
  const oldPassword = payload.oldPassword || payload.old_password;
  const newPassword = payload.newPassword || payload.new_password;

  const user = await authRepository.findById(userId);
  if (!user) {
    throw new ApiError(404, 'Không tìm thấy tài khoản người dùng trong hệ thống', 'USER_NOT_FOUND');
  }

  const hash = user.password_hash || user.PasswordHash;
  const isMatch = await bcrypt.compare(oldPassword, hash);
  if (!isMatch) {
    throw new ApiError(400, 'Mật khẩu cũ không chính xác, vui lòng kiểm tra lại!', 'INVALID_OLD_PASSWORD');
  }

  if (oldPassword === newPassword) {
    throw new ApiError(400, 'Mật khẩu mới không được trùng với mật khẩu hiện tại!', 'SAME_PASSWORD');
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 10);
  await authRepository.updatePassword(userId, newPasswordHash);

  return true;
};

/**
 * [ACC-07] Quên mật khẩu
 */
const forgotPassword = async ({ email }) => {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const user = await authRepository.findByEmail(normalizedEmail);

  if (!user) {
    return {
      message: 'Nếu email của bạn tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.',
    };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = dayjs().add(15, 'minute').toDate();
  const userId = user.id ?? user.user_id;

  try {
    await AppDataSource.query(
      `INSERT INTO dbo.otp_verifications (user_id, target_contact, otp_code_hash, purpose, expires_at)
       VALUES (@0, @1, @2, 'RESET_PASSWORD', @3)`,
      [userId, user.email, tokenHash, expiresAt]
    );
  } catch {}

  const clientBaseUrl = env.CLIENT_URL || 'http://localhost:3000';
  const resetUrl = `${clientBaseUrl}/reset-password?token=${rawToken}`;

  console.log(`\n================== [KHÔI PHỤC MẬT KHẨU ANIMORA] ==================`);
  console.log(`- Tài khoản: ${user.email} (ID: ${userId})`);
  console.log(`- Mã Reset Token: ${rawToken}`);
  console.log(`- Link khôi phục: ${resetUrl}`);
  console.log(`- Hết hạn vào lúc: ${expiresAt.toISOString()}`);
  console.log(`===================================================================\n`);

  const emailHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
      <h2 style="color: #ff6b6b; text-align: center;">Animora - Khôi phục mật khẩu</h2>
      <p>Xin chào <strong>${user.fullName || user.full_name || 'quý khách'}</strong>,</p>
      <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>${user.email}</strong> trên nền tảng chăm sóc thú cưng Animora.</p>
      <p>Vui lòng nhấn vào nút bên dưới để tiến hành tạo mật khẩu mới (Liên kết này có hiệu lực trong vòng <strong>15 phút</strong>):</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${resetUrl}" style="background-color: #ff6b6b; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Đặt lại mật khẩu mới</a>
      </div>
      <p style="color: #666; font-size: 13px;">Nếu bạn không yêu cầu hành động này, vui lòng bỏ qua email này. Mật khẩu của bạn vẫn được giữ an toàn tuyệt đối.</p>
      <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
      <p style="color: #999; font-size: 11px; text-align: center;">Đội ngũ phát triển Animora Pet Care (Nhóm 14)</p>
    </div>
  `;

  try {
    await mailerProvider.sendEmail({
      to: user.email,
      subject: '[Animora] Hướng dẫn đặt lại mật khẩu tài khoản',
      html: emailHtml,
    });
  } catch (err) {
    console.warn('[MAIL_WARNING] Fallback log reset link:', resetUrl);
  }

  return {
    message: 'Yêu cầu đặt lại mật khẩu đã được xử lý. Vui lòng kiểm tra email của bạn.',
    resetToken: rawToken,
    resetUrl,
    expiresAt,
  };
};

/**
 * [ACC-07] Đặt lại mật khẩu mới
 */
const resetPassword = async (payload) => {
  const token = (payload.token || '').trim();
  const newPassword = payload.newPassword || payload.new_password;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const rows = await AppDataSource.query(
    `SELECT TOP 1 * FROM dbo.otp_verifications 
     WHERE otp_code_hash = @0 AND purpose = 'RESET_PASSWORD' AND is_used = 0 AND expires_at > SYSDATETIME()
     ORDER BY created_at DESC`,
    [tokenHash]
  );

  const tokenRecord = rows?.[0];
  if (!tokenRecord) {
    throw new ApiError(
      400,
      'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn (tối đa 15 phút). Vui lòng thử lại!',
      'INVALID_RESET_TOKEN'
    );
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 10);
  await authRepository.updatePassword(tokenRecord.user_id, newPasswordHash);
  await AppDataSource.query(`UPDATE dbo.otp_verifications SET is_used = 1 WHERE otp_id = @0`, [tokenRecord.otp_id]);

  return true;
};

/**
 * Lấy thông tin tài khoản đang đăng nhập
 */
const getCurrentUser = async (userId) => {
  const user = await authRepository.findById(userId);
  if (!user) {
    throw new ApiError(404, 'Không tìm thấy thông tin tài khoản', 'USER_NOT_FOUND');
  }

  return formatUserResponse(user);
};

/**
 * [ACC-09] Làm mới Access Token từ Refresh Token
 */
const refreshToken = async (clientRefreshToken) => {
  if (!clientRefreshToken) {
    throw new ApiError(401, 'Không tìm thấy Refresh Token, vui lòng đăng nhập lại!', 'REFRESH_TOKEN_NOT_FOUND');
  }

  try {
    const refreshTokenDecoded = await JwtProvider.verifyToken(
      clientRefreshToken,
      env.JWT_REFRESH_SECRET
    );

    const userInfo = {
      id: refreshTokenDecoded.id,
      user_id: refreshTokenDecoded.id,
      user_code: refreshTokenDecoded.user_code,
      email: refreshTokenDecoded.email,
      role: refreshTokenDecoded.role,
      role_code: refreshTokenDecoded.role_code || refreshTokenDecoded.role,
      role_name: refreshTokenDecoded.role_name,
    };

    const accessToken = await JwtProvider.generateToken(
      userInfo,
      env.JWT_ACCESS_SECRET,
      env.JWT_ACCESS_EXPIRES_IN || '1d'
    );

    return { accessToken };
  } catch (error) {
    throw new ApiError(401, 'Refresh Token không hợp lệ hoặc đã hết hạn, vui lòng đăng nhập lại!', 'INVALID_REFRESH_TOKEN');
  }
};

/**
 * [ACC-02-GOOGLE] Đăng nhập / Đăng ký bằng Google OAuth
 */
const googleLogin = async ({ idToken }) => {
  const googleUser = await GoogleProvider.verifyGoogleToken(idToken);
  const { email, fullName, avatar } = googleUser;

  let user = await authRepository.findByEmail(email);

  if (!user) {
    const randomPassword = crypto.randomBytes(32).toString('hex');
    const passwordHash = await bcrypt.hash(randomPassword, 10);

    user = await authRepository.createUser({
      email,
      password_hash: passwordHash,
      fullName,
      full_name: fullName,
      avatar: avatar || null,
      phone: null,
      role: ROLES.KH,
      role_code: ROLES.KH,
      status: USER_STATUS.ACTIVE,
      is_email_verified: true,
    });
  } else {
    assertAccountActive(user);
  }

  const tokens = await generateTokens(user);

  return {
    user: formatUserResponse(user),
    tokens,
  };
};

export {
  register,
  login,
  googleLogin,
  logout,
  refreshToken,
  changePassword,
  forgotPassword,
  resetPassword,
  getCurrentUser,
  formatUserResponse,
};

export default {
  register,
  login,
  googleLogin,
  logout,
  refreshToken,
  changePassword,
  forgotPassword,
  resetPassword,
  getCurrentUser,
  formatUserResponse,
};
