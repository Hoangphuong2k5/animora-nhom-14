// Author: ToanNgoDev & Animora Team (Group 14)
import defaultPetRepository from '../repositories/pet.repository.js';
import defaultNotificationRepo from '../repositories/notification.repository.js';
import defaultBookingService from './booking.service.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { toPetDTO, toSpeciesDTO } from '../dtos/pet.dto.js';
import { ROLES } from '../utils/constants.js';
import { savePetAvatarImage } from '../providers/localUpload.provider.js';

const STAFF_ROLES = new Set([ROLES.ADMIN, ROLES.MANAGER, ROLES.DOCTOR, ROLES.CARE_STAFF, ROLES.RECEPTIONIST]);

/**
 * 📌 CHỖ NÀY LÀM GÌ: Service xử lý toàn bộ nghiệp vụ Thú cưng (Module 1 - Animora v1.5)
 * Tuân thủ nghiêm ngặt quy tắc:
 * 1. Chỉ nhận 4 loài (Chó, Mèo, Chuột, Thỏ), chặn cứng các loài khác.
 * 2. Khóa dữ liệu y tế: Khi medical_locked = 1, chặn KH sửa 4 trường y tế (cân, dị ứng, hành vi, triệt sản).
 * 3. Xóa mềm (Ẩn thú cưng): Chặn cứng nếu bé đang có lịch hẹn Đã đến / Đang làm hoặc hóa đơn chưa trả.
 * 4. Ghi chú bổ sung từ khách (pet_customer_notes): Chỉ thêm dòng mới có timestamp, không sửa/xóa.
 */
class PetService {
  constructor(
    petRepository = defaultPetRepository,
    notificationRepo = defaultNotificationRepo,
    bookingService = defaultBookingService
  ) {
    this.petRepository = petRepository;
    this.notificationRepo = notificationRepo;
    this.bookingService = bookingService;
  }

  async recordAudit(currentUser, payload) {
    if (typeof this.notificationRepo?.createAuditLog !== 'function') return;
    if (this.notificationRepo.dataSource?.isInitialized === false) return;
    const rawRole = String(currentUser?.role_code || currentUser?.role || 'KH').toUpperCase();
    const roleMap = {
      CUSTOMER: 'KH',
      ADMIN: 'AD',
      MANAGER: 'QL',
      DOCTOR: 'BS',
      CARE_STAFF: 'NVCS',
      RECEPTIONIST: 'LT',
    };
    const actorRole = roleMap[rawRole] || rawRole;
    try {
      await this.notificationRepo.createAuditLog({
        actor_user_id: Number(currentUser?.user_id || currentUser?.id) || null,
        actor_role: actorRole,
        audit_group: 'PROFILE',
        ...payload,
      });
    } catch (err) {
      logger.error('PetService audit log failed', {
        message: err?.message,
        action: payload?.action,
      });
    }
  }

  /**
   * 📌 Tải ảnh đại diện thú cưng từ máy lên thư mục uploads/pets
   */
  async uploadPetAvatar(currentUser, fileInput) {
    const userId = currentUser?.user_id || currentUser?.id || 'user';
    return await savePetAvatarImage(fileInput, userId);
  }

  /**
   * 📌 Lấy danh mục loài và giống thú cưng (Public / Customer)
   */
  async listSpecies() {
    const species = await this.petRepository.findAllSpeciesWithBreeds();
    return species.map(toSpeciesDTO);
  }

  /**
   * 📌 Lấy danh sách thú cưng đang hoạt động của khách hàng hiện tại
   */
  async getMyPets(currentUser, query = {}) {
    const userId = currentUser.user_id || currentUser.id;
    let customerId = currentUser.customer_id;

    if (!customerId) {
      const customer = await this.petRepository.resolveCustomerByUserId(userId);
      if (!customer) {
        throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
      }
      customerId = customer.customer_id;
    }

    const page = Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = Number(query.limit) > 0 ? Number(query.limit) : 20;

    const { items, totalItems } = await this.petRepository.findPetsByCustomerId(
      Number(customerId),
      { page, limit, search: query.search || '', includeHidden: false }
    );

    return {
      items: items.map(toPetDTO),
      page,
      limit,
      total_items: totalItems,
      totalItems,
      total_pages: Math.ceil(totalItems / limit) || 1,
      totalPages: Math.ceil(totalItems / limit) || 1,
    };
  }

