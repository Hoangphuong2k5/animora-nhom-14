import { AppDataSource } from '../config/data-source.js';
import defaultVoucherRepo from '../repositories/voucher.repository.js';
import defaultNotificationRepo from '../repositories/notification.repository.js';
import ApiError from '../utils/ApiError.js';
import { toDbRoleName, DB_ROLES } from '../utils/constants.js';
import {
  computeEffectiveVoucherStatus,
  toVoucherDTO,
  toVoucherUsageDTO,
} from '../dtos/voucher.dto.js';

const MANAGER_ACTOR_LABEL = 'Đã xử lý bởi Quản lý';

/**
 * VoucherService - Quản lý & áp dụng Voucher Shop theo Tài liệu Nghiệp vụ v1.2 và AnimoraDB v1.5
 * - VOUCHER.VIEW: QL, AD
 * - VOUCHER.MANAGE: QL
 * - VOUCHER.USE: KH (chặn tuyệt đối Bác sĩ/BS, NVCS, QL, AD, SUP, TCH)
 */
class VoucherService {
  constructor(
    voucherRepo = defaultVoucherRepo,
    notificationRepo = defaultNotificationRepo,
    dataSource = AppDataSource
  ) {
    this.voucherRepo = voucherRepo;
    this.notificationRepo = notificationRepo;
    this.dataSource = dataSource;
  }

  resolveDbRole(currentUser) {
    if (!currentUser) return '';
    return String(currentUser.dbRole || toDbRoleName(currentUser.role) || '');
  }

  assertCustomerOrReceptionist(currentUser) {
    const dbRole = this.resolveDbRole(currentUser);
    if (dbRole !== DB_ROLES.CUSTOMER && dbRole !== DB_ROLES.RECEPTIONIST) {
      throw new ApiError(
        403,
        'Chỉ Khách hàng hoặc Lễ tân quầy mới được phép tra cứu và kiểm tra voucher áp dụng',
        'VOUCHER_ROLE_FORBIDDEN'
      );
    }
    return dbRole;
  }

  async listAvailableVouchers(currentUser, query = {}) {
    const dbRole = this.assertCustomerOrReceptionist(currentUser);
    const scope = String(query.scope || 'all').trim().toLowerCase();
    const now = new Date();

    let customerId = null;
    if (dbRole === DB_ROLES.CUSTOMER) {
      const customer = await this.voucherRepo.resolveCustomerByUserId(currentUser.id);
      customerId = customer ? Number(customer.customer_id ?? customer.CustomerID) : null;
    } else if (
      query.customerPhone &&
      typeof this.voucherRepo.resolveCustomerByPhone === 'function'
    ) {
      const customer = await this.voucherRepo.resolveCustomerByPhone(query.customerPhone);
      customerId = customer ? Number(customer.customer_id ?? customer.CustomerID) : null;
    }

    const [allRows, ownedRows, usedVoucherIds] = await Promise.all([
      this.voucherRepo.findAll({ scope, activeOnly: true }),
      customerId && typeof this.voucherRepo.findUserVouchers === 'function'
        ? this.voucherRepo.findUserVouchers(customerId)
        : Promise.resolve([]),
      customerId && typeof this.voucherRepo.findUsedVoucherIdsByCustomer === 'function'
        ? this.voucherRepo.findUsedVoucherIdsByCustomer(customerId)
        : Promise.resolve(new Set()),
    ]);

    const ownedUnusedIds = new Set(
      (ownedRows || [])
        .filter((uv) => String(uv.voucher_status || 'UNUSED').toUpperCase() === 'UNUSED')
        .map((uv) => Number(uv.voucher_id))
    );

    const available = (allRows || [])
      .map((row) => toVoucherDTO(row, now))
      .filter((dto) => {
        if (dto.effectiveStatus !== 'active') return false;
        if (usedVoucherIds instanceof Set && usedVoucherIds.has(Number(dto.id))) {
          return false;
        }
        if (dto.isEmergencyComp) {
          return Boolean(customerId) && ownedUnusedIds.has(Number(dto.id));
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isEmergencyComp !== b.isEmergencyComp) {
          return a.isEmergencyComp ? -1 : 1;
        }
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      });

    return available;
  }

  assertCustomerOnly(currentUser) {
    const dbRole = this.resolveDbRole(currentUser);
    if (dbRole !== DB_ROLES.CUSTOMER) {
      throw new ApiError(
        403,
        'Chỉ tài khoản Khách hàng mới được phép áp dụng voucher mua hàng tại Shop',
        'VOUCHER_ROLE_FORBIDDEN'
      );
    }
  }

