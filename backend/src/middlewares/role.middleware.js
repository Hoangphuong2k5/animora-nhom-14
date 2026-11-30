import ApiError from '../utils/ApiError.js';
import { toDbRoleCode } from '../utils/constants.js';

/**
 * Middleware kiểm tra phân quyền RBAC dựa trên req.user.role / req.user.role_code.
 * Hỗ trợ 7 role chuẩn v1.5: KH, BS, NVCS, LT, QL, AD, SUP cùng các alias tiếng Anh.
 * @param  {...string} allowedRoles Các vai trò được phép truy cập
 */
export const authorizeRoles = (...allowedRoles) => {
  const expandedAllowed = new Set();
  for (const role of allowedRoles) {
    if (!role) continue;
    const clean = String(role).trim();
    expandedAllowed.add(clean.toUpperCase());
    expandedAllowed.add(clean.toLowerCase());

    const code = toDbRoleCode(clean);
    expandedAllowed.add(code.toUpperCase());
    expandedAllowed.add(code.toLowerCase());
  }

  return (req, res, next) => {
    if (!req.user || (!req.user.role && !req.user.role_code)) {
      throw new ApiError(401, 'Chưa xác thực danh tính người dùng', 'UNAUTHORIZED');
    }

    const userRole = (req.user.role_code || req.user.role || '').trim();
    const userRoleCode = toDbRoleCode(userRole);

    const userCandidates = [
      userRole.toUpperCase(),
      userRole.toLowerCase(),
      userRoleCode.toUpperCase(),
      userRoleCode.toLowerCase(),
    ];

    const hasAccess = userCandidates.some((candidate) => expandedAllowed.has(candidate));
    if (!hasAccess) {
      throw new ApiError(403, 'Bạn không có quyền thực hiện thao tác này', 'FORBIDDEN');
    }

    next();
  };
};

export const authorize = authorizeRoles;
export default { authorizeRoles, authorize };
