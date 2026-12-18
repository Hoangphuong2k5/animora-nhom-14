import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CARE_SERVICE_STAGES,
  applyDoctorPetMedicalUpdate,
  canCancelShiftRequest,
  canRequestRegularLeaveOnDate,
  confirmPetCustomerNoteByDoctor,
  evaluateMonthlyLeaveQuota,
  evaluateWorkingHoursPolicy,
  getAppointmentStartReadiness,
  getCareStageMeta,
  getNextCareStage,
  validateShiftRequestKindForEmployment,
} from "@/policies/expertPolicy";
import type { ExpertAppointment, ExpertShift, ShiftRequest } from "@/types/expert.type";

describe("Doctor Leave, Overtime Policy & Shop Medicine Catalog Tests", () => {
  const expertId = "exp-vet-01";

  it("enforces max 4 leave days per month with no rollover and flags over-limit requests", () => {
    const shifts: ExpertShift[] = [
      { id: "s1", expertId, date: "2026-11-02", shift: "morning", shiftType: "rotational_off" },
      { id: "s2", expertId, date: "2026-11-09", shift: "morning", shiftType: "rotational_off" },
      // Tháng trước không được cộng dồn sang tháng 11
      { id: "s-prev", expertId, date: "2026-10-15", shift: "morning", shiftType: "rotational_off" },
    ];
    const requests: ShiftRequest[] = [
      {
        id: "r1",
        expertId,
        kind: "leave",
        leaveType: "sick",
        date: "2026-11-12",
        reason: "Nghỉ ốm",
        status: "approved",
        createdAt: "2026-11-10T08:00:00Z",
      },
      {
        id: "r2",
        expertId,
        kind: "leave",
        leaveType: "unpaid",
        date: "2026-11-19",
        reason: "Việc gia đình",
        status: "pending",
        createdAt: "2026-11-11T08:00:00Z",
      },
    ];

    const novMixed = evaluateMonthlyLeaveQuota(requests, shifts, expertId, "2026-11-25");
    assert.strictEqual(novMixed.usedDays, 4);
    assert.strictEqual(novMixed.quotaUsedDays, 2);
    assert.strictEqual(novMixed.uncappedDays, 2);
    assert.strictEqual(novMixed.remainingDays, 2);
    assert.strictEqual(novMixed.isAtOrOverLimit, false);

    // Đủ 4 ngày nghỉ tính vào quỹ (rotational_off + emergency) -> chạm hạn mức 0 ngày còn lại
    const cappedReqs: ShiftRequest[] = [
      { id: "rq-rot-1", expertId, kind: "leave", leaveType: "rotational", date: "2026-11-12", reason: "Luân phiên", status: "approved", createdAt: "2026-11-10T08:00:00Z" },
      { id: "rq-emg-1", expertId, kind: "leave", leaveType: "emergency", date: "2026-11-19", reason: "Đột xuất", status: "pending", createdAt: "2026-11-11T08:00:00Z" },
    ];
    const novCapped = evaluateMonthlyLeaveQuota(cappedReqs, shifts, expertId, "2026-11-25");
    assert.strictEqual(novCapped.quotaUsedDays, 4);
    assert.strictEqual(novCapped.remainingDays, 0);
    assert.strictEqual(novCapped.isAtOrOverLimit, true);
    assert.strictEqual(novCapped.exceedsOnNewRequest, true);
    assert.ok(novCapped.warningMessage?.includes("4 ngày nghỉ luân phiên"));

    // Sang tháng 12 reset lại từ đầu (0/4 ngày)
    const decSummary = evaluateMonthlyLeaveQuota(cappedReqs, shifts, expertId, "2026-12-01");
    assert.strictEqual(decSummary.usedDays, 0);
    assert.strictEqual(decSummary.remainingDays, 4);
    assert.strictEqual(decSummary.exceedsOnNewRequest, false);
  });

  it("forbids cancelling an approved leave request while allowing pending requests", () => {
    const approvedLeave: ShiftRequest = {
      id: "r-app",
      expertId,
      kind: "leave",
      leaveType: "sick",
      date: "2026-11-12",
      reason: "Nghỉ ốm",
      status: "approved",
      createdAt: "2026-11-10T08:00:00Z",
    };
    const pendingLeave: ShiftRequest = {
      ...approvedLeave,
      id: "r-pend",
      status: "pending",
    };

    assert.strictEqual(canCancelShiftRequest(approvedLeave), false);
    assert.strictEqual(canCancelShiftRequest(pendingLeave), true);
  });

  it("enforces normal working hours (<= 8h/day, <= 48h/week) and Art. 107 12h/day cap for Full-time & Vet", () => {
    const shifts: ExpertShift[] = [
      { id: "f1", expertId, date: "2026-11-16", shift: "morning", shiftType: "fixed" },
      { id: "f2", expertId, date: "2026-11-16", shift: "afternoon", shiftType: "fixed" },
      { id: "f3", expertId, date: "2026-11-17", shift: "morning", shiftType: "fixed" },
      { id: "f4", expertId, date: "2026-11-17", shift: "afternoon", shiftType: "fixed" },
      { id: "f5", expertId, date: "2026-11-18", shift: "morning", shiftType: "fixed" },
      { id: "f6", expertId, date: "2026-11-18", shift: "afternoon", shiftType: "fixed" },
      { id: "f7", expertId, date: "2026-11-19", shift: "morning", shiftType: "fixed" },
      { id: "f8", expertId, date: "2026-11-19", shift: "afternoon", shiftType: "fixed" },
      { id: "f9", expertId, date: "2026-11-20", shift: "morning", shiftType: "fixed" },
      { id: "f10", expertId, date: "2026-11-20", shift: "afternoon", shiftType: "fixed" },
      { id: "f11", expertId, date: "2026-11-21", shift: "morning", shiftType: "fixed" },
      { id: "f12", expertId, date: "2026-11-21", shift: "afternoon", shiftType: "fixed" },
    ];

    // 6 ngày x 8h = 48h/tuần, 8h/ngày -> hợp lệ hoàn toàn
    const normalRes = evaluateWorkingHoursPolicy(shifts, expertId, "2026-11-16");
    assert.strictEqual(normalRes.dailyHours, 8);
    assert.strictEqual(normalRes.weeklyHours, 48);
    assert.strictEqual(normalRes.exceedsNormalDaily, false);
    assert.strictEqual(normalRes.exceedsNormalWeekly, false);
    assert.strictEqual(normalRes.exceedsArt107DailyCap, false);

    // Thêm 1 ca Chủ Nhật -> 52h/tuần > 48h/tuần
    const overWeekRes = evaluateWorkingHoursPolicy(
      [...shifts, { id: "f13", expertId, date: "2026-11-22", shift: "morning", shiftType: "fixed" }],
      expertId,
      "2026-11-22"
    );
    assert.strictEqual(overWeekRes.weeklyHours, 52);
    assert.strictEqual(overWeekRes.exceedsNormalWeekly, true);
    assert.ok(overWeekRes.warnings.length > 0);
  });

  it("removes overtime, extra_shift, shift_swap and enforces Full-time leave-only with no-booking check", () => {
    assert.strictEqual(
      validateShiftRequestKindForEmployment("overtime", "full_time").allowed,
      false
    );
    assert.strictEqual(
      validateShiftRequestKindForEmployment("extra_shift", "full_time").allowed,
      false
    );
    assert.strictEqual(
      validateShiftRequestKindForEmployment("shift_swap", "full_time", "groomer").allowed,
      false
    );
    assert.strictEqual(
      validateShiftRequestKindForEmployment("leave", "full_time", "vet").allowed,
      true
    );
    assert.strictEqual(
      validateShiftRequestKindForEmployment("leave", "full_time", "groomer").allowed,
      true
    );

    const sampleAppts: ExpertAppointment[] = [
      {
        id: "apt-1",
        code: "ANM-SPA-1001",
        expertId: "exp-spa-01",
        petId: "pet-001",
        ownerId: "own-001",
        serviceId: "srv-spa-01",
        startAt: "2026-11-18T09:00",
        status: "upcoming",
        paymentTiming: "prepaid",
        paymentState: "paid",
        isPreferredStaff: true,
        createdAt: "2026-11-16T08:00",
        history: [],
      },
      {
        id: "apt-2",
        code: "ANM-SPA-1002",
        expertId: "exp-spa-01",
        petId: "pet-002",
        ownerId: "own-002",
        serviceId: "srv-spa-01",
        startAt: "2026-11-20T10:00",
        status: "upcoming",
        paymentTiming: "postpaid",
        paymentState: "unpaid",
        isPreferredStaff: false,
        createdAt: "2026-11-16T08:00",
        history: [],
      },
    ];

    // Ngày đã có lịch khách CHỌN ĐÍCH DANH -> chặn xin nghỉ phép thường
    const blockedLeave = canRequestRegularLeaveOnDate(
      "2026-11-18",
      sampleAppts,
      "exp-spa-01",
      "2026-11-16"
    );
    assert.strictEqual(blockedLeave.allowed, false);
    assert.strictEqual(blockedLeave.conflictingAppointments.length, 1);

    // ver1.4.1 (🔴8): Ngày chỉ có lịch hệ thống TỰ GÁN -> vẫn cho phép gửi đơn nghỉ phép thường kèm danh sách ca cần chuyển giao
    const reassignableLeave = canRequestRegularLeaveOnDate(
      "2026-11-20",
      sampleAppts,
      "exp-spa-01",
      "2026-11-16"
    );
    assert.strictEqual(reassignableLeave.allowed, true);
    assert.strictEqual(reassignableLeave.conflictingAppointments.length, 0);
    assert.strictEqual(reassignableLeave.reassignableAppointments.length, 1);

    // Ngày chưa có khách đặt lịch (T5) -> được phép gửi đơn xin nghỉ phép thường
    const allowedLeave = canRequestRegularLeaveOnDate(
      "2026-11-19",
      sampleAppts,
      "exp-spa-01",
      "2026-11-16"
    );
    assert.strictEqual(allowedLeave.allowed, true);
    assert.strictEqual(allowedLeave.conflictingAppointments.length, 0);
    assert.strictEqual(allowedLeave.reassignableAppointments.length, 0);

    // Ngày Chủ Nhật (2026-11-22) -> bị chặn vì là ngày nghỉ cố định (T2–T7)
    const sundayLeave = canRequestRegularLeaveOnDate(
      "2026-11-22",
      sampleAppts,
      "exp-spa-01",
      "2026-11-16"
    );
    assert.strictEqual(sundayLeave.allowed, false);
    assert.ok(sundayLeave.reason?.includes("Chủ Nhật"));
  });

  it("defines the 4 standard care service stages in exact order", () => {
    assert.deepStrictEqual(
      CARE_SERVICE_STAGES.map((s) => s.id),
      ["checked_in", "performing", "finishing", "ready_handover"]
    );
    assert.strictEqual(getCareStageMeta("checked_in").stepNumber, 1);
    assert.strictEqual(getNextCareStage("checked_in"), "performing");
    assert.strictEqual(getNextCareStage("performing"), "finishing");
    assert.strictEqual(getNextCareStage("finishing"), "ready_handover");
    assert.strictEqual(getNextCareStage("ready_handover"), null);
  });

  it("locks pet medical fields on doctor update, logs old/new values, and merges customer notes (v1.4 Mục 3)", () => {
    const initialPet = {
      id: "pet-test-v14",
      name: "Milo",
      species: "dog" as const,
      breed: "Corgi",
      gender: "male" as const,
      birthDate: "2024-03-10",
      weightKg: 4.5,
      photo: "/pet.jpg",
      ownerId: "own-001",
      allergies: "Không rõ",
      behaviors: "Hiền lành",
      isNeutered: false,
      medicalLocked: false,
      customerNotes: [
        {
          id: "cn-1",
          content: "Bé mới bị nổi mẩn đỏ khi ăn tôm biển",
          createdAt: "2026-11-20 09:00",
        },
      ],
    };

    const { updatedPet, logEntry, weightChanged } = applyDoctorPetMedicalUpdate(
      initialPet,
      {
        weightKg: 5.2,
        isNeutered: true,
        behaviors: "Sợ tiếng máy sấy công suất lớn",
      },
      {
        expertId: "exp-vet-01",
        expertName: "BS. Nguyễn Văn Tuấn Anh",
        source: "clinical_exam",
        timestampIso: "2026-11-22T10:00:00Z",
      }
    );

    assert.strictEqual(weightChanged, true);
    assert.strictEqual(updatedPet.weightKg, 5.2);
    assert.strictEqual(updatedPet.isNeutered, true);
    assert.strictEqual(updatedPet.medicalLocked, true);
    assert.ok(logEntry);
    assert.strictEqual(logEntry.changes.length, 3);
    assert.strictEqual(updatedPet.medicalUpdateLogs?.length, 1);

    // Bác sĩ xác nhận đưa ghi chú bổ sung từ khách vào trường Dị ứng chính thức
    const { updatedPet: afterConfirm } = confirmPetCustomerNoteByDoctor(
      updatedPet,
      "cn-1",
      "allergies",
      {
        expertId: "exp-vet-01",
        expertName: "BS. Nguyễn Văn Tuấn Anh",
        timestampIso: "2026-11-22T10:05:00Z",
      }
    );

    assert.ok(afterConfirm.allergies?.includes("Bé mới bị nổi mẩn đỏ khi ăn tôm biển"));
    assert.strictEqual(afterConfirm.customerNotes?.[0].confirmedByExpert, true);
    assert.strictEqual(afterConfirm.customerNotes?.[0].confirmedTarget, "allergies");
    assert.strictEqual(afterConfirm.medicalUpdateLogs?.length, 2);
  });

  it("checks counter check-in before previous sequential item in getAppointmentStartReadiness", () => {
    const baseItems: NonNullable<ExpertAppointment["bookingItems"]> = [
      {
        appointmentItemId: 10,
        serviceId: "svc-1",
        serviceName: "Khám tổng quát",
        sequenceOrder: 1,
        itemStatus: "IN_PROGRESS",
        basePrice: 140000,
        preferredStaffSurcharge: 0,
        lineFinalAmount: 140000,
      },
      {
        appointmentItemId: 11,
        serviceId: "svc-2",
        serviceName: "Tắm vệ sinh",
        sequenceOrder: 2,
        itemStatus: "CONFIRMED",
        basePrice: 160000,
        preferredStaffSurcharge: 0,
        lineFinalAmount: 160000,
      },
    ];

    // Chưa check-in quầy -> luôn ưu tiên trạng thái chờ check-in
    assert.deepStrictEqual(
      getAppointmentStartReadiness({
        status: "upcoming",
        checkedInAt: undefined,
        appointmentItemId: 11,
        bookingItems: baseItems,
      }),
      { ready: false, reason: "waiting_checkin" }
    );

    // Đã check-in nhưng dịch vụ #1 chưa xong -> chờ dịch vụ #1
    const waitingPrev = getAppointmentStartReadiness({
      status: "upcoming",
      checkedInAt: "2026-12-17T08:05:00Z",
      appointmentItemId: 11,
      bookingItems: baseItems,
    });
    assert.strictEqual(waitingPrev.ready, false);
    if (!waitingPrev.ready && waitingPrev.reason === "waiting_previous_item") {
      assert.strictEqual(waitingPrev.pendingPrev.appointmentItemId, 10);
    } else {
      assert.fail("Expected waiting_previous_item");
    }

    // Đã check-in và dịch vụ #1 đã COMPLETED -> sẵn sàng bắt đầu ca
    assert.deepStrictEqual(
      getAppointmentStartReadiness({
        status: "upcoming",
        checkedInAt: "2026-12-17T08:05:00Z",
        appointmentItemId: 11,
        bookingItems: [
          { ...baseItems[0], itemStatus: "COMPLETED" },
          baseItems[1],
        ],
      }),
      { ready: true }
    );
  });
});
