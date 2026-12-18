import publicDoctorRepository from '../repositories/public_doctor.repository.js';
import ApiError from '../utils/ApiError.js';

export const getPublicDoctors = async (query = {}) => {
  return await publicDoctorRepository.findPublicDoctors({
    page: query.page,
    limit: query.limit,
    role: query.role,
    type: query.type,
    search: query.search,
    min_rating: query.min_rating,
    after_id: query.after_id,
  });
};

export const getPublicDoctorById = async (idOrCode) => {
  const doctor = await publicDoctorRepository.findPublicDoctorById(idOrCode);
  if (!doctor) {
    throw new ApiError(404, 'Không tìm thấy thông tin bác sĩ / chuyên viên', 'DOCTOR_NOT_FOUND');
  }
  return doctor;
};

export const getPublicPublishedReviews = async (query = {}) => {
  return await publicDoctorRepository.findPublicPublishedReviews({
    limit: query.limit,
  });
};

export default {
  getPublicDoctors,
  getPublicDoctorById,
  getPublicPublishedReviews,
};
