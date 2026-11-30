// Author: ToanNgoDev & Animora Team (Group 14)
import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import { PetService } from '../../src/services/pet.service.js';
import { ROLES } from '../../src/utils/constants.js';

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
});
