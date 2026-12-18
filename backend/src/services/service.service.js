import serviceRepository from '../repositories/service.repository.js';
import adminRepository from '../repositories/admin.repository.js';
import { AppDataSource } from '../config/data-source.js';
import ApiError from '../utils/ApiError.js';

const safeWriteServiceAuditLog = async ({
  actorUserId = null,
  actionType,
  entityId,
  oldValues = null,
  newValues = null,
  reason = null,
}) => {
  if (!AppDataSource?.isInitialized) return;
  try {
    await adminRepository.insertAuditLog({
      actorUserId,
      actorRole: 'AD',
      auditGroup: 'HR_ADMIN',
      actionType,
      entityName: 'dbo.services',
      entityId: String(entityId),
      oldValues,
      newValues,
      reason,
    });
  } catch {
    // Không làm gián đoạn phản hồi nếu ghi audit phụ gặp lỗi trong môi trường mock
  }
};

/**
 * Chuẩn hóa payload đầu vào khớp với schema AnimoraDB
 */
const normalizePayload = (payload) => {
  const data = { ...payload };

  if (data.duration_minutes !== undefined && data.duration_min === undefined) {
    data.duration_min = data.duration_minutes;
    delete data.duration_minutes;
  }

  if (data.allow_pay_later !== undefined && data.allow_postpay === undefined) {
    data.allow_postpay = data.allow_pay_later;
    delete data.allow_pay_later;
  }

  if (data.cancellation_policy !== undefined && data.cancel_policy === undefined) {
    data.cancel_policy = data.cancellation_policy;
    delete data.cancellation_policy;
  }

  if (data.thumbnailUrl !== undefined && data.thumbnail_url === undefined) {
    data.thumbnail_url = data.thumbnailUrl;
    delete data.thumbnailUrl;
  }

  if (data.status !== undefined && data.is_active === undefined) {
    data.is_active = data.status === 'active';
    delete data.status;
  }

  return data;
};

/**
 * Định dạng dữ liệu trả về cho FE (bao gồm cả aliases thuận tiện)
 */
const formatService = (service) => {
  if (!service) return null;
  const durationMin =
    service.duration_minutes ?? service.duration_min ?? service.EstimatedDurationMinutes ?? 60;
  const isActive = service.is_active !== undefined ? Boolean(service.is_active) : Boolean(service.IsActive);
  const freeCancelHours = service.free_cancel_hours ?? 24;
  const lateThresholdHours = service.late_threshold_hours ?? 3;
  const lateFeePercent = service.late_fee_percent ?? 50;

  return {
    ...service,
    id: service.id ?? service.ServiceID,
    name: service.name ?? service.ServiceName,
    price: Number(service.price ?? service.BasePrice ?? 0),
    duration_min: durationMin,
    duration_minutes: durationMin,
    allow_postpay: Boolean(service.allow_postpay),
    allow_pay_later: Boolean(service.allow_postpay),
    free_cancel_hours: freeCancelHours,
    late_threshold_hours: lateThresholdHours,
    late_fee_percent: lateFeePercent,
    cancellation_policy: service.cancel_policy ?? null,
    is_active: isActive,
    status: isActive ? 'active' : 'inactive',
  };
};

/**
 * [SVC-01] Lấy danh sách dịch vụ phân trang
 */
