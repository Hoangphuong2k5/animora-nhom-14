// Author: ToanNgoDev & Animora Team (Group 14)
import fs from 'fs/promises';
import path from 'path';
import request from 'supertest';
import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import app from '../../src/server.js';
import { env } from '../../src/config/environment.js';
import { JwtProvider } from '../../src/providers/jwt.provider.js';
import { PetService } from '../../src/services/pet.service.js';
import { ROLES } from '../../src/utils/constants.js';
import {
  PET_UPLOADS_DIR,
  MAX_PET_AVATAR_BYTES,
} from '../../src/providers/localUpload.provider.js';

describe('[PET-01] Unit Tests - Quản lý hồ sơ thú cưng (AnimoraDB v1.5)', () => {
  let mockPetRepo;
  let petService;

  beforeEach(() => {
    mockPetRepo = {
      resolveCustomerByUserId: jest.fn(),
      findAllSpeciesWithBreeds: jest.fn(),
      findPetsByCustomerId: jest.fn(),
      findPetById: jest.fn(),
      resolveSpeciesAndBreed: jest.fn(),
      createPet: jest.fn(),
      updatePet: jest.fn(),
      addCustomerNote: jest.fn(),
      checkActiveAppointments: jest.fn(),
      getUpcomingAppointments: jest.fn(),
      hidePet: jest.fn(),
    };

    petService = new PetService(mockPetRepo);
  });

  test('TC-1: listSpecies() trả về danh sách 4 loài cố định và giống', async () => {
    mockPetRepo.findAllSpeciesWithBreeds.mockResolvedValue([
      {
        species_id: 1,
        species_code: 'DOG',
        species_name: 'Chó',
        breeds: [{ breed_id: 1, species_id: 1, breed_name: 'Poodle' }],
      },
      {
        species_id: 2,
        species_code: 'CAT',
        species_name: 'Mèo',
        breeds: [{ breed_id: 2, species_id: 2, breed_name: 'Anh lông ngắn' }],
      },
    ]);

    const result = await petService.listSpecies();
    expect(result).toHaveLength(2);
    expect(result[0].name).toBe('Chó');
    expect(result[0].breeds[0].name).toBe('Poodle');
  });

  test('TC-2: createPet() tạo hồ sơ thú cưng thành công', async () => {
    mockPetRepo.resolveCustomerByUserId.mockResolvedValue({ customer_id: 5, user_id: 10 });
    mockPetRepo.resolveSpeciesAndBreed.mockResolvedValue({ speciesId: 1, breedId: 2 });
    mockPetRepo.createPet.mockResolvedValue({
      pet_id: 100,
      pet_code: 'PET-20261124-0001',
      species_id: 1,
      breed_id: 2,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Mochi',
      species_name: 'Chó',
      breed_name: 'Corgi',
      gender: 'FEMALE',
      weight_kg: 8.5,
      medical_locked: false,
      is_hidden: false,
    });

    const result = await petService.createPet(
      { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
      {
        name: 'Mochi',
        species: 'Chó',
        breed: 'Corgi',
        gender: 'Female',
        weight_kg: 8.5,
      }
    );

    expect(result.id).toBe(100);
    expect(result.pet_name).toBe('Mochi');
    expect(result.species).toBe('Chó');
    expect(result.weight_kg).toBe(8.5);
    expect(result.medical_locked).toBe(false);
  });

  test('TC-3: createPet() ném lỗi 400 INVALID_PET_SPECIES nếu loài không thuộc 4 loài cho phép', async () => {
    mockPetRepo.resolveCustomerByUserId.mockResolvedValue({ customer_id: 5, user_id: 10 });
    mockPetRepo.resolveSpeciesAndBreed.mockResolvedValue({ speciesId: null, breedId: null });

    await expect(
      petService.createPet(
        { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
        { name: 'Khỉ con', species: 'Khỉ' }
      )
    ).rejects.toMatchObject({ statusCode: 400, errorCode: 'INVALID_PET_SPECIES' });
  });

  test('TC-4: getPetDetail() chặn khách hàng khác xem hồ sơ thú cưng (403 FORBIDDEN)', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      species_id: 1,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Mochi',
    });

    await expect(
      petService.getPetDetail(
        { id: 99, user_id: 99, customer_id: 99, role_code: ROLES.KH },
        100
      )
    ).rejects.toMatchObject({ statusCode: 403, errorCode: 'FORBIDDEN' });
  });

  test('TC-5: getPetDetail() cho phép Bác sĩ xem hồ sơ thú cưng của khách hàng', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      species_id: 1,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Mochi',
      species_name: 'Chó',
      breed_name: 'Corgi',
      weight_kg: 8.5,
      medical_locked: true,
    });

    const result = await petService.getPetDetail(
      { id: 2, user_id: 2, role_code: ROLES.DOCTOR },
      100
    );

    expect(result.id).toBe(100);
    expect(result.name).toBe('Mochi');
  });

  test('TC-6: updatePet() chặn khách hàng sửa 4 trường y tế nếu medical_locked = 1', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Bông',
      medical_locked: true, // BS đã khám và khóa
    });

    await expect(
      petService.updatePet(
        { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
        100,
        { weight_kg: 5.0 }
      )
    ).rejects.toMatchObject({ statusCode: 400, errorCode: 'MEDICAL_DATA_LOCKED' });

    await expect(
      petService.updatePet(
        { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
        100,
        { allergies: 'Dị ứng hải sản' }
      )
    ).rejects.toMatchObject({ statusCode: 400, errorCode: 'MEDICAL_DATA_LOCKED' });
  });

  test('TC-7: updatePet() cho phép khách hàng sửa tên/avatar ngay cả khi medical_locked = 1', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Bông',
      medical_locked: true,
    });
    mockPetRepo.updatePet.mockResolvedValue({
      pet_id: 100,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Bông Xù',
      avatar_url: 'https://cdn.animora.vn/bong.png',
      medical_locked: true,
    });

    const result = await petService.updatePet(
      { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
      100,
      { name: 'Bông Xù', avatar_url: 'https://cdn.animora.vn/bong.png' }
    );

    expect(result.name).toBe('Bông Xù');
    expect(result.avatar_url).toBe('https://cdn.animora.vn/bong.png');
  });

  test('TC-8: updatePet() cho phép khách hàng sửa 4 trường y tế nếu medical_locked = 0', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Mun',
      medical_locked: false, // Chưa khóa
    });
    mockPetRepo.updatePet.mockResolvedValue({
      pet_id: 100,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Mun',
      weight_kg: 4.8,
      medical_locked: false,
    });

    const result = await petService.updatePet(
      { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
      100,
      { weight_kg: 4.8 }
    );

    expect(result.weight_kg).toBe(4.8);
  });

  test('TC-9: hidePet() ném lỗi 400 nếu bé đang có lịch hẹn Đã đến hoặc Đang làm', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      customer_id: 5,
      owner_user_id: 10,
      is_hidden: false,
    });
    mockPetRepo.checkActiveAppointments.mockResolvedValue({
      appointment_id: 201,
      appointment_status: 'IN_PROGRESS',
    });

    await expect(
      petService.hidePet(
        { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
        100,
        'Không muốn nuôi nữa'
      )
    ).rejects.toMatchObject({ statusCode: 400, errorCode: 'PET_HAS_ACTIVE_APPOINTMENT' });
  });

  test('TC-10: hidePet() thành công khi không có lịch hẹn đang chạy', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      customer_id: 5,
      owner_user_id: 10,
      is_hidden: false,
    });
    mockPetRepo.checkActiveAppointments.mockResolvedValue(null);
    mockPetRepo.getUpcomingAppointments.mockResolvedValue([]);
    mockPetRepo.hidePet.mockResolvedValue({ pet_id: 100, is_hidden: true });

    const result = await petService.hidePet(
      { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
      100,
      'Đã tặng bạn bè'
    );

    expect(result.hidden).toBe(true);
    expect(result.pet_id).toBe(100);
  });

  test('TC-11: addCustomerNote() thêm ghi chú thành công', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      customer_id: 5,
      owner_user_id: 10,
    });
    mockPetRepo.addCustomerNote.mockResolvedValue({
      note_id: 50,
      content: 'Bé bị ngứa tai sau khi tắm',
      created_at: new Date(),
      is_confirmed_by_doctor: false,
    });

    const result = await petService.addCustomerNote(
      { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
      100,
      'Bé bị ngứa tai sau khi tắm'
    );

    expect(result.note_id).toBe(50);
    expect(result.content).toBe('Bé bị ngứa tai sau khi tắm');
    expect(result.is_confirmed_by_doctor).toBe(false);
  });

  test('TC-12: uploadPetAvatar() lưu ảnh PNG hợp lệ từ binary Buffer và trả về URL chuẩn', async () => {
    // Valid 1x1 transparent PNG
    const pngBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64'
    );

    const result = await petService.uploadPetAvatar(
      { id: 10, user_id: 10, role_code: ROLES.KH },
      pngBuffer
    );

    expect(result.url).toMatch(/^\/api\/v1\/uploads\/pets\/pet-10-\d+-[a-f0-9]+\.png$/);
    expect(result.avatar_url).toBe(result.url);
    expect(result.mime_type).toBe('image/png');
    expect(result.size_bytes).toBe(pngBuffer.length);

    const savedPath = path.join(PET_UPLOADS_DIR, result.file_name);
    const stat = await fs.stat(savedPath);
    expect(stat.size).toBe(pngBuffer.length);
    await fs.unlink(savedPath);
  });

  test('TC-13: uploadPetAvatar() từ chối tệp không phải ảnh (400 INVALID_IMAGE_SIGNATURE)', async () => {
    const fakeBuffer = Buffer.from('this is definitely not an image file!');

    await expect(
      petService.uploadPetAvatar(
        { id: 10, user_id: 10, role_code: ROLES.KH },
        fakeBuffer
      )
    ).rejects.toMatchObject({ statusCode: 400, errorCode: 'INVALID_IMAGE_SIGNATURE' });
  });

  test('TC-14: uploadPetAvatar() từ chối ảnh vượt quá 5MB (413 IMAGE_TOO_LARGE)', async () => {
    const oversized = Buffer.alloc(MAX_PET_AVATAR_BYTES + 16);
    // Fake JPEG magic bytes
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;

    await expect(
      petService.uploadPetAvatar(
        { id: 10, user_id: 10, role_code: ROLES.KH },
        oversized
      )
    ).rejects.toMatchObject({ statusCode: 413, errorCode: 'IMAGE_TOO_LARGE' });
  });

  test('TC-15: POST /api/v1/pets/upload-avatar & GET /api/v1/uploads/pets/:file hoạt động end-to-end qua HTTP', async () => {
    const token = await JwtProvider.generateToken(
      { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
      env.JWT_ACCESS_SECRET,
      '1h'
    );
    const pngBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64'
    );

    const uploadRes = await request(app)
      .post('/api/v1/pets/upload-avatar')
      .set('Cookie', [`accessToken=${token}`])
      .set('Content-Type', 'image/png')
      .send(pngBuffer);

    expect(uploadRes.statusCode).toBe(201);
    expect(uploadRes.body.success).toBe(true);
    expect(uploadRes.body.data.url).toMatch(/^\/api\/v1\/uploads\/pets\/pet-10-\d+-[a-f0-9]+\.png$/);

    const uploadedUrl = uploadRes.body.data.url;
    const fileName = uploadRes.body.data.file_name;

    try {
      const fetchRes = await request(app).get(uploadedUrl);
      expect(fetchRes.statusCode).toBe(200);
      expect(fetchRes.headers['content-type']).toMatch(/image\/png/);
      expect(fetchRes.headers['cross-origin-resource-policy']).toBe('cross-origin');
      expect(Buffer.compare(fetchRes.body, pngBuffer)).toBe(0);
    } finally {
      await fs.unlink(path.join(PET_UPLOADS_DIR, fileName)).catch(() => {});
    }
  });

  test('TC-16: getPetDetail() trả kèm medical_records và prescriptions đầy đủ cho KH và Quản lý', async () => {
    mockPetRepo.findPetById.mockResolvedValue({
      pet_id: 100,
      species_id: 1,
      customer_id: 5,
      owner_user_id: 10,
      pet_name: 'Mochi',
      species_code: 'DOG',
      species_name: 'Chó',
      medical_locked: true,
      medical_locked_by_name: 'BS. Nguyễn Minh',
      medical_records: [
        {
          medical_record_id: 501,
          record_code: 'EMR-20261202-0001',
          pet_id: 100,
          appointment_id: 700,
          appointment_code: 'APT-700',
          doctor_user_id: 2,
          doctor_name: 'BS. Nguyễn Minh',
          visit_date: '2026-12-02',
          subjective_symptoms: 'Ho nhẹ',
          actual_weight_kg: 8.5,
          temperature_c: 38.6,
          assessment_diagnosis: 'Viêm họng nhẹ',
          severity_level: 'MILD',
        },
      ],
      prescriptions: [
        {
          prescription_id: 601,
          prescription_code: 'RX-20261202-0001',
          medical_record_id: 501,
          appointment_id: 700,
          pet_id: 100,
          customer_id: 5,
          doctor_user_id: 2,
          doctor_name: 'BS. Nguyễn Minh',
          prescribed_date: '2026-12-02',
          diagnosis: 'Viêm họng nhẹ',
          severity_level: 'MILD',
          max_refills: 1,
          used_refills: 0,
          prescription_status: 'ISSUED',
          items: [
            {
              prescription_item_id: 901,
              product_id: 15,
              product_name: 'Amoxicillin 250mg',
              quantity: 2,
              dosage: '1 viên/lần',
              duration_days: 5,
              unit_price_snapshot: 50000,
              instructions: 'Uống sau ăn',
              line_total: 100000,
            },
          ],
        },
      ],
    });

    const result = await petService.getPetDetail(
      { id: 10, user_id: 10, customer_id: 5, role_code: ROLES.KH },
      100
    );

    expect(result.medical_locked_by_name).toBe('BS. Nguyễn Minh');
    expect(result.medical_records).toHaveLength(1);
    expect(result.medical_records[0].assessment_diagnosis).toBe('Viêm họng nhẹ');
    expect(result.prescriptions).toHaveLength(1);
    expect(result.prescriptions[0].items).toHaveLength(1);
    expect(result.prescriptions[0].items[0].prescription_item_id).toBe(901);
    expect(result.prescriptions[0].items[0].quantity).toBe(2);
  });
});
