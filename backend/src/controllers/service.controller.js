import serviceService from '../services/service.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';

/**
 * [SVC-01] Lấy danh sách dịch vụ (khách hàng & admin)
 */
const getServices = asyncHandler(async (req, res) => {
  const { items, page, limit, totalItems } = await serviceService.getServices(req.query);
  return paginatedResponse(res, items, page, limit, totalItems, 'Lấy danh sách dịch vụ thành công');
});

/**
 * [SVC-01] Xem chi tiết dịch vụ
 */
const getServiceById = asyncHandler(async (req, res) => {
  const result = await serviceService.getServiceById(req.params.id);
  return successResponse(res, result, 'Lấy thông tin dịch vụ thành công');
});

/**
 * [SVC-01] Admin: Tạo mới dịch vụ
 */
const createService = asyncHandler(async (req, res) => {
  const result = await serviceService.createService(req.body, req.user?.id || null);
  return successResponse(res, result, 'Tạo dịch vụ mới thành công', 201);
});

/**
 * [SVC-01] Admin: Cập nhật thông tin dịch vụ
 */
const updateService = asyncHandler(async (req, res) => {
  const result = await serviceService.updateService(req.params.id, req.body, req.user?.id || null);
  return successResponse(res, result, 'Cập nhật dịch vụ thành công');
});

/**
 * [SVC-01] Admin: Cập nhật trạng thái dịch vụ
 */
const updateServiceStatus = asyncHandler(async (req, res) => {
  const result = await serviceService.updateServiceStatus(req.params.id, req.body, req.user?.id || null);
  return successResponse(res, result, 'Cập nhật trạng thái dịch vụ thành công');
});

/**
 * [SVC-01] Admin: Điều chỉnh giá hàng loạt theo % (atomic transaction)
 */
const bulkAdjustPrices = asyncHandler(async (req, res) => {
  const result = await serviceService.bulkAdjustPrices(req.body, req.user?.id || null);
  return successResponse(
    res,
    result,
    `Đã điều chỉnh giá hàng loạt ${req.body.percent > 0 ? '+' : ''}${req.body.percent}% cho ${result.affectedServices} dịch vụ thành công`
  );
});

/**
 * [SVC-01] Admin: Xóa dịch vụ
 */
const deleteService = asyncHandler(async (req, res) => {
  const reason = req.body?.reason || req.query?.reason || null;
  const result = await serviceService.deleteService(req.params.id, req.user?.id || null, reason);
  return successResponse(res, result, 'Xóa dịch vụ thành công');
});

const getWeightTiers = asyncHandler(async (req, res) => {
  const items = await serviceService.getWeightTiers(req.query);
  return successResponse(res, items, 'Lấy danh sách hạng cân thành công');
});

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