const getServices = async (queryParams) => {
  const page = parseInt(queryParams.page, 10) || 1;
  const limit = parseInt(queryParams.limit, 10) || 10;
  const search = queryParams.search || '';
  const category = queryParams.category || queryParams.serviceCategoryId || null;
  const service_kind = queryParams.service_kind || null;

  let is_active = undefined;
  let include_inactive = false;
  if (queryParams.include_inactive === 'true' || queryParams.include_inactive === true || queryParams.is_active === 'all') {
    include_inactive = true;
  } else if (queryParams.is_active !== undefined) {
    is_active = queryParams.is_active === 'true' || queryParams.is_active === true;
  } else if (queryParams.status !== undefined) {
    is_active = queryParams.status === 'active';
  }

  const repoParams = {
    page,
    limit,
    search,
    category,
    service_kind,
    is_active,
  };
  if (include_inactive) {
    repoParams.include_inactive = true;
  }
  if (queryParams.species_id !== undefined && queryParams.species_id !== null && queryParams.species_id !== '') {
    repoParams.species_id = Number(queryParams.species_id);
  }
  if (queryParams.service_category_id !== undefined && queryParams.service_category_id !== null && queryParams.service_category_id !== '') {
    repoParams.service_category_id = Number(queryParams.service_category_id);
  }

  const { items, totalItems } = await serviceRepository.findServicesPaginated(repoParams);

  return {
    items: items.map(formatService),
    page,
    limit,
    totalItems,
  };
};

/**
 * [SVC-01] Xem chi tiết một dịch vụ
 */
const getServiceById = async (serviceId) => {
  const service = await serviceRepository.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Không tìm thấy thông tin dịch vụ', 'SERVICE_NOT_FOUND');
  }

  return formatService(service);
};

/**
 * [SVC-01] Admin: Tạo mới dịch vụ
 */
const createService = async (payload, actorUserId = null) => {
  const cleanData = normalizePayload(payload);
  const auditReason = cleanData.reason;
  delete cleanData.reason;

  const existingService = await serviceRepository.findByName(cleanData.name);
  if (existingService) {
    throw new ApiError(409, 'Tên dịch vụ này đã tồn tại trong hệ thống', 'SERVICE_NAME_EXISTS');
  }

  const freeCancel = cleanData.free_cancel_hours !== undefined ? cleanData.free_cancel_hours : 24;
  const lateThreshold =
    cleanData.late_threshold_hours !== undefined ? cleanData.late_threshold_hours : 3;

  if (lateThreshold > freeCancel) {
    throw new ApiError(
      400,
      'Ngưỡng hủy trễ (late_threshold_hours) không được lớn hơn thời gian hủy miễn phí (free_cancel_hours)',
      'INVALID_CANCEL_POLICY'
    );
  }

  const created = await serviceRepository.createService({
    ...cleanData,
    service_kind: cleanData.service_kind || 'care',
    is_active: cleanData.is_active !== undefined ? cleanData.is_active : true,
    ...(actorUserId ? { updated_by_user_id: actorUserId } : {}),
  });

  const formatted = formatService(created);
  await safeWriteServiceAuditLog({
    actorUserId,
    actionType: 'CREATE_SERVICE',
    entityId: formatted?.id ?? created?.service_id ?? 0,
    oldValues: null,
    newValues: {
      name: formatted?.name,
      service_kind: formatted?.service_kind,
      is_weight_based: Boolean(formatted?.is_weight_based),
      duration_minutes: formatted?.duration_minutes,
      price_count: Array.isArray(formatted?.prices) ? formatted.prices.length : 0,
      min_price: formatted?.price ?? 0,
    },
    reason: auditReason || `Admin tạo mới dịch vụ "${formatted?.name}"`,
  });

  return formatted;
};

/**
 * [SVC-01] Admin: Cập nhật thông tin dịch vụ
 */