  /**
   * 📌 Xem chi tiết hồ sơ thú cưng kèm ghi chú, lịch sử cân nặng, sổ sức khỏe
   */
  async getPetDetail(currentUser, petId) {
    const pet = await this.petRepository.findPetById(petId, true);
    if (!pet) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ thú cưng', 'PET_NOT_FOUND');
    }

    this.assertCanViewPet(currentUser, pet);
    return toPetDTO(pet);
  }

  /**
   * 📌 Tạo hồ sơ thú cưng mới cho khách hàng
   */
  async createPet(currentUser, payload) {
    const userId = currentUser.user_id || currentUser.id;
    let customerId = currentUser.customer_id;

    if (!customerId) {
      const customer = await this.petRepository.resolveCustomerByUserId(userId);
      if (!customer) {
        throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
      }
      customerId = customer.customer_id;
    }

    // Phân giải loài và giống
    const { speciesId, breedId, customBreedName } = await this.petRepository.resolveSpeciesAndBreed({
      species_id: payload.species_id,
      species: payload.species,
      species_code: payload.species_code,
      breed_id: payload.breed_id,
      breed: payload.breed || payload.custom_breed_name,
    });

    // Ràng buộc Module 1: Chỉ nhận 4 loài cố định
    if (!speciesId) {
      throw new ApiError(
        400,
        'Hệ thống Animora chỉ tiếp nhận 4 loài thú cưng: Chó (DOG), Mèo (CAT), Chuột (RODENT), Thỏ (RABBIT). Loài khác bị chặn.',
        'INVALID_PET_SPECIES'
      );
    }

    const created = await this.petRepository.createPet({
      customer_id: Number(customerId),
      species_id: speciesId,
      breed_id: breedId,
      custom_breed_name: customBreedName,
      pet_name: payload.name || payload.pet_name,
      gender: payload.gender || 'UNKNOWN',
      birth_date: payload.birth_date || null,
      estimated_age_months: payload.estimated_age_months || null,
      coat_color: payload.coat_color || payload.color || null,
      avatar_url: payload.avatar_url || payload.image_url || null,
      weight_kg: payload.weight_kg !== undefined ? payload.weight_kg : null,
      weight_source: 'CUSTOMER_DECLARED',
      allergies: payload.allergies || null,
      special_behaviors: payload.special_behaviors || null,
      neutered_status: payload.neutered_status || 'UNKNOWN',
      is_neutered: payload.is_neutered,
      general_notes: payload.general_notes || payload.notes || null,
      created_by_user_id: Number(userId),
    });

    await this.recordAudit(currentUser, {
      action: 'PET_CREATE',
      entity_name: 'pets',
      entity_id: String(created?.pet_id ?? created?.id ?? '0'),
      new_values: {
        pet_name: created?.pet_name || payload.name || payload.pet_name,
        species_id: speciesId,
        weight_kg: created?.weight_kg ?? payload.weight_kg ?? null,
      },
      reason: 'Tạo hồ sơ thú cưng mới',
    });

    return toPetDTO(created);
  }

  /**
   * 📌 Cập nhật thông tin thú cưng (Kiểm tra cơ chế khóa y tế medical_locked)
   */
  async updatePet(currentUser, petId, payload) {
    const pet = await this.petRepository.findPetById(petId, false);
    if (!pet) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ thú cưng', 'PET_NOT_FOUND');
    }

    this.assertCanModifyPet(currentUser, pet);

    const isMedicalLocked = Boolean(pet.medical_locked);
    const userId = currentUser.user_id || currentUser.id;
    const isStaff = STAFF_ROLES.has(currentUser.role_code || currentUser.role);

    // Ràng buộc Module 1: Nếu Bác sĩ đã khóa dữ liệu y tế, chặn KH sửa 4 trường y tế
    const hasMedicalAttempt =
      payload.weight_kg !== undefined ||
      payload.allergies !== undefined ||
      payload.special_behaviors !== undefined ||
      payload.neutered_status !== undefined ||
      payload.is_neutered !== undefined;

    if (isMedicalLocked && hasMedicalAttempt && !isStaff) {
      throw new ApiError(
        400,
        'Dữ liệu y tế (Cân nặng, Dị ứng, Hành vi đặc biệt, Triệt sản) đã được Bác sĩ thú y kiểm tra và khóa bảo vệ (medical_locked = 1). Bạn không thể tự ý sửa đổi. Vui lòng thêm ghi chú bổ sung để Bác sĩ xem xét.',
        'MEDICAL_DATA_LOCKED'
      );
    }

    const patch = { updated_by_user_id: Number(userId) };

    if (payload.name !== undefined) patch.pet_name = payload.name;
    if (payload.pet_name !== undefined) patch.pet_name = payload.pet_name;
    if (payload.birth_date !== undefined) patch.birth_date = payload.birth_date;
    if (payload.estimated_age_months !== undefined) patch.estimated_age_months = payload.estimated_age_months;
    if (payload.gender !== undefined) patch.gender = payload.gender;
    if (payload.coat_color !== undefined) patch.coat_color = payload.coat_color;
    if (payload.color !== undefined) patch.coat_color = payload.color;
    if (payload.avatar_url !== undefined) patch.avatar_url = payload.avatar_url;
    if (payload.image_url !== undefined) patch.avatar_url = payload.image_url;

    // Cho phép sửa 4 trường y tế nếu chưa bị khóa (hoặc bởi Staff)
    if (!isMedicalLocked || isStaff) {
      if (payload.weight_kg !== undefined) patch.weight_kg = payload.weight_kg;
      if (payload.allergies !== undefined) patch.allergies = payload.allergies;
      if (payload.special_behaviors !== undefined) patch.special_behaviors = payload.special_behaviors;
      if (payload.neutered_status !== undefined) patch.neutered_status = payload.neutered_status;
      if (payload.is_neutered !== undefined) patch.is_neutered = payload.is_neutered;
    }

    if (
      payload.species_id !== undefined ||
      payload.species !== undefined ||
      payload.species_code !== undefined ||
      payload.breed_id !== undefined ||
      payload.breed !== undefined ||
      payload.custom_breed_name !== undefined
    ) {
      const { speciesId, breedId, customBreedName } = await this.petRepository.resolveSpeciesAndBreed({
        species_id: payload.species_id ?? pet.species_id,
        species: payload.species,
        species_code: payload.species_code,
        breed_id: payload.breed_id,
        breed: payload.breed || payload.custom_breed_name,
      });

      if (!speciesId) {
        throw new ApiError(
          400,
          'Hệ thống Animora chỉ tiếp nhận 4 loài: Chó (DOG), Mèo (CAT), Chuột (RODENT), Thỏ (RABBIT).',
          'INVALID_PET_SPECIES'
        );
      }

      patch.species_id = speciesId;
      if (payload.breed_id !== undefined || payload.breed !== undefined) {
        patch.breed_id = breedId;
        patch.custom_breed_name = customBreedName;
      }
    }

    const updated = await this.petRepository.updatePet(petId, patch);
    await this.recordAudit(currentUser, {
      action: 'PET_UPDATE',
      entity_name: 'pets',
      entity_id: String(petId),
      old_values: {
        pet_name: pet.pet_name,
        weight_kg: pet.weight_kg,
        allergies: pet.allergies,
        special_behaviors: pet.special_behaviors,
        neutered_status: pet.neutered_status,
      },
      new_values: {
        pet_name: updated?.pet_name ?? patch.pet_name ?? pet.pet_name,
        weight_kg: updated?.weight_kg ?? patch.weight_kg ?? pet.weight_kg,
        allergies: updated?.allergies ?? patch.allergies ?? pet.allergies,
        special_behaviors:
          updated?.special_behaviors ?? patch.special_behaviors ?? pet.special_behaviors,
        neutered_status: updated?.neutered_status ?? patch.neutered_status ?? pet.neutered_status,
      },
      reason: 'Cập nhật hồ sơ thú cưng',
    });
    return toPetDTO(updated);
  }

  /**
   * 📌 Thêm ghi chú mới từ khách hàng (chỉ thêm, không sửa/xóa dòng cũ)
   */
  async addCustomerNote(currentUser, petId, content) {
    const pet = await this.petRepository.findPetById(petId, false);
    if (!pet) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ thú cưng', 'PET_NOT_FOUND');
    }

    this.assertCanModifyPet(currentUser, pet);

    const userId = currentUser.user_id || currentUser.id;
    const note = await this.petRepository.addCustomerNote(petId, userId, content);
    await this.recordAudit(currentUser, {
      action: 'PET_CUSTOMER_NOTE_ADD',
      entity_name: 'pet_customer_notes',
      entity_id: String(note?.note_id ?? petId),
      new_values: { pet_id: Number(petId), content },
      reason: 'Khách hàng thêm ghi chú bổ sung cho hồ sơ thú cưng',
    });

    return {
      note_id: Number(note.note_id),
      content: note.content,
      created_at: note.created_at,
      is_confirmed_by_doctor: Boolean(note.is_confirmed_by_doctor),
    };
  }

  /**
   * 📌 Ẩn thú cưng (Xóa mềm - Module 1)
   */
  async hidePet(currentUser, petId, reason) {
    const pet = await this.petRepository.findPetById(petId, false);
    if (!pet) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ thú cưng', 'PET_NOT_FOUND');
    }

    this.assertCanModifyPet(currentUser, pet);

    if (Boolean(pet.is_hidden)) {
      throw new ApiError(400, 'Thú cưng này đã ở trạng thái bị ẩn trước đó', 'PET_ALREADY_HIDDEN');
    }

    // Ràng buộc Module 1: Chặn cứng nếu bé đang có lịch hẹn Đã đến hoặc Đang làm, hoặc hóa đơn chưa trả
    const activeAppointment = await this.petRepository.checkActiveAppointments(petId);
    if (activeAppointment) {
      throw new ApiError(
        400,
        `Không thể ẩn thú cưng! Bé đang có lịch hẹn đang diễn ra (trạng thái: ${activeAppointment.appointment_status}) hoặc hóa đơn dịch vụ chưa thanh toán. Vui lòng hoàn tất trước khi ẩn.`,
        'PET_HAS_ACTIVE_APPOINTMENT'
      );
    }

    // Lấy toàn bộ lịch hẹn sắp tới và hủy theo đúng chính sách phạt/hoàn/violation trước khi ẩn thú cưng
    const upcomingAppointments = (await this.petRepository.getUpcomingAppointments(petId)) || [];
    const cancelledAppointments = [];
    const hideReason = reason || 'Khách hàng ẩn hồ sơ thú cưng';
    for (const upcoming of upcomingAppointments) {
      if (typeof this.bookingService?.cancelBooking === 'function' && upcoming?.appointment_id) {
        const cancelResult = await this.bookingService.cancelBooking(
          currentUser,
          upcoming.appointment_id,
          { reason: `Tự động hủy do ẩn thú cưng: ${hideReason}` }
        );
        cancelledAppointments.push({
          appointment_id: Number(upcoming.appointment_id),
          appointment_code: upcoming.appointment_code || null,
          cancel_fee: Number(cancelResult?.cancel_fee || 0),
          refunded_amount: Number(cancelResult?.refunded_amount || 0),
          violation_recorded: Boolean(cancelResult?.violation?.violationRecorded),
        });
      }
    }

    const userId = currentUser.user_id || currentUser.id;

    await this.petRepository.hidePet(petId, userId, hideReason);
    await this.recordAudit(currentUser, {
      action: 'PET_HIDE',
      entity_name: 'pets',
      entity_id: String(petId),
      old_values: { is_hidden: false },
      new_values: {
        is_hidden: true,
        cancelled_upcoming_count: cancelledAppointments.length,
      },
      reason: hideReason,
    });

    return {
      hidden: true,
      pet_id: Number(petId),
      petId: Number(petId),
      reason: hideReason,
      upcoming_appointments_affected: upcomingAppointments.length,
      upcoming_appointments: upcomingAppointments,
      cancelled_appointments: cancelledAppointments,
    };
  }

  /**
   * 📌 Phân quyền xem hồ sơ thú cưng
   */
  assertCanViewPet(currentUser, pet) {
    const roleCode = currentUser.role_code || currentUser.role;
    if (STAFF_ROLES.has(roleCode)) {
      return;
    }
    const currentCustId = currentUser.customer_id;
    const currentUserId = currentUser.user_id || currentUser.id;

    if (
      (currentCustId && Number(pet.customer_id) === Number(currentCustId)) ||
      (currentUserId && Number(pet.owner_user_id) === Number(currentUserId))
    ) {
      return;
    }

    throw new ApiError(403, 'Bạn không có quyền truy cập hồ sơ thú cưng này', 'FORBIDDEN');
  }

  /**
   * 📌 Phân quyền chỉnh sửa / ẩn hồ sơ thú cưng (chỉ chủ nuôi sở hữu thú cưng)
   */
  assertCanModifyPet(currentUser, pet) {
    const currentCustId = currentUser.customer_id;
    const currentUserId = currentUser.user_id || currentUser.id;

    if (
      (currentCustId && Number(pet.customer_id) === Number(currentCustId)) ||
      (currentUserId && Number(pet.owner_user_id) === Number(currentUserId))
    ) {
      return;
    }

    throw new ApiError(403, 'Chỉ chủ nuôi sở hữu thú cưng mới có quyền chỉnh sửa hoặc ẩn hồ sơ này', 'FORBIDDEN');
  }
}

const defaultPetService = new PetService();
export { defaultPetService, PetService };
export default defaultPetService;
