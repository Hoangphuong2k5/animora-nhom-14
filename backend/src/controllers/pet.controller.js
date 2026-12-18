// Author: ToanNgoDev & Animora Team (Group 14)
import defaultPetService from '../services/pet.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';

class PetController {
  constructor(petService = defaultPetService) {
    this.petService = petService;

    this.listSpecies = asyncHandler(this.listSpecies.bind(this));
    this.uploadAvatar = asyncHandler(this.uploadAvatar.bind(this));
    this.listMyPets = asyncHandler(this.listMyPets.bind(this));
    this.getPetById = asyncHandler(this.getPetById.bind(this));
    this.createPet = asyncHandler(this.createPet.bind(this));
    this.updatePet = asyncHandler(this.updatePet.bind(this));
    this.addNote = asyncHandler(this.addNote.bind(this));
    this.hidePet = asyncHandler(this.hidePet.bind(this));
    this.deletePet = asyncHandler(this.deletePet.bind(this));
  }

  /**
   * 📌 GET /api/v1/pets/species
   * Lấy danh sách 4 loài cố định và các giống thú cưng
   */
  async listSpecies(req, res) {
    const result = await this.petService.listSpecies();
    return successResponse(res, result, 'Lấy danh sách loài và giống thú cưng thành công');
  }

  /**
   * 📌 POST /api/v1/pets/upload-avatar
   * Tải ảnh đại diện thú cưng từ máy khách lên máy chủ
   */
  async uploadAvatar(req, res) {
    const result = await this.petService.uploadPetAvatar(req.user, req.body);
    return successResponse(res, result, 'Tải ảnh thú cưng thành công', 201);
  }

  /**
   * 📌 GET /api/v1/pets
   * Lấy danh sách thú cưng đang hoạt động của khách hàng hiện tại
   */
  async listMyPets(req, res) {
    const { items, page, limit, totalItems } = await this.petService.getMyPets(req.user, req.query);
    return paginatedResponse(res, items, page, limit, totalItems, 'Lấy danh sách thú cưng thành công');
  }

  /**
   * 📌 GET /api/v1/pets/:id
   * Xem chi tiết hồ sơ thú cưng kèm ghi chú và sổ sức khỏe
   */
  async getPetById(req, res) {
    const result = await this.petService.getPetDetail(req.user, req.params.id);
    return successResponse(res, result, 'Lấy chi tiết hồ sơ thú cưng thành công');
  }

  /**
   * 📌 POST /api/v1/pets
   * Khách hàng tạo hồ sơ thú cưng mới
   */
  async createPet(req, res) {
    const result = await this.petService.createPet(req.user, req.body);
    return successResponse(res, result, 'Tạo hồ sơ thú cưng thành công', 201);
  }

  /**
   * 📌 PUT /api/v1/pets/:id
   * Cập nhật hồ sơ thú cưng (kiểm tra medical_locked)
   */
  async updatePet(req, res) {
    const result = await this.petService.updatePet(req.user, req.params.id, req.body);
    return successResponse(res, result, 'Cập nhật hồ sơ thú cưng thành công');
  }

  /**
   * 📌 POST /api/v1/pets/:id/notes
   * Khách hàng thêm ghi chú mới vào hồ sơ thú cưng
   */
  async addNote(req, res) {
    const result = await this.petService.addCustomerNote(req.user, req.params.id, req.body.content);
    return successResponse(res, result, 'Thêm ghi chú thú cưng thành công', 201);
  }

  /**
   * 📌 PATCH /api/v1/pets/:id/hide
   * Khách hàng ẩn thú cưng (Xóa mềm kèm lý do)
   */
  async hidePet(req, res) {
    const reason = req.body?.reason || req.body?.hidden_reason || 'Khách hàng yêu cầu ẩn thú cưng';
    const result = await this.petService.hidePet(req.user, req.params.id, reason);
    return successResponse(res, result, 'Ẩn hồ sơ thú cưng thành công');
  }

  /**
   * 📌 DELETE /api/v1/pets/:id
   * Xóa mềm thú cưng (tương đương ẩn)
   */
  async deletePet(req, res) {
    const reason = req.body?.reason || req.query?.reason || 'Khách hàng xóa hồ sơ';
    const result = await this.petService.hidePet(req.user, req.params.id, reason);
    return successResponse(res, result, 'Ẩn hồ sơ thú cưng thành công');
  }
}

const defaultPetController = new PetController();
export { defaultPetController, PetController };
export default defaultPetController;
