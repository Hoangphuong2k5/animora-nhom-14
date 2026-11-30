import { jest } from '@jest/globals';
import userService from '../../src/services/user.service.js';
import userRepository from '../../src/repositories/user.repository.js';
import ApiError from '../../src/utils/ApiError.js';

describe('[ACC-04..05] Unit Tests - Hồ sơ cá nhân & Sổ địa chỉ Khách hàng (CSDL v1.5)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('1. [ACC-04] Quản lý thông tin cá nhân (Profile)', () => {
    test('TC-1: Lấy thông tin cá nhân khách hàng thành công (kèm dữ liệu dbo.customers)', async () => {
      const mockUser = {
        id: 10,
        user_id: 10,
        user_code: 'USR-20261124-0001',
        email: 'khachhang@animora.vn',
        phone: '0901234567',
        role: 'KH',
        role_code: 'KH',
        role_name: 'Khách hàng',
        status: 'ACTIVE',
        full_name: 'Nguyễn Văn Toàn',
        fullName: 'Nguyễn Văn Toàn',
        avatar: 'https://animora.vn/avatar.png',
        customer_id: 100,
        date_of_birth: '1998-05-15',
        gender: 'MALE',
        default_address: '123 Nguyễn Văn Linh, Đà Nẵng',
        is_postpaid_locked: false,
        postpaid_lock_reason: null,
      };

      jest.spyOn(userRepository, 'findById').mockResolvedValue(mockUser);

      const profile = await userService.getProfile(10);

      expect(profile).toBeDefined();
      expect(profile.user_id).toBe(10);
      expect(profile.customer_id).toBe(100);
      expect(profile.role_code).toBe('KH');
      expect(profile.date_of_birth).toBe('1998-05-15');
      expect(profile.gender).toBe('MALE');
      expect(profile.is_postpaid_locked).toBe(false);
    });

    test('TC-2: Báo lỗi 404 khi không tìm thấy người dùng', async () => {
      jest.spyOn(userRepository, 'findById').mockResolvedValue(null);

      await expect(userService.getProfile(999)).rejects.toThrow(ApiError);
      await expect(userService.getProfile(999)).rejects.toMatchObject({
        statusCode: 404,
        errorCode: 'USER_NOT_FOUND',
      });
    });

    test('TC-3: Cập nhật thông tin cá nhân thành công (Họ tên, ngày sinh, giới tính, địa chỉ mặc định)', async () => {
      const existingUser = {
        id: 10,
        user_id: 10,
        role: 'KH',
        role_code: 'KH',
        full_name: 'Nguyễn Văn Toàn Cũ',
        phone: '0901234567',
      };

      const updatedUser = {
        ...existingUser,
        full_name: 'Nguyễn Văn Toàn Mới',
        phone: '0988888888',
        date_of_birth: '1998-10-20',
        gender: 'MALE',
        default_address: '456 Lê Duẩn, Đà Nẵng',
        customer_id: 100,
      };

      jest.spyOn(userRepository, 'findById').mockResolvedValue(existingUser);
      jest.spyOn(userRepository, 'updateProfile').mockResolvedValue(updatedUser);

      const result = await userService.updateProfile(10, {
        fullName: 'Nguyễn Văn Toàn Mới',
        phone: '0988888888',
        dateOfBirth: '1998-10-20',
        gender: 'MALE',
        defaultAddress: '456 Lê Duẩn, Đà Nẵng',
      });

      expect(result.fullName).toBe('Nguyễn Văn Toàn Mới');
      expect(result.phone).toBe('0988888888');
      expect(result.date_of_birth).toBe('1998-10-20');
      expect(result.default_address).toBe('456 Lê Duẩn, Đà Nẵng');
    });
  });

  describe('2. [ACC-05] Quản lý sổ địa chỉ giao hàng (dbo.customer_addresses)', () => {
    test('TC-4: Thêm địa chỉ đầu tiên -> Tự động trở thành địa chỉ mặc định', async () => {
      jest.spyOn(userRepository, 'countAddressesByUserId').mockResolvedValue(0);

      const mockCreated = {
        id: 1,
        address_id: 1,
        customer_id: 100,
        address_label: 'Nhà riêng',
        recipient_name: 'Nguyễn Văn Toàn',
        phone: '0901234567',
        street_address: '123 Nguyễn Văn Linh',
        province: 'Đà Nẵng',
        is_default: true,
        is_active: true,
      };

      jest.spyOn(userRepository, 'createAddress').mockResolvedValue(mockCreated);

      const res = await userService.addAddress(10, {
        receiverName: 'Nguyễn Văn Toàn',
        phone: '0901234567',
        streetAddress: '123 Nguyễn Văn Linh',
        city: 'Đà Nẵng',
        addressLabel: 'Nhà riêng',
      });

      expect(res.is_default).toBe(true);
      expect(res.address_id).toBe(1);
    });

    test('TC-5: Thêm địa chỉ thứ hai đánh dấu mặc định -> Tự động gỡ mặc định các địa chỉ cũ', async () => {
      jest.spyOn(userRepository, 'countAddressesByUserId').mockResolvedValue(1);
      const clearSpy = jest.spyOn(userRepository, 'clearDefaultAddresses').mockResolvedValue();

      const mockCreated = {
        id: 2,
        address_id: 2,
        customer_id: 100,
        address_label: 'Văn phòng',
        recipient_name: 'Nguyễn Văn Toàn',
        phone: '0901234567',
        street_address: '789 Trần Hưng Đạo',
        province: 'Đà Nẵng',
        is_default: true,
        is_active: true,
      };

      jest.spyOn(userRepository, 'createAddress').mockResolvedValue(mockCreated);

      const res = await userService.addAddress(10, {
        receiverName: 'Nguyễn Văn Toàn',
        phone: '0901234567',
        streetAddress: '789 Trần Hưng Đạo',
        city: 'Đà Nẵng',
        isDefault: true,
      });

      expect(clearSpy).toHaveBeenCalledWith(10);
      expect(res.is_default).toBe(true);
    });

    test('TC-6: Lấy danh sách địa chỉ của khách hàng', async () => {
      const mockList = [
        {
          id: 2,
          address_id: 2,
          recipient_name: 'Nguyễn Văn Toàn',
          street_address: '789 Trần Hưng Đạo',
          is_default: true,
        },
        {
          id: 1,
          address_id: 1,
          recipient_name: 'Nguyễn Văn Toàn',
          street_address: '123 Nguyễn Văn Linh',
          is_default: false,
        },
      ];

      jest.spyOn(userRepository, 'findAddressesByUserId').mockResolvedValue(mockList);

      const addresses = await userService.getUserAddresses(10);
      expect(addresses).toHaveLength(2);
      expect(addresses[0].is_default).toBe(true);
    });

    test('TC-7: Chặn khách hàng khác xem hoặc sửa địa chỉ không thuộc về mình (403 Forbidden)', async () => {
      const otherUserAddress = {
        id: 99,
        address_id: 99,
        user_id: 888, // Thuộc về user khác
        recipient_name: 'Khách hàng khác',
      };

      jest.spyOn(userRepository, 'findAddressById').mockResolvedValue(otherUserAddress);

      // User 10 cố gắng truy cập địa chỉ của user 888
      await expect(userService.getAddressDetail(10, 99)).rejects.toMatchObject({
        statusCode: 403,
        errorCode: 'FORBIDDEN',
      });

      await expect(userService.editAddress(10, 99, { streetAddress: 'Hack' })).rejects.toMatchObject({
        statusCode: 403,
        errorCode: 'FORBIDDEN',
      });

      await expect(userService.removeAddress(10, 99)).rejects.toMatchObject({
        statusCode: 403,
        errorCode: 'FORBIDDEN',
      });
    });

    test('TC-8: Xóa thành công địa chỉ giao hàng của chính mình', async () => {
      const myAddress = {
        id: 1,
        address_id: 1,
        user_id: 10,
        recipient_name: 'Nguyễn Văn Toàn',
      };

      jest.spyOn(userRepository, 'findAddressById').mockResolvedValue(myAddress);
      const deleteSpy = jest.spyOn(userRepository, 'deleteAddress').mockResolvedValue(true);

      const res = await userService.removeAddress(10, 1);
      expect(deleteSpy).toHaveBeenCalledWith(1);
      expect(res.deleted).toBe(true);
    });
  });
});
