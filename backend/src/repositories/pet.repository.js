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
    const safePage = Math.max(1, Math.trunc(Number(page) || 1));
    const safeLimit = Math.max(1, Math.trunc(Number(limit) || 20));
    const safeOffset = (safePage - 1) * safeLimit;
    const includeHiddenFlag = includeHidden ? 1 : 0;
    const searchPattern = search && search.trim() ? `%${search.trim()}%` : null;

    const filterParams = [Number(customerId), includeHiddenFlag, searchPattern];

    const countSql = `
      SELECT COUNT(1) AS total
      FROM dbo.pets p
      LEFT JOIN dbo.pet_species s ON s.species_id = p.species_id
      LEFT JOIN dbo.pet_breeds b ON b.breed_id = p.breed_id
      WHERE p.customer_id = @0
        AND (@1 = 1 OR p.is_hidden = 0)
        AND (
          @2 IS NULL
          OR p.pet_name LIKE @2
          OR p.pet_code LIKE @2
          OR s.species_name LIKE @2
          OR b.breed_name LIKE @2
        )
    `;

    const countRows = await runner.query(countSql, filterParams);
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
      WHERE p.customer_id = @0
        AND (@1 = 1 OR p.is_hidden = 0)
        AND (
          @2 IS NULL
          OR p.pet_name LIKE @2
          OR p.pet_code LIKE @2
          OR s.species_name LIKE @2
          OR b.breed_name LIKE @2
        )
      ORDER BY p.created_at DESC
      OFFSET CAST(@3 AS INT) ROWS FETCH NEXT CAST(@4 AS INT) ROWS ONLY
    `;

    const items = await runner.query(querySql, [...filterParams, safeOffset, safeLimit]);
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
              p.medical_locked, p.medical_locked_by, ul.full_name AS medical_locked_by_name, p.medical_locked_at,
              p.is_hidden, p.hidden_reason, p.hidden_at, p.created_at, p.updated_at,
              s.species_code, s.species_name,
              b.breed_name,
              c.user_id AS owner_user_id
       FROM dbo.pets p
       LEFT JOIN dbo.pet_species s ON s.species_id = p.species_id
       LEFT JOIN dbo.pet_breeds b ON b.breed_id = p.breed_id
       LEFT JOIN dbo.customers c ON c.customer_id = p.customer_id
       LEFT JOIN dbo.users ul ON ul.user_id = p.medical_locked_by
       WHERE p.pet_id = @0`,
      [Number(petId)]
    );

    if (!petRows || petRows.length === 0) return null;
    const pet = petRows[0];

    if (!includeRelations) return pet;

    const [notes, weightLogs, healthSchedules, medicalRecords, rawPrescriptions, rxItems] =
      await Promise.all([
        runner.query(
          `SELECT n.customer_note_id AS note_id, n.customer_note_id, n.content, n.created_at,
                  n.is_confirmed_by_doctor, n.merged_target_field, n.confirmed_by_doctor_id,
                  u_doc.full_name AS confirmed_by_doctor_name, n.confirmed_at
           FROM dbo.pet_customer_notes n
           LEFT JOIN dbo.users u_doc ON u_doc.user_id = n.confirmed_by_doctor_id
           WHERE n.pet_id = @0
           ORDER BY n.created_at DESC`,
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
          `SELECT phs.health_schedule_id, phs.medical_record_id, phs.schedule_type, phs.title,
                  CONVERT(VARCHAR(10), phs.performed_date, 23) AS performed_date,
                  CONVERT(VARCHAR(10), phs.next_due_date, 23) AS next_due_date,
                  phs.reminder_status, phs.notes, phs.created_at,
                  phs.created_by_user_id, u.full_name AS created_by_name
           FROM dbo.pet_health_schedules phs
           LEFT JOIN dbo.users u ON u.user_id = phs.created_by_user_id
           WHERE phs.pet_id = @0
           ORDER BY COALESCE(phs.next_due_date, phs.performed_date) DESC, phs.created_at DESC`,
          [Number(petId)]
        ),
        runner.query(
          `SELECT mr.medical_record_id, mr.record_code, mr.pet_id, mr.appointment_id,
                  a.appointment_code, mr.doctor_user_id, u.full_name AS doctor_name,
                  CONVERT(VARCHAR(10), mr.visit_date, 23) AS visit_date,
                  mr.subjective_symptoms, mr.objective_findings,
                  mr.actual_weight_kg, mr.temperature_c, mr.assessment_diagnosis,
                  mr.severity_level, mr.plan_treatment, mr.doctor_advice,
                  mr.care_notes_for_staff,
                  CONVERT(VARCHAR(10), mr.follow_up_date, 23) AS follow_up_date,
                  mr.created_at
           FROM dbo.medical_records mr
           LEFT JOIN dbo.users u ON u.user_id = mr.doctor_user_id
           LEFT JOIN dbo.appointments a ON a.appointment_id = mr.appointment_id
           WHERE mr.pet_id = @0
           ORDER BY mr.visit_date DESC, mr.medical_record_id DESC`,
          [Number(petId)]
        ),
        runner.query(
          `SELECT pr.prescription_id, pr.prescription_code, pr.medical_record_id,
                  pr.appointment_id, a.appointment_code, pr.pet_id, pr.customer_id, pr.doctor_user_id,
                  u.full_name AS doctor_name,
                  CONVERT(VARCHAR(10), pr.prescribed_date, 23) AS prescribed_date,
                  pr.severity_level, pr.max_refills, pr.used_refills, pr.prescription_status, pr.notes,
                  pr.counter_payment_status, pr.counter_paid_at, pr.created_at,
                  mr.assessment_diagnosis AS diagnosis
           FROM dbo.prescriptions pr
           LEFT JOIN dbo.users u ON u.user_id = pr.doctor_user_id
           LEFT JOIN dbo.medical_records mr ON mr.medical_record_id = pr.medical_record_id
           LEFT JOIN dbo.appointments a ON a.appointment_id = pr.appointment_id
           WHERE pr.pet_id = @0
           ORDER BY pr.prescribed_date DESC, pr.prescription_id DESC`,
          [Number(petId)]
        ),
        runner.query(
          `SELECT pi.prescription_item_id, pi.prescription_id, pi.product_id,
                  prod.product_code, prod.product_name, prod.unit_name AS unit,
                  prod.stock_quantity,
                  pi.quantity, pi.dosage, pi.duration_days, pi.unit_price_snapshot,
                  pi.usage_instructions AS instructions,
                  (pi.quantity * pi.unit_price_snapshot) AS line_total
           FROM dbo.prescription_items pi
           JOIN dbo.prescriptions pr ON pr.prescription_id = pi.prescription_id
           JOIN dbo.products prod ON prod.product_id = pi.product_id
           WHERE pr.pet_id = @0
           ORDER BY pi.prescription_item_id ASC`,
          [Number(petId)]
        ),
      ]);

    const itemsByRx = new Map();
    for (const item of rxItems || []) {
      const key = Number(item.prescription_id);
      if (!itemsByRx.has(key)) itemsByRx.set(key, []);
      itemsByRx.get(key).push(item);
    }

    const prescriptions = (rawPrescriptions || []).map((rx) => {
      const rxLineItems = itemsByRx.get(Number(rx.prescription_id)) || [];
      return {
        ...rx,
        items: rxLineItems,
        total_amount: rxLineItems.reduce((sum, it) => sum + Number(it.line_total || 0), 0),
      };
    });

    return {
      ...pet,
      customer_notes: notes || [],
      weight_logs: weightLogs || [],
      health_schedules: healthSchedules || [],
      medical_records: medicalRecords || [],
      prescriptions,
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
    const hasNeutered = patch.neutered_status !== undefined || patch.is_neutered !== undefined;

    const updateSql = `
      UPDATE dbo.pets
      SET updated_at = SYSDATETIME(),
          pet_name = CASE WHEN @1 = 1 THEN @2 ELSE pet_name END,
          species_id = CASE WHEN @3 = 1 THEN CAST(@4 AS INT) ELSE species_id END,
          breed_id = CASE WHEN @5 = 1 THEN CAST(@6 AS INT) ELSE breed_id END,
          custom_breed_name = CASE WHEN @7 = 1 THEN @8 ELSE custom_breed_name END,
          gender = CASE WHEN @9 = 1 THEN @10 ELSE gender END,
          birth_date = CASE WHEN @11 = 1 THEN TRY_CONVERT(DATE, @12) ELSE birth_date END,
          estimated_age_months = CASE WHEN @13 = 1 THEN CAST(@14 AS INT) ELSE estimated_age_months END,
          coat_color = CASE WHEN @15 = 1 THEN @16 ELSE coat_color END,
          avatar_url = CASE WHEN @17 = 1 THEN @18 ELSE avatar_url END,
          weight_kg = CASE WHEN @19 = 1 THEN CAST(@20 AS DECIMAL(6,2)) ELSE weight_kg END,
          allergies = CASE WHEN @21 = 1 THEN @22 ELSE allergies END,
          special_behaviors = CASE WHEN @23 = 1 THEN @24 ELSE special_behaviors END,
          neutered_status = CASE WHEN @25 = 1 THEN @26 ELSE neutered_status END
      WHERE pet_id = @0
    `;

    const params = [
      Number(petId),
      patch.pet_name !== undefined ? 1 : 0,
      patch.pet_name ?? null,
      patch.species_id !== undefined ? 1 : 0,
      patch.species_id !== undefined ? Number(patch.species_id) : null,
      patch.breed_id !== undefined ? 1 : 0,
      patch.breed_id ? Number(patch.breed_id) : null,
      patch.custom_breed_name !== undefined ? 1 : 0,
      patch.custom_breed_name ?? null,
      patch.gender !== undefined ? 1 : 0,
      patch.gender !== undefined ? normalizeGender(patch.gender) : null,
      patch.birth_date !== undefined ? 1 : 0,
      patch.birth_date || null,
      patch.estimated_age_months !== undefined ? 1 : 0,
      patch.estimated_age_months ? Number(patch.estimated_age_months) : null,
      patch.coat_color !== undefined ? 1 : 0,
      patch.coat_color ?? null,
      patch.avatar_url !== undefined ? 1 : 0,
      patch.avatar_url ?? null,
      patch.weight_kg !== undefined ? 1 : 0,
      patch.weight_kg ? Number(patch.weight_kg) : null,
      patch.allergies !== undefined ? 1 : 0,
      patch.allergies ?? null,
      patch.special_behaviors !== undefined ? 1 : 0,
      patch.special_behaviors ?? null,
      hasNeutered ? 1 : 0,
      hasNeutered ? normalizeNeutered(patch.neutered_status, patch.is_neutered) : null,
    ];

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
   * 📌 Kiểm tra xem thú cưng có lịch hẹn đang diễn ra hoặc hóa đơn chưa thu tiền không
   * Module 1: "Chặn cứng ẩn nếu bé đang có lịch hẹn ở trạng thái CHECKED_IN / IN_PROGRESS, hoặc ca COMPLETED còn hóa đơn chưa thu tiền."
   */
  async checkActiveAppointments(petId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT TOP 1 appointment_id, appointment_status, payment_status
       FROM dbo.appointments
       WHERE pet_id = @0
         AND (
           appointment_status IN (N'CHECKED_IN', N'IN_PROGRESS')
           OR (appointment_status = N'COMPLETED' AND payment_status = N'UNPAID')
         )`,
      [Number(petId)]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * 📌 Lấy danh sách lịch hẹn sắp tới (HOLDING / CONFIRMED / NEEDS_REASSIGNMENT) để hủy khi ẩn thú cưng
   */
  async getUpcomingAppointments(petId, manager = null) {
    const runner = manager || this.dataSource;
    return await runner.query(
      `SELECT appointment_id, appointment_code, scheduled_at, appointment_status,
              payment_timing, payment_status, final_total_amount, voucher_id, user_voucher_id
       FROM dbo.appointments
       WHERE pet_id = @0
         AND appointment_status IN (N'HOLDING', N'CONFIRMED', N'NEEDS_REASSIGNMENT')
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