  assertManagerOnly(currentUser) {
    const dbRole = this.resolveDbRole(currentUser);
    if (dbRole !== DB_ROLES.MANAGER) {
      throw new ApiError(
        403,
        'Chỉ Quản lý nghiệp vụ mới có quyền thao tác quản lý voucher',
        'VOUCHER_MANAGE_FORBIDDEN'
      );
    }
  }

  computeDiscountAmount(voucher, subtotal) {
    const safeSubtotal = Math.max(0, Number(subtotal || 0));
    const value = Number(voucher.discount_value ?? voucher.DiscountValue ?? 0);
    const discountType = String(voucher.discount_type || voucher.DiscountType || '').toUpperCase();
    const maxDiscount =
      voucher.max_discount_amount !== null && voucher.max_discount_amount !== undefined
        ? Number(voucher.max_discount_amount)
        : voucher.MaximumDiscountAmount !== null && voucher.MaximumDiscountAmount !== undefined
          ? Number(voucher.MaximumDiscountAmount)
          : null;

    let discount = 0;
    if (discountType === 'PERCENTAGE') {
      discount = Math.round((safeSubtotal * value) / 100);
      if (maxDiscount !== null) {
        discount = Math.min(discount, maxDiscount);
      }
    } else {
      discount = Math.round(value);
    }
    return Math.min(safeSubtotal, Math.max(0, discount));
  }

  async listVouchers(query = {}) {
    const page = Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = Number(query.limit) > 0 ? Number(query.limit) : 20;
    const statusFilter = query.status || 'all';
    const now = new Date();

    const rows = await this.voucherRepo.findAll({ search: query.search });
    let items = rows.map((row) => toVoucherDTO(row, now));

    if (statusFilter !== 'all') {
      items = items.filter((item) => item.effectiveStatus === statusFilter);
    }

    const totalItems = items.length;
    const start = (page - 1) * limit;
    const pagedItems = items.slice(start, start + limit);

    return { items: pagedItems, page, limit, totalItems };
  }

  async createVoucher(currentUser, payload, meta = {}) {
    this.assertManagerOnly(currentUser);
    const code = String(payload.code || '').trim().toUpperCase();
    const startAt = new Date(payload.startAt);
    const endAt = new Date(payload.endAt);

    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) {
      throw new ApiError(400, 'Thời hạn voucher không hợp lệ (EndAt phải sau StartAt)', 'INVALID_VOUCHER_DATES');
    }

    const discountValue = Number(payload.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      throw new ApiError(400, 'Giá trị giảm giá phải lớn hơn 0', 'INVALID_DISCOUNT_VALUE');
    }
    if (payload.discountType === 'Percentage' && discountValue > 100) {
      throw new ApiError(400, 'Mức giảm theo phần trăm không được vượt quá 100%', 'INVALID_PERCENT_RANGE');
    }

    const existing = await this.voucherRepo.findByCode(code);
    if (existing) {
      throw new ApiError(409, `Mã voucher ${code} đã tồn tại trong hệ thống`, 'VOUCHER_CODE_EXISTS');
    }

    const created = await this.dataSource.transaction(async (manager) => {
      const entity = await this.voucherRepo.createVoucher(
        {
          VoucherCode: code,
          VoucherName: String(payload.name || code).trim(),
          VoucherScope: payload.scope || payload.voucher_scope || payload.applicableScope || 'SHOP',
          DiscountType: payload.discountType,
          DiscountValue: discountValue,
          MaximumDiscountAmount:
            String(payload.discountType || '').toUpperCase().startsWith('PERCENT') &&
            payload.maxDiscount !== null &&
            payload.maxDiscount !== undefined
              ? Number(payload.maxDiscount)
              : null,
          MinimumOrderAmount: Number(payload.minOrderValue ?? 0),
          StartAt: startAt,
          EndAt: endAt,
          UsageLimit:
            payload.usageLimit !== null && payload.usageLimit !== undefined
              ? Number(payload.usageLimit)
              : null,
          UsedCount: 0,
          IsActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
          created_by_user_id: currentUser.id,
        },
        manager
      );

      await this.notificationRepo.createAuditLog(
        {
          actor_id: currentUser.id,
          action: 'VOUCHER_CREATE',
          entity_type: 'Vouchers',
          entity_id: String(entity.VoucherID),
          old_values: null,
          new_values: {
            VoucherCode: entity.VoucherCode,
            DiscountType: entity.DiscountType,
            DiscountValue: Number(entity.DiscountValue),
            UsageLimit: entity.UsageLimit,
            IsActive: entity.IsActive,
          },
          reason: `${MANAGER_ACTOR_LABEL}: Tạo voucher mới ${entity.VoucherCode}`,
          ip_address: meta.ipAddress || null,
          user_agent: meta.userAgent || null,
        },
        manager
      );

      return entity;
    });

