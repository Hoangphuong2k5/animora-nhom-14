import asyncHandler from '../utils/asyncHandler.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';
import publicDoctorService from '../services/public_doctor.service.js';

export const getPublicDoctors = asyncHandler(async (req, res) => {
  const { items, page, limit, totalItems } = await publicDoctorService.getPublicDoctors(req.query);
  return paginatedResponse(
    res,
    items,
    page,
    limit,
    totalItems,
    'Lấy danh sách bác sĩ & chuyên viên thành công'
  );
});

export const getPublicDoctorById = asyncHandler(async (req, res) => {
  const data = await publicDoctorService.getPublicDoctorById(req.params.id);
  return successResponse(res, data, 'Lấy thông tin bác sĩ & chuyên viên thành công');
});

export const getPublicPublishedReviews = asyncHandler(async (req, res) => {
  const data = await publicDoctorService.getPublicPublishedReviews(req.query);
  return successResponse(res, data, 'Lấy danh sách đánh giá khách hàng thành công');
});

export default {
  getPublicDoctors,
  getPublicDoctorById,
  getPublicPublishedReviews,
};
