// Author: ToanNgoDev & Animora Team (Group 14)
import { jest } from '@jest/globals';
import { DoctorService } from '../../src/services/doctor.service.js';

describe('Doctor Service Unit Tests (Animora v1.5 Specification)', () => {
  let mockRepo;
  let service;

  beforeEach(() => {
    mockRepo = {
      findDoctorAppointments: jest.fn(),
      findAppointmentById: jest.fn(),
      updateExecutionItem: jest.fn(),
      findAppointmentStockUsage: jest.fn(),
      findMedicalRecordByAppointmentId: jest.fn(),
      findMedicalRecordsByPetId: jest.fn(),
      findMedicalRecordById: jest.fn(),
      insertMedicalRecord: jest.fn(),
      updateMedicalRecord: jest.fn(),
      findProductById: jest.fn(),
      insertPrescription: jest.fn(),
      insertPrescriptionItem: jest.fn(),
      findPrescriptionById: jest.fn(),
      findPrescriptionsByDoctor: jest.fn(),
      findPetBasicById: jest.fn(),
      insertDoctorPetWeightLog: jest.fn(),
      confirmPetCustomerNote: jest.fn(),
      updateDoctorPetMedical: jest.fn(),
      decrementProductStock: jest.fn(),
      recordStockMovement: jest.fn(),
      insertHealthSchedule: jest.fn(),
      syncHealthSchedulesFromMedicalRecord: jest.fn().mockResolvedValue([]),
      findHealthSchedulesByPetId: jest.fn().mockResolvedValue([]),
      findPetAuditLogs: jest.fn().mockResolvedValue([]),
      insertWarehouseProposal: jest.fn(),
      findWarehouseProposalsByDoctor: jest.fn(),
      findPreferredAppointmentsOnDate: jest.fn(),
      countDoctorApprovedLeavesInMonth: jest.fn(),
      insertDoctorLeaveRequest: jest.fn(),
      findDoctorLeaveRequests: jest.fn(),
      runTransaction: jest.fn(async (cb) => await cb({ query: jest.fn().mockResolvedValue([]) })),
    };
    service = new DoctorService(mockRepo);
  });

  // ==========================================
  // MODULE 1: SHIFT & APPOINTMENTS
  // ==========================================
  describe('Module 1: Shift & Appointments', () => {
    test('TC-1: getAppointments() trả về danh sách ca khám của bác sĩ', async () => {
      mockRepo.findDoctorAppointments.mockResolvedValue([
        { appointment_id: 1, is_preferred_staff: 1, appointment_status: 'CONFIRMED' },
        { appointment_id: 2, is_preferred_staff: 0, appointment_status: 'CONFIRMED' },
      ]);

      const res = await service.getAppointments(10, { date: '2026-11-26' });
      expect(res).toHaveLength(2);
      expect(mockRepo.findDoctorAppointments).toHaveBeenCalledWith({
        doctorUserId: 10,
        date: '2026-11-26',
        status: undefined,
        isPreferredStaff: undefined,
      });
    });

    test('TC-2: getAppointmentById() ném 404 nếu không tìm thấy lịch hẹn', async () => {
      mockRepo.findAppointmentById.mockResolvedValue(null);

      await expect(service.getAppointmentById(999, 10)).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-3: getAppointmentById() ném 403 nếu bác sĩ không được phân công ca này', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 1,
        items: [{ assigned_staff_user_id: 20 }],
      });

      await expect(service.getAppointmentById(1, 10)).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    test('TC-4: startAppointment() ném 400 nếu ca khám đã hoàn thành hoặc hủy', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 1,
        appointment_status: 'COMPLETED',
        items: [{ assigned_staff_user_id: 10 }],
      });

      await expect(service.startAppointment(1, 10)).rejects.toMatchObject({
        statusCode: 400,
      });
    });

    test('TC-5: startAppointment() cập nhật trạng thái sang IN_PROGRESS thành công', async () => {
      mockRepo.findAppointmentById
        .mockResolvedValueOnce({
          appointment_id: 1,
          appointment_status: 'CHECKED_IN',
          items: [{ appointment_item_id: 7, assigned_staff_user_id: 10, service_kind: 'MEDICAL', item_status: 'WAITING', sequence_order: 1 }],
        })
        .mockResolvedValueOnce({
          appointment_id: 1,
          appointment_status: 'IN_PROGRESS',
          items: [{ assigned_staff_user_id: 10 }],
        });

      const res = await service.startAppointment(1, 10);
      expect(res.appointment_status).toBe('IN_PROGRESS');
      expect(mockRepo.updateExecutionItem).toHaveBeenCalledWith(7, 'IN_PROGRESS', expect.anything());
    });
  });

  // ==========================================
  // MODULE 2: MEDICAL RECORDS (SOAP)
  // ==========================================
  describe('Module 2: Medical Records (SOAP)', () => {
    test('TC-6: getMedicalRecordByAppointment() ném 404 khi chưa có bệnh án', async () => {
      mockRepo.findMedicalRecordByAppointmentId.mockResolvedValue(null);

      await expect(service.getMedicalRecordByAppointment(1)).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-7: createMedicalRecord() ném 409 nếu lịch hẹn đã có bệnh án điện tử', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 1,
        pet_id: 5,
        items: [{ assigned_staff_user_id: 10 }],
      });
      mockRepo.findMedicalRecordByAppointmentId.mockResolvedValue({
        medical_record_id: 50,
        record_code: 'EMR-20261125-0001',
      });

      await expect(
        service.createMedicalRecord(
          {
            appointmentId: 1,
            actualWeightKg: 4.5,
            temperatureC: 38.5,
            assessmentDiagnosis: 'Viêm da dị ứng',
            severityLevel: 'MILD',
          },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    test('TC-8: createMedicalRecord() lập bệnh án SOAP thành công và cập nhật cân nặng pet', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 1,
        pet_id: 5,
        items: [{ assigned_staff_user_id: 10 }],
      });
      mockRepo.findMedicalRecordByAppointmentId.mockResolvedValue(null);
      mockRepo.insertMedicalRecord.mockResolvedValue(88);
      mockRepo.findMedicalRecordById.mockResolvedValue({
        medical_record_id: 88,
        record_code: 'EMR-20261125-8888',
        actual_weight_kg: 5.2,
        temperature_c: 38.8,
        assessment_diagnosis: 'Viêm tai giữa',
        severity_level: 'MILD',
        care_notes_for_staff: 'Tránh để nước vào tai khi tắm',
      });

      const res = await service.createMedicalRecord(
        {
          appointmentId: 1,
          subjectiveSymptoms: 'Gãi tai liên tục',
          objectiveFindings: 'Tai đỏ, có mủ nhẹ',
          actualWeightKg: 5.2,
          temperatureC: 38.8,
          assessmentDiagnosis: 'Viêm tai giữa',
          severityLevel: 'MILD',
          careNotesForStaff: 'Tránh để nước vào tai khi tắm',
        },
        10
      );

      expect(res.medical_record_id).toBe(88);
      expect(mockRepo.insertMedicalRecord).toHaveBeenCalled();
    });

    test('TC-9: updateMedicalRecord() ném 403 khi bác sĩ khác cố tình sửa bệnh án', async () => {
      mockRepo.findMedicalRecordById.mockResolvedValue({
        medical_record_id: 88,
        doctor_user_id: 20, // Bác sĩ khác
      });

      await expect(
        service.updateMedicalRecord(88, { assessmentDiagnosis: 'Chẩn đoán mới' }, 10)
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    test('TC-10: updateMedicalRecord() cập nhật bệnh án thành công', async () => {
      mockRepo.findMedicalRecordById.mockResolvedValue({
        medical_record_id: 88,
        doctor_user_id: 10,
      });
      mockRepo.updateMedicalRecord.mockResolvedValue({
        medical_record_id: 88,
        assessment_diagnosis: 'Chẩn đoán đã cập nhật',
      });

      const res = await service.updateMedicalRecord(88, { assessmentDiagnosis: 'Chẩn đoán đã cập nhật' }, 10);
      expect(res.assessment_diagnosis).toBe('Chẩn đoán đã cập nhật');
    });
  });

  // ==========================================
  // MODULE 3: PRESCRIPTIONS & CLINICAL SUPPLIES
  // ==========================================
  describe('Module 3: Prescriptions & Clinical Supplies', () => {
    test('TC-11: createPrescription() CHẶN CỨNG khi ca SEVERE có maxRefills > 0 (Quy chuẩn v1.5)', async () => {
      mockRepo.findMedicalRecordById.mockResolvedValue({
        medical_record_id: 100,
        doctor_user_id: 10,
        severity_level: 'SEVERE',
      });

      await expect(
        service.createPrescription(
          {
            medicalRecordId: 100,
            maxRefills: 2, // Vi phạm quy tắc SEVERE!
            items: [{ productId: 1, quantity: 2, dosage: '1 viên/ngày' }],
          },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('SEVERE) bắt buộc max_refills = 0'),
      });
    });

    test('TC-12: createPrescription() ném 404 khi sản phẩm thuốc không tồn tại', async () => {
      mockRepo.findMedicalRecordById.mockResolvedValue({
        medical_record_id: 100,
        appointment_id: 1,
        doctor_user_id: 10,
        severity_level: 'MILD',
      });
      mockRepo.findAppointmentById.mockResolvedValue({ customer_id: 3 });
      mockRepo.findProductById.mockResolvedValue(null);

      await expect(
        service.createPrescription(
          {
            medicalRecordId: 100,
            maxRefills: 1,
            items: [{ productId: 999, quantity: 1, dosage: '1 viên' }],
          },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-13: createPrescription() kê đơn thành công cho ca MILD kèm max_refills', async () => {
      mockRepo.findMedicalRecordById.mockResolvedValue({
        medical_record_id: 100,
        appointment_id: 1,
        doctor_user_id: 10,
        pet_id: 5,
        severity_level: 'MILD',
      });
      mockRepo.findAppointmentById.mockResolvedValue({ customer_id: 3 });
      mockRepo.findProductById.mockResolvedValue({
        product_id: 15,
        product_name: 'Kháng sinh Amoxicillin',
        unit_price: 50000,
        is_active: true,
      });
      mockRepo.insertPrescription.mockResolvedValue(77);
      mockRepo.findPrescriptionById.mockResolvedValue({
        prescription_id: 77,
        prescription_code: 'RX-20261125-7777',
        severity_level: 'MILD',
        max_refills: 1,
        items: [
          {
            product_id: 15,
            product_name: 'Kháng sinh Amoxicillin',
            quantity: 2,
            unit_price_snapshot: 50000,
            line_total: 100000,
          },
        ],
      });

      const res = await service.createPrescription(
        {
          medicalRecordId: 100,
          maxRefills: 1,
          items: [{ productId: 15, quantity: 2, dosage: 'Uống 1 viên / lần sau ăn', durationDays: 5 }],
        },
        10
      );

      expect(res.prescription_id).toBe(77);
      expect(res.max_refills).toBe(1);
      expect(res.items).toHaveLength(1);
    });

    test('TC-14: consumeSupplies() ném 400 khi vật tư không đủ tồn kho', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 1,
        appointment_status: 'IN_PROGRESS',
        items: [{ assigned_staff_user_id: 10, service_kind: 'MEDICAL', item_status: 'IN_PROGRESS' }],
      });
      mockRepo.findProductById.mockResolvedValue({
        product_id: 20,
        product_name: 'Băng gạc y tế cuộn',
        stock_quantity: 2, // Chỉ còn 2
      });

      await expect(
        service.consumeSupplies(1, [{ productId: 20, quantity: 5 }], 10)
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('không đủ tồn kho'),
      });
    });

    test('TC-15: consumeSupplies() xuất kho vật tư thành công và ghi nhận CLINICAL_USAGE', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 1,
        appointment_status: 'IN_PROGRESS',
        items: [{ assigned_staff_user_id: 10, service_kind: 'MEDICAL', item_status: 'IN_PROGRESS' }],
      });
      mockRepo.findProductById.mockResolvedValue({
        product_id: 20,
        product_name: 'Băng gạc y tế cuộn',
        stock_quantity: 10,
      });
      mockRepo.decrementProductStock.mockResolvedValue({
        stock_before: 10,
        stock_after: 8,
      });
      mockRepo.recordStockMovement.mockResolvedValue(101);

      const res = await service.consumeSupplies(1, [{ productId: 20, quantity: 2 }], 10);
      expect(res.consumedSupplies).toHaveLength(1);
      expect(res.consumedSupplies[0].remainingStock).toBe(8);
      expect(mockRepo.recordStockMovement).toHaveBeenCalledWith(
        expect.objectContaining({
          reason: 'CLINICAL_USAGE',
          referenceType: 'APPOINTMENT',
        }),
        expect.anything()
      );
    });
  });

  // ==========================================
  // MODULE 4: PET HEALTH SCHEDULES
  // ==========================================
  describe('Module 4: Pet Health Schedules', () => {
    test('TC-16: createHealthSchedule() tạo lịch hẹn tiêm phòng/tái khám thành công', async () => {
      mockRepo.insertHealthSchedule.mockResolvedValue(55);
      mockRepo.findHealthSchedulesByPetId.mockResolvedValue([
        {
          health_schedule_id: 55,
          schedule_type: 'VACCINATION',
          title: 'Tiêm mũi 2 vắc-xin 7 bệnh',
          scheduled_date: '2026-12-15',
        },
      ]);

      const res = await service.createHealthSchedule(
        {
          petId: 5,
          scheduleType: 'VACCINATION',
          scheduledDate: '2026-12-15',
          title: 'Tiêm mũi 2 vắc-xin 7 bệnh',
        },
        10
      );

      expect(res.health_schedule_id).toBe(55);
      expect(res.schedule_type).toBe('VACCINATION');
    });
  });

  // ==========================================
  // MODULE 5: WAREHOUSE PROPOSALS & LEAVES
  // ==========================================
  describe('Module 5: Warehouse Proposals & Leaves', () => {
    test('TC-17: createWarehouseProposal() ném 400 nếu đề xuất NEW_DRUG thiếu proposedProductName', async () => {
      await expect(
        service.createWarehouseProposal(
          {
            proposalType: 'NEW_DRUG',
            reason: 'Cần thuốc mới cho phòng cấp cứu',
          },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('bắt buộc phải có tên hoạt chất'),
      });
    });

    test('TC-18: createWarehouseProposal() ném 400 nếu đề xuất RESTOCK thiếu productId', async () => {
      await expect(
        service.createWarehouseProposal(
          {
            proposalType: 'RESTOCK',
            reason: 'Hết thuốc kháng sinh',
          },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('chọn sản phẩm (productId)'),
      });
    });

    test('TC-19: createWarehouseProposal() tạo đề xuất kho thành công', async () => {
      mockRepo.insertWarehouseProposal.mockResolvedValue(99);
      mockRepo.findWarehouseProposalsByDoctor.mockResolvedValue([
        {
          proposal_id: 99,
          proposal_code: 'PRP-20261125-9999',
          proposal_type: 'RESTOCK',
          product_id: 15,
          proposed_quantity: 50,
        },
      ]);

      const res = await service.createWarehouseProposal(
        {
          proposalType: 'RESTOCK',
          productId: 15,
          proposedQuantity: 50,
          reason: 'Kho sắp cạn tồn Amoxicillin',
        },
        10
      );

      expect(res.proposal_id).toBe(99);
    });

    test('TC-20: createLeaveRequest() chặn tuyệt đối khi ngày nghỉ rơi vào Chủ Nhật', async () => {
      // 2026-11-29 là Chủ Nhật
      await expect(
        service.createLeaveRequest(
          { leaveDate: '2026-11-29', reason: 'Nghỉ Chủ Nhật' },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Chủ Nhật'),
      });
    });

    test('TC-21: createLeaveRequest() ném 400 nếu gửi đơn trễ dưới 2 ngày', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().slice(0, 10);

      await expect(
        service.createLeaveRequest(
          { leaveDate: tomorrowStr, reason: 'Xin nghỉ gấp ngày mai' },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('trước ít nhất 2 ngày'),
      });
    });

    test('TC-22: createLeaveRequest() ném 409 nếu bác sĩ đã có ca chọn đích danh (+10%)', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 5);
      // Nếu rơi vào Chủ Nhật, cộng thêm 1 ngày
      if (futureDate.getUTCDay() === 0) futureDate.setDate(futureDate.getDate() + 1);
      const leaveDate = futureDate.toISOString().slice(0, 10);

      mockRepo.findPreferredAppointmentsOnDate.mockResolvedValue([
        { appointment_id: 101, appointment_code: 'APT-101' },
      ]);

      await expect(
        service.createLeaveRequest(
          { leaveDate, reason: 'Nghỉ việc riêng' },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 409,
        message: expect.stringContaining('chọn đích danh (+10%)'),
      });
    });

    test('TC-23: createLeaveRequest() chặn đơn nghỉ phép có kế hoạch vượt hạn mức 4 ngày/tháng theo v1.5', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 5);
      if (futureDate.getUTCDay() === 0) futureDate.setDate(futureDate.getDate() + 1);
      const leaveDate = futureDate.toISOString().slice(0, 10);

      mockRepo.findPreferredAppointmentsOnDate.mockResolvedValue([]);
      mockRepo.countDoctorApprovedLeavesInMonth.mockResolvedValue(4); // Đã dùng 4 ngày

      await expect(
        service.createLeaveRequest(
          { leaveDate, reason: 'Nghỉ thêm việc gia đình' },
          10
        )
      ).rejects.toThrow('hạn mức');
    });
  });

  // ==========================================
  // PHASE 1 SYNC: PRESCRIPTION LIST, WEIGHT LOG & NOTE CONFIRM
  // ==========================================
  describe('Phase 1 Sync Extensions', () => {
    test('TC-24: getPrescriptions() gọi findPrescriptionsByDoctor kèm bộ lọc petId', async () => {
      mockRepo.findPrescriptionsByDoctor.mockResolvedValue([
        { prescription_id: 77, prescription_code: 'RX-2026-0077', items: [] },
      ]);

      const res = await service.getPrescriptions(10, { petId: 5 });
      expect(res).toHaveLength(1);
      expect(mockRepo.findPrescriptionsByDoctor).toHaveBeenCalledWith(10, { petId: 5 });
    });

    test('TC-25: addPetWeightLog() ném 404 khi không tìm thấy thú cưng và lưu cân nặng khi hợp lệ', async () => {
      mockRepo.findPetBasicById.mockResolvedValueOnce(null);
      await expect(
        service.addPetWeightLog(999, { weightKg: 6.4 }, 10)
      ).rejects.toMatchObject({ statusCode: 404 });

      mockRepo.findPetBasicById.mockResolvedValueOnce({ pet_id: 5, pet_name: 'Mochi' });
      mockRepo.insertDoctorPetWeightLog.mockResolvedValueOnce({
        weight_log_id: 12,
        pet_id: 5,
        weight_kg: 6.4,
        measurement_source: 'DOCTOR_UPDATE',
      });

      const saved = await service.addPetWeightLog(5, { weightKg: 6.4, note: 'Cân tại phòng khám' }, 10);
      expect(saved.weight_log_id).toBe(12);
      expect(mockRepo.insertDoctorPetWeightLog).toHaveBeenCalledWith({
        petId: 5,
        appointmentId: null,
        weightKg: 6.4,
        doctorUserId: 10,
        note: 'Cân tại phòng khám',
      });
    });

    test('TC-26: confirmPetCustomerNote() chuẩn hóa allergies/behaviors sang ALLERGY/BEHAVIOR đúng CHECK SQL', async () => {
      mockRepo.confirmPetCustomerNote.mockResolvedValueOnce({
        customer_note_id: 31,
        is_confirmed_by_doctor: true,
        merged_target_field: 'ALLERGY',
      });
      const r1 = await service.confirmPetCustomerNote(31, 'allergies', 10);
      expect(r1.merged_target_field).toBe('ALLERGY');
      expect(mockRepo.confirmPetCustomerNote).toHaveBeenCalledWith(31, 'ALLERGY', 10);

      mockRepo.confirmPetCustomerNote.mockResolvedValueOnce({
        customer_note_id: 32,
        is_confirmed_by_doctor: true,
        merged_target_field: 'BEHAVIOR',
      });
      const r2 = await service.confirmPetCustomerNote(32, 'behaviors', 10);
      expect(r2.merged_target_field).toBe('BEHAVIOR');
      expect(mockRepo.confirmPetCustomerNote).toHaveBeenCalledWith(32, 'BEHAVIOR', 10);

      mockRepo.confirmPetCustomerNote.mockResolvedValueOnce(null);
      await expect(service.confirmPetCustomerNote(999, 'ALLERGY', 10)).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test('TC-27: updatePetMedical() cập nhật 4 trường y tế thú cưng', async () => {
      mockRepo.findPetBasicById.mockResolvedValueOnce({ pet_id: 5 });
      mockRepo.updateDoctorPetMedical.mockResolvedValueOnce({
        pet_id: 5,
        weight_kg: 7.2,
        allergies: 'Dị ứng thịt gà',
        medical_locked: true,
      });
      const updated = await service.updatePetMedical(
        5,
        { weightKg: 7.2, allergies: 'Dị ứng thịt gà' },
        10
      );
      expect(updated.medical_locked).toBe(true);
      expect(mockRepo.updateDoctorPetMedical).toHaveBeenCalledWith(
        5,
        { weightKg: 7.2, allergies: 'Dị ứng thịt gà' },
        10
      );
    });

    test('TC-28: createMedicalRecord() tự động đồng bộ lịch Tái khám, Tiêm phòng & Tẩy giun vào pet_health_schedules', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 12,
        pet_id: 5,
        items: [{ assigned_staff_user_id: 10 }],
      });
      mockRepo.findMedicalRecordByAppointmentId.mockResolvedValue(null);
      mockRepo.insertMedicalRecord.mockResolvedValue(91);
      mockRepo.findMedicalRecordById.mockResolvedValue({
        medical_record_id: 91,
        record_code: 'EMR-20261208-9100',
        pet_id: 5,
        appointment_id: 12,
      });

      await service.createMedicalRecord(
        {
          appointmentId: 12,
          actualWeightKg: 5.5,
          temperatureC: 38.6,
          assessmentDiagnosis: 'Viêm da nhẹ',
          severityLevel: 'MILD',
          followUpDate: '2026-12-15',
          nextVaccineDate: '2027-01-10',
          nextDewormDate: '2027-03-08',
        },
        10
      );

      expect(mockRepo.syncHealthSchedulesFromMedicalRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          petId: 5,
          medicalRecordId: 91,
          followUpDate: '2026-12-15',
          nextVaccineDate: '2027-01-10',
          nextDewormDate: '2027-03-08',
        }),
        expect.anything()
      );
    });

    test('TC-29: createPrescription() chặn trùng sản phẩm thuốc trên cùng 1 đơn thuốc (uq_rx_items_rx_product)', async () => {
      mockRepo.findMedicalRecordById.mockResolvedValue({
        medical_record_id: 100,
        appointment_id: 1,
        doctor_user_id: 10,
        pet_id: 5,
        severity_level: 'MILD',
      });
      mockRepo.findAppointmentById.mockResolvedValue({ customer_id: 3 });

      await expect(
        service.createPrescription(
          {
            medicalRecordId: 100,
            maxRefills: 1,
            items: [
              { productId: 15, quantity: 1, dosage: '1 viên' },
              { productId: 15, quantity: 2, dosage: '1 viên' },
            ],
          },
          10
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('chỉ xuất hiện 1 dòng'),
      });
    });

    test('TC-30: createHealthSchedule() hỗ trợ ghi nhận performedDate mà không bắt buộc nextDueDate', async () => {
      mockRepo.insertHealthSchedule.mockResolvedValue(60);
      mockRepo.findHealthSchedulesByPetId.mockResolvedValue([
        {
          health_schedule_id: 60,
          schedule_type: 'DEWORMING',
          performed_date: '2026-12-08',
          title: 'Đã tẩy giun Drontal',
        },
      ]);

      const res = await service.createHealthSchedule(
        {
          petId: 5,
          scheduleType: 'DEWORMING',
          performedDate: '2026-12-08',
          title: 'Đã tẩy giun Drontal',
        },
        10
      );

      expect(res.health_schedule_id).toBe(60);
      expect(mockRepo.insertHealthSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          performedDate: '2026-12-08',
          nextDueDate: null,
        })
      );
    });

    test('TC-31: completeAppointment() chặn hoàn tất (409 ADDITIONAL_PAYMENT_REQUIRED) nếu đơn PREPAID cân tăng còn thiếu phụ thu', async () => {
      mockRepo.findAppointmentById.mockResolvedValue({
        appointment_id: 67,
        appointment_status: 'IN_PROGRESS',
        payment_timing: 'PREPAID',
        payment_status: 'UNPAID',
        final_total_amount: 272000,
        paid_amount: 242000,
        weight_adjustment_delta: 30000,
        booked_weight_kg: 3.8,
        counter_actual_weight_kg: 5.1,
        items: [
          {
            appointment_item_id: 72,
            service_kind: 'MEDICAL',
            assigned_staff_user_id: 10,
            item_status: 'IN_PROGRESS',
          },
        ],
      });
      mockRepo.findMedicalRecordByAppointmentId.mockResolvedValue({
        medical_record_id: 99,
        doctor_user_id: 10,
      });

      await expect(service.completeAppointment(67, 10)).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'ADDITIONAL_PAYMENT_REQUIRED',
      });
      expect(mockRepo.updateExecutionItem).not.toHaveBeenCalled();
    });
  });
});