const updateService = async (serviceId, payload, actorUserId = null) => {
  const service = await serviceRepository.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Không tìm thấy dịch vụ cần cập nhật', 'SERVICE_NOT_FOUND');
  }

  const cleanData = normalizePayload(payload);
  const auditReason = cleanData.reason;
  delete cleanData.reason;

  if (cleanData.name && cleanData.name.trim() !== service.name) {
    const existing = await serviceRepository.findByName(cleanData.name);
    if (existing && Number(existing.id) !== Number(serviceId)) {
      throw new ApiError(409, 'Tên dịch vụ này đã tồn tại trong hệ thống', 'SERVICE_NAME_EXISTS');
    }
  }

  const freeCancel =
    cleanData.free_cancel_hours !== undefined
      ? cleanData.free_cancel_hours
      : service.free_cancel_hours ?? 24;
  const lateThreshold =
    cleanData.late_threshold_hours !== undefined
      ? cleanData.late_threshold_hours
      : service.late_threshold_hours ?? 3;

  if (lateThreshold > freeCancel) {
    throw new ApiError(
      400,
      'Ngưỡng hủy trễ không được lớn hơn thời gian hủy miễn phí',
      'INVALID_CANCEL_POLICY'
    );
  }

  if (cleanData.is_active === false && service.is_active !== false && typeof serviceRepository.countActiveServices === 'function') {
    const activeCount = await serviceRepository.countActiveServices();
    if (activeCount <= 1) {
      throw new ApiError(
        400,
        'Hệ thống bắt buộc duy trì tối thiểu 1 dịch vụ đang mở hoạt động.',
        'LAST_ACTIVE_SERVICE'
      );
    }
  }

  const updated = await serviceRepository.updateService(serviceId, {
    ...cleanData,
    ...(actorUserId ? { updated_by_user_id: actorUserId } : {}),
  });
  const formatted = formatService(updated);

  await safeWriteServiceAuditLog({
    actorUserId,
    actionType: 'UPDATE_SERVICE',
    entityId: serviceId,
    oldValues: {
      name: service.name,
      is_weight_based: Boolean(service.is_weight_based),
      duration_minutes: service.duration_minutes ?? service.duration_min,
      price: Number(service.price ?? 0),
      is_active: Boolean(service.is_active),
    },
    newValues: {
      name: formatted?.name,
      is_weight_based: Boolean(formatted?.is_weight_based),
      duration_minutes: formatted?.duration_minutes,
      price: Number(formatted?.price ?? 0),
      price_count: Array.isArray(formatted?.prices) ? formatted.prices.length : 0,
      is_active: Boolean(formatted?.is_active),
    },
    reason: auditReason || `Admin cập nhật bảng giá / thông tin dịch vụ "${formatted?.name}"`,
  });

  return formatted;
};

/**
 * [SVC-01] Admin: Cập nhật trạng thái dịch vụ
 */
const updateServiceStatus = async (serviceId, statusPayload, actorUserId = null) => {
  const service = await serviceRepository.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Không tìm thấy dịch vụ', 'SERVICE_NOT_FOUND');
  }

  let is_active = service.is_active;
  let auditReason = null;
  if (typeof statusPayload === 'boolean') {
    is_active = statusPayload;
  } else if (typeof statusPayload === 'object' && statusPayload !== null) {
    if (statusPayload.is_active !== undefined) {
      is_active = !!statusPayload.is_active;
    } else if (statusPayload.status !== undefined) {
      is_active = statusPayload.status === 'active';
    }
    if (statusPayload.reason) {
      auditReason = String(statusPayload.reason).trim();
    }
  } else if (typeof statusPayload === 'string') {
    is_active = statusPayload === 'active';
  }

  if (!is_active && service.is_active !== false && typeof serviceRepository.countActiveServices === 'function') {
    const activeCount = await serviceRepository.countActiveServices();
    if (activeCount <= 1) {
      throw new ApiError(
        400,
        'Không thể tạm ngưng dịch vụ cuối cùng đang mở — hệ thống cần tối thiểu 1 dịch vụ hoạt động.',
        'LAST_ACTIVE_SERVICE'
      );
    }
  }

  const updated = await serviceRepository.updateService(serviceId, {
    is_active,
    ...(actorUserId ? { updated_by_user_id: actorUserId } : {}),
  });
  const formatted = formatService(updated);

  await safeWriteServiceAuditLog({
    actorUserId,
    actionType: 'UPDATE_SERVICE_STATUS',
    entityId: serviceId,
    oldValues: { is_active: Boolean(service.is_active) },
    newValues: { is_active: Boolean(is_active) },
    reason: auditReason || (is_active ? `Admin mở lại dịch vụ "${service.name}"` : `Admin tạm ngưng dịch vụ "${service.name}"`),
  });

  return formatted;
};

