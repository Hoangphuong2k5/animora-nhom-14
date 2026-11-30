// Author: ToanNgoDev & Animora Team (Group 14)
import userService from '../services/user.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';

/**
 * [ACC-04] Lấy thông tin cá nhân của người dùng đang đăng nhập
 * 
 * 📌 CHỖ NÀY LÀM GÌ:
 *    Truy xuất toàn bộ thông tin hồ sơ của tài khoản đang đăng nhập (bao gồm bảng users,
 *    thông tin mở rộng theo vai trò: customers, staff_profiles, suppliers).
 * 
 * 📌 CHỖ NÀO LẤY CÁI GÌ:
 *    - req.user: Lấy userId từ JWT token đã được verify qua middleware auth.
 * 
 * 📌 XỬ LÍ TIẾP THEO RA SAO:
 *    - Gọi userService.getProfile(userId).
 *    - Trả về successResponse kèm thông tin đầy đủ của người dùng (200 OK).
 */
const getProfile = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user.user_id;
  const result = await userService.getProfile(userId);
  return successResponse(res, result, 'Lấy thông tin cá nhân thành công');
});

/**
 * [ACC-04] Cập nhật thông tin cá nhân (Profile)
 * 
 * 📌 CHỖ NÀY LÀM GÌ:
 *    Cập nhật các thông tin cơ bản của người dùng (Họ tên, SĐT, Avatar) và
 *    thông tin hồ sơ khách hàng (Ngày sinh, Giới tính, Địa chỉ mặc định).
 * 
 * 📌 CHỖ NÀO LẤY CÁI GÌ:
 *    - req.user: Lấy userId người đang đăng nhập.
 *    - req.body: Nhận { fullName, phone, avatar, dateOfBirth, gender, defaultAddress } đã qua Joi validate.
 * 
 * 📌 XỬ LÍ TIẾP THEO RA SAO:
 *    - Gọi userService.updateProfile(userId, req.body).
 *    - Trả về successResponse kèm profile mới nhất sau khi cập nhật.
 */
const updateProfile = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user.user_id;
  const result = await userService.updateProfile(userId, req.body);
  return successResponse(res, result, 'Cập nhật thông tin cá nhân thành công');
});

/**
 * [ACC-05] Lấy danh sách địa chỉ giao hàng của khách
 * 
 * 📌 CHỖ NÀY LÀM GÌ:
 *    Lấy toàn bộ các địa chỉ nhận hàng hợp lệ (is_active = 1) trong sổ địa chỉ của khách,
 *    ưu tiên hiển thị địa chỉ mặc định lên đầu danh sách.
 * 
 * 📌 CHỖ NÀO LẤY CÁI GÌ:
 *    - req.user: Lấy userId của khách hàng.
 * 
 * 📌 XỬ LÍ TIẾP THEO RA SAO:
 *    - Gọi userService.getUserAddresses(userId).
 *    - Trả về mảng danh sách địa chỉ.
 */
const getAddresses = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user.user_id;
  const result = await userService.getUserAddresses(userId);
  return successResponse(res, result, 'Lấy danh sách địa chỉ thành công');
});

/**
 * [ACC-05] Lấy chi tiết một địa chỉ giao hàng
 * 
 * 📌 CHỖ NÀY LÀM GÌ:
 *    Lấy thông tin chi tiết một địa chỉ nhận hàng theo ID, đảm bảo khách hàng chỉ xem được địa chỉ của chính mình.
 * 
 * 📌 CHỖ NÀO LẤY CÁI GÌ:
 *    - req.user: Lấy userId để kiểm tra quyền sở hữu.
 *    - req.params.id: Lấy addressId.
 * 
 * 📌 XỬ LÍ TIẾP THEO RA SAO:
 *    - Gọi userService.getAddressDetail(userId, addressId).
 *    - Trả về thông tin chi tiết địa chỉ.
 */
const getAddressById = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user.user_id;
  const addressId = req.params.id;
  const result = await userService.getAddressDetail(userId, addressId);
  return successResponse(res, result, 'Lấy chi tiết địa chỉ thành công');
});

/**
 * [ACC-05] Thêm mới địa chỉ giao hàng vào sổ địa chỉ
 * 
 * 📌 CHỖ NÀY LÀM GÌ:
 *    Thêm địa chỉ giao hàng mới cho khách; nếu chọn là mặc định (hoặc là địa chỉ đầu tiên),
 *    tự động hủy mặc định các địa chỉ cũ để đảm bảo chỉ có duy nhất 1 địa chỉ mặc định.
 * 
 * 📌 CHỖ NÀO LẤY CÁI GÌ:
 *    - req.user: Lấy userId của khách.
 *    - req.body: Nhận { receiverName, phone, streetAddress, ward, district, city, addressLabel, isDefault }.
 * 
 * 📌 XỬ LÍ TIẾP THEO RA SAO:
 *    - Gọi userService.addAddress(userId, req.body).
 *    - Trả về địa chỉ vừa tạo (201 Created).
 */