    return toVoucherDTO(created);
  }

  async updateVoucher(currentUser, voucherId, payload, meta = {}) {
    this.assertManagerOnly(currentUser);
    const voucher = await this.voucherRepo.findById(voucherId);
    if (!voucher) {
      throw new ApiError(404, 'Không tìm thấy voucher', 'VOUCHER_NOT_FOUND');
    }

    const usedCount = Number(voucher.used_count ?? voucher.UsedCount ?? 0);
    const currentCode = String(voucher.voucher_code ?? voucher.VoucherCode ?? '').trim().toUpperCase();
    const currentScope = String(voucher.voucher_scope ?? voucher.VoucherScope ?? 'SHOP').trim().toUpperCase();
    const currentDiscountType = String(voucher.discount_type ?? voucher.DiscountType ?? 'Percentage')
      .toUpperCase()
      .includes('FIXED')
      ? 'FIXED_AMOUNT'
      : 'PERCENTAGE';
    const currentDiscountValue = Number(voucher.discount_value ?? voucher.DiscountValue ?? 0);
    const currentMaxDiscount =
      voucher.max_discount_amount !== null && voucher.max_discount_amount !== undefined
        ? Number(voucher.max_discount_amount)
        : voucher.MaximumDiscountAmount !== null && voucher.MaximumDiscountAmount !== undefined
          ? Number(voucher.MaximumDiscountAmount)
          : null;
    const currentMinOrder = Number(voucher.min_order_amount ?? voucher.MinimumOrderAmount ?? 0);
    const currentStartAt = new Date(voucher.start_at ?? voucher.StartAt);
    const currentEndAt = new Date(voucher.end_at ?? voucher.EndAt);

    const nextCode =
      payload.code !== undefined ? String(payload.code).trim().toUpperCase() : currentCode;
    const rawNextScope = payload.applicableScope ?? payload.scope ?? payload.voucher_scope;
    const nextScope =
      rawNextScope !== undefined ? String(rawNextScope).trim().toUpperCase() : currentScope;
    const nextDiscountType =
      payload.discountType !== undefined
        ? String(payload.discountType).toUpperCase().includes('FIXED')
          ? 'FIXED_AMOUNT'
          : 'PERCENTAGE'
        : currentDiscountType;
    const nextDiscountValue =
      payload.discountValue !== undefined ? Number(payload.discountValue) : currentDiscountValue;
    const nextMaxDiscount =
      payload.maxDiscount !== undefined
        ? payload.maxDiscount === null || payload.maxDiscount === ''
          ? null
          : Number(payload.maxDiscount)
        : currentMaxDiscount;
    const nextMinOrder =
      payload.minOrderValue !== undefined ? Number(payload.minOrderValue) : currentMinOrder;
    const nextStartAt = payload.startAt !== undefined ? new Date(payload.startAt) : currentStartAt;
    const nextEndAt = payload.endAt !== undefined ? new Date(payload.endAt) : currentEndAt;
    const nextUsageLimit =
      payload.usageLimit !== undefined
        ? payload.usageLimit === null || payload.usageLimit === ''
          ? null
          : Number(payload.usageLimit)
        : voucher.usage_limit !== undefined
          ? voucher.usage_limit
          : voucher.UsageLimit ?? null;

    if (usedCount > 0) {
      const sameDateDay = (a, b) =>
        !Number.isNaN(a.getTime()) &&
        !Number.isNaN(b.getTime()) &&
        a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);

      const lockedChanged =
        nextCode !== currentCode ||
        nextScope !== currentScope ||
        nextDiscountType !== currentDiscountType ||
        nextDiscountValue !== currentDiscountValue ||
        nextMaxDiscount !== currentMaxDiscount ||
        nextMinOrder !== currentMinOrder ||
        (payload.startAt !== undefined && !sameDateDay(nextStartAt, currentStartAt));

      if (lockedChanged) {
        throw new ApiError(
          409,
          `Voucher ${currentCode} đã phát sinh ${usedCount} lượt sử dụng — khóa cứng Mã code, Phạm vi, Loại/Mức giảm, Giảm tối đa, Đơn tối thiểu và Ngày bắt đầu. Chỉ được cập nhật tên, gia hạn ngày kết thúc hoặc nâng tổng lượt dùng!`,
          'VOUCHER_IMMUTABLE_FIELDS_LOCKED'
        );
      }

      if (nextUsageLimit !== null && nextUsageLimit < usedCount) {
        throw new ApiError(
          400,
          `Tổng lượt dùng tối đa không được nhỏ hơn số lượt đã sử dụng (${usedCount})`,
          'INVALID_USAGE_LIMIT'
        );
      }
    }

    if (Number.isNaN(nextStartAt.getTime()) || Number.isNaN(nextEndAt.getTime()) || nextEndAt <= nextStartAt) {
      throw new ApiError(400, 'Thời hạn voucher không hợp lệ (EndAt phải sau StartAt)', 'INVALID_VOUCHER_DATES');
    }

    if (!Number.isFinite(nextDiscountValue) || nextDiscountValue <= 0) {
      throw new ApiError(400, 'Giá trị giảm giá phải lớn hơn 0', 'INVALID_DISCOUNT_VALUE');
    }
    if (nextDiscountType === 'PERCENTAGE' && nextDiscountValue > 100) {
      throw new ApiError(400, 'Mức giảm theo phần trăm không được vượt quá 100%', 'INVALID_PERCENT_RANGE');
    }

    if (nextCode !== currentCode) {
      const dup = await this.voucherRepo.findByCode(nextCode);
      if (dup && Number(dup.VoucherID ?? dup.voucher_id) !== Number(voucherId)) {
        throw new ApiError(409, `Mã voucher ${nextCode} đã tồn tại trong hệ thống`, 'VOUCHER_CODE_EXISTS');
      }
    }

    const patch = {
      VoucherName:
        payload.name !== undefined
          ? String(payload.name).trim()
          : voucher.voucher_name ?? voucher.VoucherName,
      EndAt: nextEndAt,
      UsageLimit: nextUsageLimit,
    };

    if (payload.isActive !== undefined) {
      patch.IsActive = Boolean(payload.isActive);
    }

    if (usedCount === 0) {
      patch.VoucherCode = nextCode;
      patch.VoucherScope = nextScope;
      patch.DiscountType = nextDiscountType;
      patch.DiscountValue = nextDiscountValue;
      patch.MaximumDiscountAmount = nextDiscountType === 'PERCENTAGE' ? nextMaxDiscount : null;
      patch.MinimumOrderAmount = nextMinOrder;
      patch.StartAt = nextStartAt;
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const next = await this.voucherRepo.updateVoucher(voucherId, patch, manager);
      await this.notificationRepo.createAuditLog(
        {
          actor_id: currentUser.id,
          action: 'VOUCHER_UPDATE',
          entity_type: 'Vouchers',
          entity_id: String(voucher.VoucherID ?? voucher.voucher_id),
          old_values: {
            VoucherCode: currentCode,
            VoucherName: voucher.voucher_name ?? voucher.VoucherName,
            VoucherScope: currentScope,
            DiscountValue: currentDiscountValue,
            UsageLimit: voucher.usage_limit ?? voucher.UsageLimit ?? null,
            EndAt: currentEndAt.toISOString(),
          },
          new_values: {
            VoucherCode: next?.VoucherCode ?? nextCode,
            VoucherName: next?.VoucherName ?? patch.VoucherName,
            VoucherScope: next?.VoucherScope ?? nextScope,
            DiscountValue: Number(next?.DiscountValue ?? nextDiscountValue),
            UsageLimit: next?.UsageLimit ?? nextUsageLimit,
            EndAt: nextEndAt.toISOString(),
          },
          reason: `${MANAGER_ACTOR_LABEL}${payload.reason ? `: ${payload.reason}` : `: Cập nhật voucher ${currentCode}`}`,
          ip_address: meta.ipAddress || null,
          user_agent: meta.userAgent || null,
        },
        manager
      );
      return next;
    });

    return toVoucherDTO(updated);
  }

  async listUsageHistory(query = {}) {
    if (typeof this.voucherRepo.findUsageHistory !== 'function') return [];
    return await this.voucherRepo.findUsageHistory(query);
  }

  async listAuditLogs(query = {}) {
    if (typeof this.voucherRepo.findVoucherAuditLogs !== 'function') return [];
    return await this.voucherRepo.findVoucherAuditLogs(query);
  }

  async toggleVoucherStatus(currentUser, voucherId, { isActive, reason }, meta = {}) {
    this.assertManagerOnly(currentUser);
    const voucher = await this.voucherRepo.findById(voucherId);
    if (!voucher) {
      throw new ApiError(404, 'Không tìm thấy voucher', 'VOUCHER_NOT_FOUND');
    }

    const now = new Date();
    const effectiveStatus = computeEffectiveVoucherStatus(voucher, now);
    if (isActive && effectiveStatus === 'exhausted') {
      throw new ApiError(
        400,
        'Voucher đã đạt giới hạn lượt sử dụng, không thể kích hoạt lại',
        'VOUCHER_EXHAUSTED'
      );
    }
    if (isActive && effectiveStatus === 'expired') {
      throw new ApiError(
        400,
        'Voucher đã hết hạn sử dụng, không thể kích hoạt lại',
        'VOUCHER_EXPIRED'
      );
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const next = await this.voucherRepo.updateVoucher(
        voucherId,
        { IsActive: Boolean(isActive) },
        manager
      );

      await this.notificationRepo.createAuditLog(
        {
          actor_id: currentUser.id,
          action: isActive ? 'VOUCHER_ACTIVATE' : 'VOUCHER_PAUSE',
          entity_type: 'Vouchers',
          entity_id: String(voucher.VoucherID),
          old_values: { IsActive: Boolean(voucher.IsActive) },
          new_values: { IsActive: Boolean(isActive) },
          reason: `${MANAGER_ACTOR_LABEL}${reason ? `: ${reason}` : ''}`,
          ip_address: meta.ipAddress || null,
          user_agent: meta.userAgent || null,
        },
        manager
      );

      return next;
    });

    return toVoucherDTO(updated, now);
  }

  async deleteVoucher(currentUser, voucherId, meta = {}) {
    this.assertManagerOnly(currentUser);
    const voucher = await this.voucherRepo.findById(voucherId);
    if (!voucher) {
      throw new ApiError(404, 'Không tìm thấy voucher', 'VOUCHER_NOT_FOUND');
    }

    const hasRef = await this.voucherRepo.hasOrderReference(voucherId);
    if (Number(voucher.UsedCount ?? 0) > 0 || hasRef) {
      throw new ApiError(
        409,
        'Voucher đã phát sinh lượt sử dụng hoặc đơn hàng tham chiếu, không thể xóa vật lý. Vui lòng tạm dừng voucher.',
        'VOUCHER_IN_USE'
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await this.voucherRepo.deleteVoucher(voucherId, manager);
      await this.notificationRepo.createAuditLog(
        {
          actor_id: currentUser.id,
          action: 'VOUCHER_DELETE',
          entity_type: 'Vouchers',
          entity_id: String(voucher.VoucherID),
          old_values: {
            VoucherCode: voucher.VoucherCode,
            VoucherName: voucher.VoucherName,
            UsedCount: Number(voucher.UsedCount ?? 0),
          },
          new_values: null,
          reason: `${MANAGER_ACTOR_LABEL}: Xóa voucher chưa sử dụng ${voucher.VoucherCode}`,
          ip_address: meta.ipAddress || null,
          user_agent: meta.userAgent || null,
        },
        manager
      );
    });

    return { deleted: true, id: Number(voucher.VoucherID), code: voucher.VoucherCode };
  }

  async validateVoucherConditions({ code, subtotal, scope = 'shop', customerId, manager = null }) {
    const requestedScope = String(scope || 'shop').trim().toLowerCase();
    if (!['shop', 'service', 'all'].includes(requestedScope)) {
      throw new ApiError(
        400,
        'Phạm vi áp dụng voucher không hợp lệ (chỉ hỗ trợ shop hoặc service)',
        'VOUCHER_SCOPE_NOT_SUPPORTED'
      );
    }

    const normalizedCode = String(code || '').trim().toUpperCase();
    const voucher = await this.voucherRepo.findByCode(normalizedCode, manager);
    if (!voucher) {
      throw new ApiError(404, 'Mã voucher không tồn tại hoặc không hợp lệ', 'VOUCHER_NOT_FOUND');
    }

    const voucherScope = String(
      voucher.voucher_scope ?? voucher.VoucherScope ?? voucher.applicableScope ?? 'SHOP'
    ).trim().toUpperCase();
    if (requestedScope === 'shop' && voucherScope !== 'ALL' && voucherScope !== 'SHOP') {
      throw new ApiError(
        400,
        'Mã voucher này chỉ áp dụng cho dịch vụ phòng khám, không áp dụng cho đơn hàng Shop',
        'VOUCHER_SCOPE_NOT_SUPPORTED'
      );
    }
    if (requestedScope === 'service' && voucherScope !== 'ALL' && voucherScope !== 'SERVICE') {
      throw new ApiError(
        400,
        'Voucher này chỉ áp dụng cho đơn hàng Shop, không áp dụng cho dịch vụ phòng khám',
        'VOUCHER_SCOPE_NOT_SUPPORTED'
      );
    }

    // Voucher bồi thường nghỉ đột xuất (is_emergency_comp = 1) khóa đích danh theo ví khách hàng
    const resolvedVoucherId = Number(voucher.voucher_id ?? voucher.VoucherID);
    if (Boolean(voucher.is_emergency_comp)) {
      if (!customerId) {
        throw new ApiError(
          403,
          'Mã voucher bồi thường này chỉ áp dụng cho khách hàng được cấp (cần nhập SĐT khách hàng)',
          'VOUCHER_OWNER_MISMATCH'
        );
      }
      if (typeof this.voucherRepo.findCustomerOwnedVoucher === 'function') {
        const owned = await this.voucherRepo.findCustomerOwnedVoucher(resolvedVoucherId, customerId, manager);
        if (!owned) {
          throw new ApiError(
            403,
            'Mã voucher bồi thường này chỉ áp dụng cho khách hàng được cấp',
            'VOUCHER_OWNER_MISMATCH'
          );
        }
      }
    }

    const now = new Date();
    const startAt = new Date(voucher.start_at ?? voucher.StartAt);
    const endAt = new Date(voucher.end_at ?? voucher.EndAt);
    const isActive = voucher.is_active !== undefined ? Boolean(voucher.is_active) : Boolean(voucher.IsActive);
    const usageLimit = voucher.usage_limit !== null && voucher.usage_limit !== undefined ? Number(voucher.usage_limit) : voucher.UsageLimit !== null && voucher.UsageLimit !== undefined ? Number(voucher.UsageLimit) : null;
    const usedCount = Number(voucher.used_count ?? voucher.UsedCount ?? 0);
    const minOrder = Number(voucher.min_order_amount ?? voucher.MinimumOrderAmount ?? 0);

    if (!isActive) {
      throw new ApiError(400, 'Voucher đang tạm dừng áp dụng', 'VOUCHER_PAUSED');
    }
    if (now < startAt) {
      throw new ApiError(400, 'Voucher chưa đến thời gian hiệu lực', 'VOUCHER_NOT_STARTED');
    }
    if (now > endAt) {
      throw new ApiError(400, 'Voucher đã hết hạn sử dụng', 'VOUCHER_EXPIRED');
    }
    if (usageLimit !== null && usedCount >= usageLimit) {
      throw new ApiError(400, 'Voucher đã hết lượt sử dụng', 'VOUCHER_EXHAUSTED');
    }

    const safeSubtotal = Number(subtotal ?? 0);
    if (safeSubtotal < minOrder) {
      throw new ApiError(
        400,
        `Đơn hàng chưa đạt giá trị tối thiểu ${minOrder.toLocaleString('vi-VN')}đ`,
        'VOUCHER_MIN_ORDER_NOT_MET'
      );
    }

    if (customerId && typeof this.voucherRepo.findActiveUsageByCustomer === 'function') {
      const existingUsage = await this.voucherRepo.findActiveUsageByCustomer(
        resolvedVoucherId,
        customerId,
        manager
      );
      if (existingUsage) {
        throw new ApiError(
          409,
          'Bạn đã sử dụng mã voucher này cho một đơn hàng trước đó',
          'VOUCHER_ALREADY_USED_BY_CUSTOMER'
        );
      }
    }

    const discountAmount = this.computeDiscountAmount(voucher, safeSubtotal);
    return { voucher, discountAmount };
  }

  async validateVoucherForCustomer(currentUser, payload) {
    const dbRole = this.assertCustomerOrReceptionist(currentUser);
    let customerId = null;

    if (dbRole === DB_ROLES.CUSTOMER) {
      const customer = await this.voucherRepo.resolveCustomerByUserId(currentUser.id);
      if (!customer) {
        throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
      }
      customerId = Number(customer.customer_id ?? customer.CustomerID);
    } else if (
      payload.customerPhone &&
      typeof this.voucherRepo.resolveCustomerByPhone === 'function'
    ) {
      const customer = await this.voucherRepo.resolveCustomerByPhone(payload.customerPhone);
      customerId = customer ? Number(customer.customer_id ?? customer.CustomerID) : null;
    }

    const { voucher, discountAmount } = await this.validateVoucherConditions({
      code: payload.code,
      subtotal: payload.subtotal,
      scope: payload.scope || 'shop',
      customerId,
    });

    return {
      valid: true,
      voucher: toVoucherDTO(voucher),
      discountAmount,
    };
  }

  async applyVoucherToOrder(currentUser, payload, meta = {}) {
    this.assertCustomerOnly(currentUser);

    return await this.dataSource.transaction(async (manager) => {
      const customer = await this.voucherRepo.resolveCustomerByUserId(currentUser.id, manager);
      if (!customer) {
        throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
      }

      const order = await this.voucherRepo.findOrderById(payload.orderId, manager);
      if (!order) {
        throw new ApiError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (Number(order.CustomerID) !== Number(customer.CustomerID)) {
        throw new ApiError(403, 'Bạn không có quyền áp dụng voucher cho đơn hàng này', 'ORDER_FORBIDDEN');
      }
      if (order.VoucherID) {
        throw new ApiError(409, 'Đơn hàng này đã áp dụng voucher trước đó', 'ORDER_ALREADY_HAS_VOUCHER');
      }

      const orderSubtotal = Number(order.SubtotalAmount ?? payload.subtotal ?? 0);
      const { voucher, discountAmount } = await this.validateVoucherConditions({
        code: payload.code,
        subtotal: orderSubtotal,
        scope: payload.scope || 'shop',
        customerId: Number(customer.CustomerID),
        manager,
      });

      const incremented = await this.voucherRepo.incrementUsedCountAtomically(
        voucher.VoucherID,
        manager
      );
      if (!incremented) {
        throw new ApiError(
          409,
          'Voucher vừa hết lượt sử dụng hoặc đã bị tạm dừng',
          'VOUCHER_EXHAUSTED'
        );
      }

      const history = await this.voucherRepo.createUsageHistory(
        {
          VoucherID: Number(voucher.VoucherID),
          CustomerID: Number(customer.CustomerID),
          OrderID: Number(order.OrderID),
          DiscountAmount: discountAmount,
          UsageStatus: 'Used',
        },
        manager
      );

      const shippingFee = Number(order.ShippingFee ?? 0);
      const totalAmount = Math.max(0, orderSubtotal - discountAmount + shippingFee);

      await this.voucherRepo.updateOrderVoucherTotals(
        order.OrderID,
        {
          voucherId: voucher.VoucherID,
          discountAmount,
          totalAmount,
        },
        manager
      );

      await this.notificationRepo.createAuditLog(
        {
          actor_id: currentUser.id,
          action: 'VOUCHER_APPLY',
          entity_type: 'VoucherUsageHistory',
          entity_id: String(history.VoucherUsageHistoryID),
          old_values: { VoucherID: null, DiscountAmount: 0, TotalAmount: Number(order.TotalAmount) },
          new_values: {
            VoucherID: Number(voucher.VoucherID),
            VoucherCode: voucher.VoucherCode,
            OrderID: Number(order.OrderID),
            DiscountAmount: discountAmount,
            TotalAmount: totalAmount,
          },
          reason: `Khách hàng áp dụng voucher ${voucher.VoucherCode} cho đơn ${order.OrderCode}`,
          ip_address: meta.ipAddress || null,
          user_agent: meta.userAgent || null,
        },
        manager
      );

      return {
        applied: true,
        usage: toVoucherUsageDTO(history),
        discountAmount,
        totalAmount,
      };
    });
  }

  async revertVoucherForOrder(currentUser, orderId, reason = '', meta = {}) {
    const dbRole = this.resolveDbRole(currentUser);
    if (dbRole !== DB_ROLES.CUSTOMER && dbRole !== DB_ROLES.MANAGER) {
      throw new ApiError(
        403,
        'Chỉ Khách hàng sở hữu đơn hoặc Quản lý mới được hoàn tác voucher',
        'VOUCHER_REVERT_FORBIDDEN'
      );
    }

    return await this.dataSource.transaction(async (manager) => {
      const order = await this.voucherRepo.findOrderById(orderId, manager);
      if (!order) {
        throw new ApiError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }

      if (dbRole === DB_ROLES.CUSTOMER) {
        const customer = await this.voucherRepo.resolveCustomerByUserId(currentUser.id, manager);
        if (!customer || Number(order.CustomerID) !== Number(customer.CustomerID)) {
          throw new ApiError(403, 'Bạn không có quyền hoàn tác voucher của đơn hàng này', 'ORDER_FORBIDDEN');
        }
      }

      const history = await this.voucherRepo.findUsageByOrderId(orderId, manager);
      if (!history || history.UsageStatus !== 'Used') {
        throw new ApiError(404, 'Đơn hàng không có lịch sử voucher đang hiệu lực để hoàn tác', 'VOUCHER_USAGE_NOT_FOUND');
      }

      const reverted = await this.voucherRepo.markUsageReverted(
        history.VoucherUsageHistoryID,
        manager
      );
      await this.voucherRepo.decrementUsedCount(history.VoucherID, manager);

      const actorPrefix = dbRole === DB_ROLES.MANAGER ? `${MANAGER_ACTOR_LABEL}: ` : '';
      await this.notificationRepo.createAuditLog(
        {
          actor_id: currentUser.id,
          action: 'VOUCHER_REVERT',
          entity_type: 'VoucherUsageHistory',
          entity_id: String(history.VoucherUsageHistoryID),
          old_values: { UsageStatus: 'Used' },
          new_values: { UsageStatus: 'Reverted' },
          reason: `${actorPrefix}Hoàn tác voucher đơn ${order.OrderCode}${reason ? ` - ${reason}` : ''}`,
          ip_address: meta.ipAddress || null,
          user_agent: meta.userAgent || null,
        },
        manager
      );

      return {
        reverted: true,
        usage: toVoucherUsageDTO(reverted),
      };
    });
  }

  async redeemVoucherForAppointment({ code, subtotal, customerId, manager }) {
    const normalizedCode = String(code || '').trim().toUpperCase();
    if (!normalizedCode) {
      return { voucherId: null, userVoucherId: null, discountAmount: 0 };
    }

    const { voucher, discountAmount } = await this.validateVoucherConditions({
      code: normalizedCode,
      subtotal,
      scope: 'service',
      customerId,
      manager,
    });

    const voucherId = Number(voucher.voucher_id ?? voucher.VoucherID);
    const incremented = await this.voucherRepo.incrementUsedCountAtomically(voucherId, manager);
    if (!incremented) {
      throw new ApiError(
        409,
        'Voucher vừa hết lượt sử dụng hoặc đã bị tạm dừng',
        'VOUCHER_EXHAUSTED'
      );
    }

    let userVoucherId = null;
    if (customerId && manager && typeof manager.query === 'function') {
      const existingUv = await manager.query(
        `SELECT TOP 1 user_voucher_id, voucher_status
         FROM dbo.user_vouchers
         WHERE customer_id = CAST(@0 AS BIGINT) AND voucher_id = CAST(@1 AS BIGINT)`,
        [Number(customerId), voucherId]
      );
      if (existingUv?.length > 0) {
        if (String(existingUv[0].voucher_status || '').toUpperCase() === 'USED') {
          throw new ApiError(
            409,
            'Bạn đã sử dụng mã voucher này cho một lịch hẹn/đơn hàng trước đó',
            'VOUCHER_ALREADY_USED_BY_CUSTOMER'
          );
        }
        userVoucherId = Number(existingUv[0].user_voucher_id);
        await manager.query(
          `UPDATE dbo.user_vouchers
           SET voucher_status = N'USED', used_at = SYSDATETIME()
           WHERE user_voucher_id = CAST(@0 AS BIGINT)`,
          [userVoucherId]
        );
      } else {
        const insertedUv = await manager.query(
          `INSERT INTO dbo.user_vouchers (customer_id, voucher_id, voucher_status, used_at)
           OUTPUT INSERTED.user_voucher_id
           VALUES (CAST(@0 AS BIGINT), CAST(@1 AS BIGINT), N'USED', SYSDATETIME())`,
          [Number(customerId), voucherId]
        );
        userVoucherId = insertedUv?.[0] ? Number(insertedUv[0].user_voucher_id) : null;
      }
    }

    return { voucherId, userVoucherId, discountAmount };
  }
}

const defaultVoucherService = new VoucherService();
export { defaultVoucherService, VoucherService };
export default defaultVoucherService;

