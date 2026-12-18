// Author: ToanNgoDev & Animora Team (Group 14)
import express from 'express';
import petController from '../../controllers/pet.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  petIdParamSchema,
  petQuerySchema,
  createPetSchema,
  updatePetSchema,
  addNoteSchema,
  hidePetSchema,
} from '../../validators/pet.validator.js';

const router = express.Router();

const petAvatarRawParser = express.raw({
  type: (req) => !req.is('application/json'),
  limit: '5mb',
});

/**
 * 📌 [Public / Customer] Danh mục 4 loài và giống thú cưng
 */
router.get('/species', petController.listSpecies);

// Tất cả các route bên dưới yêu cầu đăng nhập
router.use(verifyToken);

/**
 * 📌 [PET-01] Tải ảnh đại diện thú cưng từ máy lên máy chủ
 */
router.post('/upload-avatar', petAvatarRawParser, petController.uploadAvatar);

/**
 * 📌 [PET-01] Danh sách thú cưng đang hoạt động của khách hàng
 */
router.get('/', validate(petQuerySchema, 'query'), petController.listMyPets);

/**
 * 📌 [PET-01] Chi tiết thú cưng theo ID
 */
router.get('/:id', validate(petIdParamSchema, 'params'), petController.getPetById);

/**
 * 📌 [PET-01] Tạo mới hồ sơ thú cưng (chỉ 4 loài cố định)
 */
router.post('/', validate(createPetSchema), petController.createPet);

/**
 * 📌 [PET-01] Cập nhật hồ sơ thú cưng (kiểm tra medical_locked)
 */
router.put(
  '/:id',
  validate(petIdParamSchema, 'params'),
  validate(updatePetSchema, 'body'),
  petController.updatePet
);

/**
 * 📌 [PET-01] Khách hàng thêm ghi chú bổ sung
 */
router.post(
  '/:id/notes',
  validate(petIdParamSchema, 'params'),
  validate(addNoteSchema, 'body'),
  petController.addNote
);

/**
 * 📌 [PET-01] Ẩn thú cưng (Xóa mềm - Chặn nếu có lịch đang diễn ra)
 */
router.patch(
  '/:id/hide',
  validate(petIdParamSchema, 'params'),
  validate(hidePetSchema, 'body'),
  petController.hidePet
);

router.delete('/:id', validate(petIdParamSchema, 'params'), petController.deletePet);

export default router;