const createAddress = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user.user_id;
  const result = await userService.addAddress(userId, req.body);
  return successResponse(res, result, 'Thêm địa chỉ giao hàng thành công', 201);
});

/**
 * [ACC-05] Cập nhật thông tin địa chỉ giao hàng
 * 
 * 📌 CHỖ NÀY LÀM GÌ:
 *    Chỉnh sửa thông tin địa chỉ nhận hàng, người nhận, số điện thoại, đổi trạng thái mặc định.
 * 
 * 📌 CHỖ NÀO LẤY CÁI GÌ:
 *    - req.user: Lấy userId để xác thực chủ sở hữu.
 *    - req.params.id: ID địa chỉ cần sửa.
 *    - req.body: Các trường thông tin cập nhật.
 * 
 * 📌 XỬ LÍ TIẾP THEO RA SAO:
 *    - Gọi userService.editAddress(userId, addressId, req.body).
 *    - Trả về dữ liệu địa chỉ mới nhất.
 */
const updateAddress = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user.user_id;
  const addressId = req.params.id;
  const result = await userService.editAddress(userId, addressId, req.body);
  return successResponse(res, result, 'Cập nhật địa chỉ giao hàng thành công');
});

/**
 * [ACC-05] Xóa địa chỉ giao hàng khỏi sổ địa chỉ
 * 
 * 📌 CHỖ NÀY LÀM GÌ:
 *    Xóa mềm địa chỉ giao hàng (đặt is_active = 0) để không làm mất liên kết với các đơn hàng cũ.
 * 
 * 📌 CHỖ NÀO LẤY CÁI GÌ:
 *    - req.user: Lấy userId xác thực quyền xóa.
 *    - req.params.id: ID địa chỉ cần xóa.
 * 
 * 📌 XỬ LÍ TIẾP THEO RA SAO:
 *    - Gọi userService.removeAddress(userId, addressId).
 *    - Trả về thông báo xóa thành công.
 */
const deleteAddress = asyncHandler(async (req, res) => {
  const userId = req.user.id || req.user.user_id;
  const addressId = req.params.id;
  const result = await userService.removeAddress(userId, addressId);
  return successResponse(res, result, 'Xóa địa chỉ giao hàng thành công');
});

/**
 * [ACC-08] Admin: Lấy danh sách người dùng phân trang
 */
const adminGetUsers = asyncHandler(async (req, res) => {
  const { items, page, limit, totalItems } = await userService.adminGetUsers(req.query);
  return paginatedResponse(res, items, page, limit, totalItems, 'Lấy danh sách người dùng thành công');
});

/**
 * [ACC-08] Admin: Xem chi tiết một người dùng
 */
const adminGetUserById = asyncHandler(async (req, res) => {
  const result = await userService.adminGetUserById(req.params.id);
  return successResponse(res, result, 'Lấy thông tin người dùng thành công');
});

/**
 * [ACC-08] Admin: Tạo mới tài khoản nhân sự
 */
const adminCreateUser = asyncHandler(async (req, res) => {
  const result = await userService.adminCreateUser(req.body);
  return successResponse(res, result, 'Tạo tài khoản người dùng thành công', 201);
});

/**
 * [ACC-08] Admin: Cập nhật thông tin & vai trò người dùng
 */
const adminUpdateUser = asyncHandler(async (req, res) => {
  const result = await userService.adminUpdateUser(req.params.id, req.body);
  return successResponse(res, result, 'Cập nhật người dùng thành công');
});

/**
 * [ACC-08] Admin: Cập nhật trạng thái người dùng (Khóa/Mở khóa)
 */
const adminUpdateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const result = await userService.adminUpdateStatus(req.params.id, status, req.user?.id);
  return successResponse(res, result, 'Cập nhật trạng thái người dùng thành công');
});

/**
 * [ACC-08] Admin: Xóa mềm người dùng
 */
const adminDeleteUser = asyncHandler(async (req, res) => {
  const result = await userService.adminDeleteUser(req.params.id, req.user?.id);
  return successResponse(res, result, 'Xóa người dùng thành công');
});

export {
  getProfile,
  updateProfile,
  getAddresses,
  getAddressById,
  createAddress,
  updateAddress,
  deleteAddress,
  adminGetUsers,
  adminGetUserById,
  adminCreateUser,
  adminUpdateUser,
  adminUpdateStatus,
  adminDeleteUser,
};
export default {
  getProfile,
  updateProfile,
  getAddresses,
  getAddressById,
  createAddress,
  updateAddress,
  deleteAddress,
  adminGetUsers,
  adminGetUserById,
  adminCreateUser,
  adminUpdateUser,
  adminUpdateStatus,
  adminDeleteUser,
};
