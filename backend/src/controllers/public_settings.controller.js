import asyncHandler from '../utils/asyncHandler.js';
import { successResponse } from '../utils/apiResponse.js';
import publicSettingsService from '../services/public_settings.service.js';

export const getPublicSettings = asyncHandler(async (req, res) => {
  const data = await publicSettingsService.getPublicSettings();
  return successResponse(res, data, 'Lấy cấu hình hệ thống công khai thành công');
});

export const getPublicHolidays = asyncHandler(async (req, res) => {
  const data = await publicSettingsService.getPublicHolidays(req.query);
  return successResponse(res, data, 'Lấy danh sách ngày nghỉ lễ thành công');
});

export default {
  getPublicSettings,
  getPublicHolidays,
};