/**
 * [SVC-01] Admin: Điều chỉnh giá hàng loạt theo % (bảo toàn 4 loài × 13 hạng cân, sàn 50.000đ, làm tròn 10.000đ)
 */
const bulkAdjustPrices = async ({ scope = 'all', percent, reason }, actorUserId = null) => {
  const numPct = Number(percent);
  if (!Number.isFinite(numPct) || numPct < -50 || numPct > 100 || numPct === 0) {
    throw new ApiError(400, 'Mức điều chỉnh % phải nằm trong khoảng -50% đến +100% và khác 0', 'INVALID_BULK_PERCENT');
  }

  const result = await serviceRepository.bulkAdjustPrices({
    scope,
    percent: numPct,
    updatedByUserId: actorUserId,
  });

  await safeWriteServiceAuditLog({
    actorUserId,
    actionType: 'BULK_ADJUST_SERVICE_PRICE',
    entityId: `BULK:${String(scope).toUpperCase()}`,
    oldValues: { scope },
    newValues: {
      scope,
      percent: numPct,
      affected_services: result.affectedServices,
      affected_price_rows: result.affectedPriceRows,
    },
    reason: String(reason || '').trim() || `Admin điều chỉnh giá hàng loạt ${numPct > 0 ? '+' : ''}${numPct}%`,
  });

  return result;
};

/**
 * [SVC-01] Admin: Xóa vật lý dịch vụ khi chưa có lịch hẹn (chặn nếu đã có appointment_items)
 */
const deleteService = async (serviceId, actorUserId = null, reason = null) => {
  const service = await serviceRepository.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Không tìm thấy dịch vụ', 'SERVICE_NOT_FOUND');
  }

  if (typeof serviceRepository.countAppointmentReferences === 'function') {
    const refCount = await serviceRepository.countAppointmentReferences(serviceId);
    if (refCount > 0) {
      throw new ApiError(
        409,
        `Không thể xóa dịch vụ đang có ${refCount} lượt lịch hẹn liên kết. Vui lòng tạm ngưng hoạt động thay vì xóa.`,
        'SERVICE_IN_USE'
      );
    }
  }

  if (service.is_active !== false && typeof serviceRepository.countActiveServices === 'function') {
    const activeCount = await serviceRepository.countActiveServices();
    if (activeCount <= 1) {
      throw new ApiError(
        400,
        'Không thể xóa dịch vụ cuối cùng đang mở hoạt động trong hệ thống.',
        'LAST_ACTIVE_SERVICE'
      );
    }
  }

  await serviceRepository.deleteService(serviceId);

  await safeWriteServiceAuditLog({
    actorUserId,
    actionType: 'DELETE_SERVICE',
    entityId: serviceId,
    oldValues: {
      service_id: Number(serviceId),
      name: service.name,
      service_kind: service.service_kind,
    },
    newValues: { deleted: true },
    reason: reason ? String(reason).trim() : `Admin xóa dịch vụ chưa phát sinh lịch hẹn "${service.name}"`,
  });

  return { deleted: true, serviceId };
};

const getWeightTiers = async (queryParams = {}) => {
  return await serviceRepository.findWeightTiers({
    species_id: queryParams.species_id ? Number(queryParams.species_id) : null,
    species_code: queryParams.species_code || null,
  });
};

export {
  getServices,
  getServiceById,
  getWeightTiers,
  createService,
  updateService,
  updateServiceStatus,
  bulkAdjustPrices,
  deleteService,
};
export default {
  getServices,
  getServiceById,
  getWeightTiers,
  createService,
  updateService,
  updateServiceStatus,
  bulkAdjustPrices,
  deleteService,
};
