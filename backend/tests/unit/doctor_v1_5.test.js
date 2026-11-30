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
      updateAppointmentStatus: jest.fn(),
      findMedicalRecordByAppointmentId: jest.fn(),
      findMedicalRecordsByPetId: jest.fn(),
      findMedicalRecordById: jest.fn(),
      insertMedicalRecord: jest.fn(),
      updateMedicalRecord: jest.fn(),
      findProductById: jest.fn(),
      insertPrescription: jest.fn(),
      insertPrescriptionItem: jest.fn(),
      findPrescriptionById: jest.fn(),
      decrementProductStock: jest.fn(),
      recordStockMovement: jest.fn(),
      insertHealthSchedule: jest.fn(),
      findHealthSchedulesByPetId: jest.fn(),
      insertWarehouseProposal: jest.fn(),
      findWarehouseProposalsByDoctor: jest.fn(),
      findPreferredAppointmentsOnDate: jest.fn(),
      countDoctorApprovedLeavesInMonth: jest.fn(),
      insertDoctorLeaveRequest: jest.fn(),
      findDoctorLeaveRequests: jest.fn(),
      runTransaction: jest.fn(async (cb) => await cb({ query: jest.fn() })),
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
          appointment_status: 'CONFIRMED',
          items: [{ assigned_staff_user_id: 10 }],
        })
        .mockResolvedValueOnce({
          appointment_id: 1,
          appointment_status: 'IN_PROGRESS',
          items: [{ assigned_staff_user_id: 10 }],
        });

      const res = await service.startAppointment(1, 10);
      expect(res.appointment_status).toBe('IN_PROGRESS');
      expect(mockRepo.updateAppointmentStatus).toHaveBeenCalledWith(1, 'IN_PROGRESS');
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
        items: [{ assigned_staff_user_id: 10 }],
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
        items: [{ assigned_staff_user_id: 10 }],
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

    test('TC-23: createLeaveRequest() tạo đơn thành công và tự gán is_over_quota_unpaid = 1 khi quá 4 ngày', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 5);
      if (futureDate.getUTCDay() === 0) futureDate.setDate(futureDate.getDate() + 1);
      const leaveDate = futureDate.toISOString().slice(0, 10);

      mockRepo.findPreferredAppointmentsOnDate.mockResolvedValue([]);
      mockRepo.countDoctorApprovedLeavesInMonth.mockResolvedValue(4); // Đã dùng 4 ngày
      mockRepo.insertDoctorLeaveRequest.mockResolvedValue(66);
      mockRepo.findDoctorLeaveRequests.mockResolvedValue([
        {
          leave_request_id: 66,
          leave_date: leaveDate,
          is_over_quota_unpaid: 1,
        },
      ]);

      const res = await service.createLeaveRequest(
        { leaveDate, reason: 'Nghỉ thêm việc gia đình' },
        10
      );

      expect(res.leave_request_id).toBe(66);
      expect(res.is_over_quota_unpaid).toBe(1);
      expect(mockRepo.insertDoctorLeaveRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          isOverQuotaUnpaid: 1,
        })
      );
    });
  });
});
