// Author: ToanNgoDev & Animora Team (Group 14)
import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import {
  PetSpeciesEntity,
  PetBreedEntity,
  PetEntity,
  PetCustomerNoteEntity,
  PetWeightLogEntity,
  PetHealthScheduleEntity,
  PetMedicalUpdateProposalEntity,
} from '../entities/pet.entity.js';
import { CustomerEntity, UserEntity } from '../entities/user.entity.js';

const normalizeGender = (gender) => {
  if (!gender) return 'UNKNOWN';
  const upper = String(gender).trim().toUpperCase();
  if (upper === 'MALE' || upper === 'FEMALE') return upper;
  return 'UNKNOWN';
};

const normalizeNeutered = (status, isNeutered) => {
  if (isNeutered === true) return 'NEUTERED';
  if (isNeutered === false) return 'INTACT';
  if (!status) return 'UNKNOWN';
  const upper = String(status).trim().toUpperCase();
  if (upper === 'NEUTERED' || upper === 'INTACT') return upper;
  return 'UNKNOWN';
};

/**
 * 📌 CHỖ NÀY LÀM GÌ: Tự động tạo mã thú cưng chuẩn PET-YYYYMMDD-XXXX
 */
const generatePetCode = () => {
  const dateStr = dayjs().format('YYYYMMDD');
  const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `PET-${dateStr}-${randomSuffix}`;
};

/**
 * 📌 CHỖ NÀY LÀM GÌ: Lớp PetRepository tương tác trực tiếp CSDL Animora v1.5
 * Tuyệt đối không dùng mock data, mọi truy vấn đều trên SQL Server thật
 */
class PetRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  getRepo(entity, manager = null) {
    return manager ? manager.getRepository(entity) : this.dataSource.getRepository(entity);
  }

  /**
   * 📌 Tìm hoặc tạo hồ sơ khách hàng từ user_id
   */
  async resolveCustomerByUserId(userId, manager = null) {
    const custRepo = this.getRepo(CustomerEntity, manager);
    let customer = await custRepo.findOne({ where: { user_id: Number(userId) } });
    if (customer) return customer;

    const user = await this.getRepo(UserEntity, manager).findOne({
      where: { user_id: Number(userId) },
    });
    if (!user) return null;

    customer = await custRepo.save(
      custRepo.create({
        user_id: Number(userId),
        is_walk_in: false,
        is_postpaid_locked: false,
      })
    );
    return customer;
  }

  /**
   * 📌 Lấy danh sách 4 loài cố định và các giống thú cưng
   */
  async findAllSpeciesWithBreeds() {
    const [speciesList, breeds] = await Promise.all([
      this.getRepo(PetSpeciesEntity).find({
        where: { is_active: true },
        order: { species_id: 'ASC' },
      }),
      this.getRepo(PetBreedEntity).find({
        where: { is_active: true },
        order: { breed_id: 'ASC' },
      }),
    ]);

    const breedsBySpecies = new Map();
    for (const b of breeds) {
      const key = Number(b.species_id);
      if (!breedsBySpecies.has(key)) breedsBySpecies.set(key, []);
      breedsBySpecies.get(key).push(b);
    }

    return speciesList.map((sp) => ({
      ...sp,
      breeds: breedsBySpecies.get(Number(sp.species_id)) || [],
    }));
  }

  /**
   * 📌 Phân giải loài (4 loài chuẩn: DOG, CAT, RODENT, RABBIT) và giống
   */
  async resolveSpeciesAndBreed({ species_id, species, species_code, breed_id, breed }, manager = null) {
    const spRepo = this.getRepo(PetSpeciesEntity, manager);
    const brRepo = this.getRepo(PetBreedEntity, manager);

    let speciesRow = null;
    if (species_id) {
      speciesRow = await spRepo.findOne({ where: { species_id: Number(species_id), is_active: true } });
    } else if (species_code) {
      speciesRow = await spRepo.findOne({ where: { species_code: String(species_code).trim().toUpperCase(), is_active: true } });
    } else if (species) {
      const spTrim = String(species).trim();
      speciesRow = await spRepo.findOne({ where: { species_name: spTrim, is_active: true } });
      if (!speciesRow) {
        speciesRow = await spRepo.findOne({ where: { species_code: spTrim.toUpperCase(), is_active: true } });
      }
      if (!speciesRow) {
        const lower = spTrim.toLowerCase();
        const aliasMap = {
          'chó': 'DOG', 'cho': 'DOG', 'dog': 'DOG',
          'mèo': 'CAT', 'meo': 'CAT', 'cat': 'CAT',
          'chuột': 'RODENT', 'chuot': 'RODENT', 'hamster': 'RODENT', 'rodent': 'RODENT',
          'thỏ': 'RABBIT', 'tho': 'RABBIT', 'rabbit': 'RABBIT',
        };
        const mappedCode = aliasMap[lower];
        if (mappedCode) {
          speciesRow = await spRepo.findOne({ where: { species_code: mappedCode, is_active: true } });
        }
      }
    }

    if (!speciesRow) return { speciesId: null, breedId: null, speciesRow: null };

    let resolvedBreedId = null;
    let customBreedName = null;

    if (breed_id) {
      const br = await brRepo.findOne({
        where: { breed_id: Number(breed_id), species_id: Number(speciesRow.species_id), is_active: true },
      });
      if (br) resolvedBreedId = Number(br.breed_id);
    } else if (breed && String(breed).trim()) {
      const breedName = String(breed).trim();
      const br = await brRepo.findOne({
        where: { species_id: Number(speciesRow.species_id), breed_name: breedName, is_active: true },
      });
      if (br) {
        resolvedBreedId = Number(br.breed_id);
      } else {
        // Lưu là custom_breed_name nếu chưa có trong danh mục giống chuẩn
        customBreedName = breedName;
      }
    }

    return {
      speciesId: Number(speciesRow.species_id),
      breedId: resolvedBreedId,
      customBreedName,
      speciesRow,
    };
  }

  /**
   * 📌 Tìm danh sách thú cưng của khách hàng (mặc định chỉ lấy thú cưng đang hoạt động is_hidden = 0)
   */
  async findPetsByCustomerId(customerId, { page = 1, limit = 20, search = '', includeHidden = false } = {}, manager = null) {
    const runner = manager || this.dataSource;
    const offset = (page - 1) * limit;

    const baseWhere = ['p.customer_id = @0'];
    const params = [Number(customerId)];
    let paramIndex = 1;

    if (!includeHidden) {
      baseWhere.push('p.is_hidden = 0');
    }

    if (search && search.trim()) {
      baseWhere.push(`(p.pet_name LIKE @${paramIndex} OR p.pet_code LIKE @${paramIndex} OR s.species_name LIKE @${paramIndex} OR b.breed_name LIKE @${paramIndex})`);
      params.push(`%${search.trim()}%`);
      paramIndex++;
    }

    const whereClause = baseWhere.join(' AND ');

    const countSql = `
      SELECT COUNT(1) AS total
      FROM dbo.pets p
      LEFT JOIN dbo.pet_species s ON s.species_id = p.species_id
      LEFT JOIN dbo.pet_breeds b ON b.breed_id = p.breed_id
      WHERE ${whereClause}
    `;

    const countRows = await runner.query(countSql, params);
    const totalItems = Number(countRows[0]?.total || 0);

    const querySql = `
      SELECT p.pet_id, p.pet_code, p.customer_id, p.species_id, p.breed_id, p.custom_breed_name,
             p.pet_name, p.gender, p.birth_date, p.estimated_age_months, p.coat_color, p.avatar_url,
             p.weight_kg, p.weight_source, p.allergies, p.special_behaviors, p.neutered_status,
             p.medical_locked, p.medical_locked_by, p.medical_locked_at,
             p.is_hidden, p.hidden_reason, p.created_at, p.updated_at,
             s.species_code, s.species_name,
             b.breed_name,
             c.user_id AS owner_user_id
      FROM dbo.pets p
      LEFT JOIN dbo.pet_species s ON s.species_id = p.species_id
      LEFT JOIN dbo.pet_breeds b ON b.breed_id = p.breed_id
      LEFT JOIN dbo.customers c ON c.customer_id = p.customer_id
      WHERE ${whereClause}
      ORDER BY p.created_at DESC
      OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY
    `;

    const items = await runner.query(querySql, params);
    return { items, totalItems };
  }

  /**
   * 📌 Chi tiết thú cưng theo pet_id kèm ghi chú, lịch sử cân nặng, sổ sức khỏe
   */
  async findPetById(petId, includeRelations = true, manager = null) {
    const runner = manager || this.dataSource;
    const petRows = await runner.query(
      `SELECT p.pet_id, p.pet_code, p.customer_id, p.species_id, p.breed_id, p.custom_breed_name,
              p.pet_name, p.gender, p.birth_date, p.estimated_age_months, p.coat_color, p.avatar_url,
              p.weight_kg, p.weight_source, p.allergies, p.special_behaviors, p.neutered_status,
              p.medical_locked, p.medical_locked_by, p.medical_locked_at,
              p.is_hidden, p.hidden_reason, p.hidden_at, p.created_at, p.updated_at,
              s.species_code, s.species_name,
              b.breed_name,
              c.user_id AS owner_user_id
       FROM dbo.pets p
       LEFT JOIN dbo.pet_species s ON s.species_id = p.species_id
       LEFT JOIN dbo.pet_breeds b ON b.breed_id = p.breed_id
       LEFT JOIN dbo.customers c ON c.customer_id = p.customer_id
       WHERE p.pet_id = @0`,
      [Number(petId)]
    );

    if (!petRows || petRows.length === 0) return null;
    const pet = petRows[0];

    if (!includeRelations) return pet;

    const [notes, weightLogs, healthSchedules] = await Promise.all([
      runner.query(
        `SELECT customer_note_id AS note_id, customer_note_id, content, created_at, is_confirmed_by_doctor, merged_target_field
         FROM dbo.pet_customer_notes
         WHERE pet_id = @0
         ORDER BY created_at DESC`,
        [Number(petId)]
      ),
      runner.query(
        `SELECT weight_log_id, appointment_id, weight_kg, measurement_source, recorded_by_role, note, recorded_at
         FROM dbo.pet_weight_logs
         WHERE pet_id = @0
         ORDER BY recorded_at DESC`,
        [Number(petId)]
      ),
      runner.query(
        `SELECT health_schedule_id, schedule_type, title, performed_date, next_due_date, reminder_status, notes, created_at
         FROM dbo.pet_health_schedules
         WHERE pet_id = @0
         ORDER BY next_due_date ASC, created_at DESC`,
        [Number(petId)]
      ),
    ]);

    return {
      ...pet,
      customer_notes: notes || [],
      weight_logs: weightLogs || [],
      health_schedules: healthSchedules || [],
    };
  }

  /**
   * 📌 Tạo hồ sơ thú cưng mới trong dbo.pets
   */
  async createPet(data, manager = null) {
    const runner = manager || this.dataSource;
    const petCode = data.pet_code || generatePetCode();
    const gender = normalizeGender(data.gender);
    const neutered = normalizeNeutered(data.neutered_status, data.is_neutered);

    const insertSql = `
      INSERT INTO dbo.pets (
        pet_code, customer_id, species_id, breed_id, custom_breed_name,
        pet_name, gender, birth_date, estimated_age_months, coat_color, avatar_url,
        weight_kg, weight_source, allergies, special_behaviors, neutered_status,
        medical_locked, is_hidden, created_by_user_id, created_at, updated_at
      )
      OUTPUT INSERTED.pet_id
      VALUES (
        @0, @1, @2, @3, @4,
        @5, @6, @7, @8, @9, @10,
        @11, @12, @13, @14, @15,
        0, 0, @16, SYSDATETIME(), SYSDATETIME()
      )
    `;

    const result = await runner.query(insertSql, [
      petCode,
      Number(data.customer_id),
      Number(data.species_id),
      data.breed_id ? Number(data.breed_id) : null,
      data.custom_breed_name || null,
      data.pet_name,
      gender,
      data.birth_date || null,
      data.estimated_age_months ? Number(data.estimated_age_months) : null,
      data.coat_color || null,
      data.avatar_url || null,
      data.weight_kg !== undefined && data.weight_kg !== null ? Number(data.weight_kg) : null,
      data.weight_source || 'CUSTOMER_DECLARED',
      data.allergies || null,
      data.special_behaviors || null,
      neutered,
      Number(data.created_by_user_id),
    ]);

    const newPetId = result[0]?.pet_id;

    // Ghi nhật ký biến thiên cân nặng ban đầu nếu có khai báo cân nặng
    if (data.weight_kg !== undefined && data.weight_kg !== null) {
      await runner.query(
        `INSERT INTO dbo.pet_weight_logs (pet_id, weight_kg, measurement_source, recorded_by_user_id, recorded_by_role, note, recorded_at)
         VALUES (@0, @1, N'INITIAL_DECLARED', @2, N'KH', N'Khai báo ban đầu khi tạo hồ sơ', SYSDATETIME())`,
        [newPetId, Number(data.weight_kg), Number(data.created_by_user_id)]
      );
    }

    // Ghi nhận ghi chú ban đầu của khách nếu có
    if (data.general_notes || data.notes) {
      const noteContent = data.general_notes || data.notes;
      await runner.query(
        `INSERT INTO dbo.pet_customer_notes (pet_id, content, created_by_user_id, created_at)
         VALUES (@0, @1, @2, SYSDATETIME())`,
        [newPetId, noteContent, Number(data.created_by_user_id)]
      );
    }

    return await this.findPetById(newPetId, true, manager);
  }

  /**
   * 📌 Cập nhật hồ sơ thú cưng
   */
  async updatePet(petId, patch, manager = null) {
    const runner = manager || this.dataSource;
    const setClauses = ['updated_at = SYSDATETIME()'];
    const params = [Number(petId)];
    let paramIndex = 1;

    if (patch.pet_name !== undefined) {
      setClauses.push(`pet_name = @${paramIndex}`);
      params.push(patch.pet_name);
      paramIndex++;
    }
    if (patch.species_id !== undefined) {
      setClauses.push(`species_id = @${paramIndex}`);
      params.push(Number(patch.species_id));
      paramIndex++;
    }
    if (patch.breed_id !== undefined) {
      setClauses.push(`breed_id = @${paramIndex}`);
      params.push(patch.breed_id ? Number(patch.breed_id) : null);
      paramIndex++;
    }
    if (patch.custom_breed_name !== undefined) {
      setClauses.push(`custom_breed_name = @${paramIndex}`);
      params.push(patch.custom_breed_name);
      paramIndex++;
    }
    if (patch.gender !== undefined) {
      setClauses.push(`gender = @${paramIndex}`);
      params.push(normalizeGender(patch.gender));
      paramIndex++;
    }
    if (patch.birth_date !== undefined) {
      setClauses.push(`birth_date = @${paramIndex}`);
      params.push(patch.birth_date);
      paramIndex++;
    }
    if (patch.estimated_age_months !== undefined) {
      setClauses.push(`estimated_age_months = @${paramIndex}`);
      params.push(patch.estimated_age_months ? Number(patch.estimated_age_months) : null);
      paramIndex++;
    }
    if (patch.coat_color !== undefined) {
      setClauses.push(`coat_color = @${paramIndex}`);
      params.push(patch.coat_color);
      paramIndex++;
    }
    if (patch.avatar_url !== undefined) {
      setClauses.push(`avatar_url = @${paramIndex}`);
      params.push(patch.avatar_url);
      paramIndex++;
    }

    // 4 trường y tế (nếu được phép sửa khi medical_locked = 0)
    if (patch.weight_kg !== undefined) {
      setClauses.push(`weight_kg = @${paramIndex}`);
      params.push(patch.weight_kg ? Number(patch.weight_kg) : null);
      paramIndex++;
    }
    if (patch.allergies !== undefined) {
      setClauses.push(`allergies = @${paramIndex}`);
      params.push(patch.allergies);
      paramIndex++;
    }
    if (patch.special_behaviors !== undefined) {
      setClauses.push(`special_behaviors = @${paramIndex}`);
      params.push(patch.special_behaviors);
      paramIndex++;
    }
    if (patch.neutered_status !== undefined || patch.is_neutered !== undefined) {
      setClauses.push(`neutered_status = @${paramIndex}`);
      params.push(normalizeNeutered(patch.neutered_status, patch.is_neutered));
      paramIndex++;
    }

    const updateSql = `
      UPDATE dbo.pets
      SET ${setClauses.join(', ')}
      WHERE pet_id = @0
    `;

    await runner.query(updateSql, params);

    // Nếu cập nhật cân nặng, ghi nhận vào dbo.pet_weight_logs
    if (patch.weight_kg !== undefined && patch.weight_kg !== null && patch.updated_by_user_id) {
      await runner.query(
        `INSERT INTO dbo.pet_weight_logs (pet_id, weight_kg, measurement_source, recorded_by_user_id, recorded_by_role, note, recorded_at)
         VALUES (@0, @1, N'INITIAL_DECLARED', @2, N'KH', N'Khách hàng cập nhật cân nặng', SYSDATETIME())`,
        [Number(petId), Number(patch.weight_kg), Number(patch.updated_by_user_id)]
      );
    }

    return await this.findPetById(petId, true, manager);
  }

  /**
   * 📌 Thêm ghi chú mới từ khách hàng (dbo.pet_customer_notes)
   */
  async addCustomerNote(petId, userId, content, manager = null) {
    const runner = manager || this.dataSource;
    const insertSql = `
      INSERT INTO dbo.pet_customer_notes (pet_id, content, created_by_user_id, created_at, is_confirmed_by_doctor)
      OUTPUT INSERTED.customer_note_id AS note_id, INSERTED.customer_note_id, INSERTED.content, INSERTED.created_at, INSERTED.is_confirmed_by_doctor
      VALUES (@0, @1, @2, SYSDATETIME(), 0)
    `;
    const rows = await runner.query(insertSql, [Number(petId), content, Number(userId)]);
    return rows[0];
  }

  /**
   * 📌 Kiểm tra xem thú cưng có lịch hẹn đang diễn ra hoặc chưa thanh toán không
   * Module 1: "Chặn cứng ẩn nếu bé đang có lịch hẹn ở trạng thái Đã đến hoặc Đang làm, hoặc còn hóa đơn dịch vụ chưa thu tiền."
   */
  async checkActiveAppointments(petId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT TOP 1 appointment_id, appointment_status, payment_status
       FROM dbo.appointments
       WHERE pet_id = @0
         AND (
           appointment_status IN (N'ARRIVED', N'IN_PROGRESS')
           OR (appointment_status NOT IN (N'CANCELLED', N'NO_SHOW', N'COMPLETED') AND payment_status = N'UNPAID')
         )`,
      [Number(petId)]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * 📌 Lấy danh sách lịch hẹn sắp tới (HOLD / CONFIRMED) để cảnh báo khi ẩn
   */
  async getUpcomingAppointments(petId, manager = null) {
    const runner = manager || this.dataSource;
    return await runner.query(
      `SELECT appointment_id, appointment_code, scheduled_at, appointment_status, payment_status
       FROM dbo.appointments
       WHERE pet_id = @0
         AND appointment_status IN (N'HOLD', N'CONFIRMED')
         AND scheduled_at >= SYSDATETIME()
       ORDER BY scheduled_at ASC`,
      [Number(petId)]
    );
  }

  /**
   * 📌 Ẩn thú cưng (Xóa mềm - Module 1)
   */
  async hidePet(petId, userId, reason, manager = null) {
    const runner = manager || this.dataSource;
    await runner.query(
      `UPDATE dbo.pets
       SET is_hidden = 1,
           hidden_reason = @1,
           hidden_by_user_id = @2,
           hidden_at = SYSDATETIME(),
           updated_at = SYSDATETIME()
       WHERE pet_id = @0`,
      [Number(petId), reason, Number(userId)]
    );
    return await this.findPetById(petId, false, manager);
  }
}

export default new PetRepository();
