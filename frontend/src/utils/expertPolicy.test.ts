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
  getCareStageMeta,
  getNextCareStage,
  validateShiftRequestKindForEmployment,
} from "./expertPolicy";
import {
  readMedicineBoxItems,
  recordDoctorMedicineUsage,
  reportOutOfStockToManager,
} from "./medicineBoxSync";
import {
  ADMIN_BOOKINGS_STORAGE_KEY,
  CUSTOM_SHIFTS_STORAGE_KEY,
  appendCustomerNoteToExpertPet,
  computePrescriptionLineUnits,
  createEmergencyLeaveByManager,
  getDoctorCareRecordsForCustomerPet,
  getExpertStorageKey,
  normalizeExpertStore,
  readExpertOwnersRegistry,
  readExpertPetsRegistry,
  readExpertStore,
  readManagerCustomShiftsForExpert,
  resolveExpertStoreKey,
  syncCustomerBookingToExpertStore,
  syncCustomerPetToExpertRegistry,
  syncExpertAppointmentToAdminBookings,
  syncMultiServiceBookingToAllExperts,
  updateExpertShiftRequestDecision,
  writeExpertPetsRegistry,
  writeExpertStore,
} from "./clinicalSync";
import { getInitialExpertStore } from "@/data/expertPortalData";
import { findPrescriptionsForBooking } from "@/data/receptionist/rxAndCounterV15Ops";
import { MEDICINE_CATALOG } from "@/data/medicineCatalog";
import { SHOP_PRODUCTS } from "@/data/shopData";
import { resolveExpertIdentityFromSession } from "@/components/expert/provider/sessionResolver";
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

    const novSummary = evaluateMonthlyLeaveQuota(requests, shifts, expertId, "2026-11-25");
    assert.strictEqual(novSummary.usedDays, 4);
    assert.strictEqual(novSummary.remainingDays, 0);
    assert.strictEqual(novSummary.isAtOrOverLimit, true);
    assert.strictEqual(novSummary.exceedsOnNewRequest, true);
    assert.ok(novSummary.warningMessage?.includes("4 ngày nghỉ/tháng"));

    // Sang tháng 12 reset lại từ đầu (0/4 ngày)
    const decSummary = evaluateMonthlyLeaveQuota(requests, shifts, expertId, "2026-12-01");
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

  it("sources all prescription medicines strictly from the Shop catalog", () => {
    assert.ok(MEDICINE_CATALOG.length > 0);
    for (const med of MEDICINE_CATALOG) {
      const shopProduct = SHOP_PRODUCTS.find((p) => p.id === med.shopProductId);
      assert.ok(shopProduct, `Missing Shop product for medicine ${med.id}`);
      assert.strictEqual(shopProduct.requiresPrescription, true);
      assert.strictEqual(shopProduct.category, "medicine");
    }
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

  it("normalizes legacy certificate records to read-only and syncs full-time leave approval and care service notes across stores", () => {
    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
      dispatchEvent: () => true,
    };

    try {
      // 1. Dữ liệu localStorage cũ có bằng cấp pending / rejected phải tự chuẩn hóa sang chỉ đọc (bỏ luồng duyệt v1.5)
      const initialSpa = readExpertStore("exp-spa-01");
      storageMap.set(
        getExpertStorageKey("exp-spa-01"),
        JSON.stringify({
          ...initialSpa,
          profile: {
            ...initialSpa.profile,
            certificates: [
              { id: "c-legacy-pending", name: "Chứng chỉ cũ pending", issuer: "ISCC", year: 2024, status: "pending" },
              { id: "c-legacy-rejected", name: "Chứng chỉ cũ rejected", issuer: "ISCC", year: 2023, status: "rejected", rejectReason: "Mờ" },
            ],
          },
        })
      );
      const normalizedCerts = readExpertStore("exp-spa-01").profile.certificates;
      assert.strictEqual(normalizedCerts.length, 1);
      assert.strictEqual(normalizedCerts[0].id, "c-legacy-pending");
      assert.strictEqual("status" in normalizedCerts[0], false);
      assert.strictEqual("rejectReason" in normalizedCerts[0], false);

      // 2. Duyệt đơn xin nghỉ phép của NV chăm sóc Full-time (exp-spa-02)
      const careStoreBefore = readExpertStore("exp-spa-02");
      const pendingLeave = careStoreBefore.shiftRequests.find(
        (r) => r.kind === "leave" && r.status === "pending"
      );
      assert.ok(pendingLeave);
      updateExpertShiftRequestDecision("exp-spa-02", pendingLeave.id, "approved", "OK");
      const careStoreAfter = readExpertStore("exp-spa-02");
      const approvedLeave = careStoreAfter.shiftRequests.find((r) => r.id === pendingLeave.id);
      assert.strictEqual(approvedLeave?.status, "approved");

      // 3. Ghi chú dịch vụ của exp-spa-01 đồng bộ sang Sổ sức khỏe phía Khách hàng
      const spaStore = readExpertStore("exp-spa-01");
      writeExpertStore("exp-spa-01", {
        ...spaStore,
        healthEntries: [
          {
            id: "he-spa-sync-test",
            petId: "pet-001",
            kind: "service_note",
            date: "2026-11-12",
            title: "Hoàn tất tắm thảo mộc & cắt tỉa",
            detail: "Da sạch, bé hợp tác tốt",
            authorName: "Phan Thị Đình Thùy",
          },
          ...spaStore.healthEntries,
        ],
      });
      const customerRecords = getDoctorCareRecordsForCustomerPet("pet-2", "Bơ");
      assert.ok(
        customerRecords.some((r) => r.id === "vet-sync-he-spa-sync-test")
      );

      // 4. Lễ tân check-in ("Đã đến") đồng bộ sang NVCS vẫn giữ upcoming + checkedInAt (không tụt về pending)
      // Chọn ngày tương lai (không phải Chủ Nhật) so với đồng hồ hiện tại để test bền vững theo thời gian
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 2);
      if (futureDate.getDay() === 0) futureDate.setDate(futureDate.getDate() + 1);
      const futureIso = `${futureDate.getFullYear()}-${String(
        futureDate.getMonth() + 1
      ).padStart(2, "0")}-${String(futureDate.getDate()).padStart(2, "0")}`;

      syncCustomerBookingToExpertStore(
        {
          id: "bk-checkin-test",
          code: "ANM-CHK-001",
          service: "Spa & tắm",
          serviceSlug: "spa-tam",
          doctorId: "exp-spa-01",
          petType: "Chó",
          petName: "Bơ",
          date: futureIso,
          timeSlot: "09:00",
          fullName: "Trần Anh Tuấn",
          phone: "0903112233",
          status: "Đã đến",
          createdAt: "2026-11-22T08:00:00Z",
        },
        "LT. Trần Ngọc Bảo Trâm"
      );
      const syncedCheckin = readExpertStore("exp-spa-01").appointments.find(
        (a) => a.code === "ANM-CHK-001"
      );
      assert.strictEqual(syncedCheckin?.status, "upcoming");
      assert.ok(syncedCheckin?.checkedInAt);

      // 5. Manager tạo nghỉ đột xuất cho exp-spa-01 ngày futureIso -> khóa ca & liệt kê lịch bị ảnh hưởng
      const emgRes = createEmergencyLeaveByManager(
        "exp-spa-01",
        futureIso,
        "NVCS báo ốm đột xuất qua video call"
      );
      assert.strictEqual(emgRes.ok, true);
      assert.strictEqual(emgRes.request?.leaveType, "emergency");
      assert.ok(emgRes.impactedAppointments.some((a) => a.code === "ANM-CHK-001"));

      // 6. Quỹ nghỉ phép tháng phải đếm chính xác emergencyDays khớp với usedDays
      const afterEmgStore = readExpertStore("exp-spa-01");
      const emgQuota = evaluateMonthlyLeaveQuota(
        afterEmgStore.shiftRequests,
        afterEmgStore.shifts,
        "exp-spa-01",
        futureIso
      );
      assert.strictEqual(emgQuota.emergencyDays, 1);
      assert.strictEqual(
        emgQuota.usedDays,
        emgQuota.rotationalDays + emgQuota.sickDays + emgQuota.unpaidDays + emgQuota.emergencyDays
      );
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it("resolves demo and custom backend specialist identities consistently", () => {
    assert.deepStrictEqual(resolveExpertIdentityFromSession({ email: "spa@animora.vn" }), {
      expertId: "exp-spa-01",
      identityOverride: null,
    });
    assert.deepStrictEqual(resolveExpertIdentityFromSession({ email: "care2@animora.vn" }), {
      expertId: "exp-spa-02",
      identityOverride: null,
    });
    assert.deepStrictEqual(resolveExpertIdentityFromSession({ email: "vet.toan@animora.vn" }), {
      expertId: "exp-vet-02",
      identityOverride: null,
    });
    const customCare = resolveExpertIdentityFromSession({
      email: "nvcs.new@animora.vn",
      fullName: "Nguyễn Thị Hoa",
      role: "care_staff",
    });
    assert.ok(customCare?.expertId.startsWith("exp-spa-custom-"));
    assert.notStrictEqual(customCare?.expertId, "exp-spa-01");
    assert.strictEqual(customCare?.identityOverride?.fullName, "Nguyễn Thị Hoa");
    assert.strictEqual(customCare?.identityOverride?.expertType, "groomer");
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
        expertName: "BS. Lê Huy Hoàng",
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
        expertName: "BS. Lê Huy Hoàng",
        timestampIso: "2026-11-22T10:05:00Z",
      }
    );

    assert.ok(afterConfirm.allergies?.includes("Bé mới bị nổi mẩn đỏ khi ăn tôm biển"));
    assert.strictEqual(afterConfirm.customerNotes?.[0].confirmedByExpert, true);
    assert.strictEqual(afterConfirm.customerNotes?.[0].confirmedTarget, "allergies");
    assert.strictEqual(afterConfirm.medicalUpdateLogs?.length, 2);
  });

  it("dispenses medicine directly from shared warehouse, guards duplicate slot dispensing, and blocks negative stock (v1.4 Mục 4 & 8)", () => {
    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
      dispatchEvent: () => true,
    };

    try {
      const beforeItems = readMedicineBoxItems("exp-vet-01");
      const target = beforeItems[0];
      assert.ok(target);
      const initialWarehouse = target.warehouseStock;

      // 1. Xuất dùng 2 đơn vị cho ca ANM-RX-101 -> trừ trực tiếp kho chung
      const res1 = recordDoctorMedicineUsage({
        expertId: "exp-vet-01",
        expertName: "BS. Lê Huy Hoàng",
        shopProductId: target.shopProductId,
        quantity: 2,
        referenceCode: "ANM-RX-101",
        preventDuplicateForReference: true,
      });
      assert.strictEqual(res1.ok, true);
      assert.strictEqual(res1.afterWarehouseStock, initialWarehouse - 2);

      // 2. Chống xuất trùng cùng mã ca khám + cùng thuốc
      const dupRes = recordDoctorMedicineUsage({
        expertId: "exp-vet-01",
        expertName: "BS. Lê Huy Hoàng",
        shopProductId: target.shopProductId,
        quantity: 1,
        referenceCode: "ANM-RX-101",
        preventDuplicateForReference: true,
      });
      assert.strictEqual(dupRes.ok, false);
      assert.ok(dupRes.error?.includes("mỗi dòng dịch vụ chỉ xuất 1 lần"));

      // 3. Chặn xuất âm khi nhập vượt tồn kho chung hiện có
      const negRes = recordDoctorMedicineUsage({
        expertId: "exp-vet-01",
        expertName: "BS. Lê Huy Hoàng",
        shopProductId: target.shopProductId,
        quantity: initialWarehouse + 50,
        referenceCode: "ANM-RX-102",
      });
      assert.strictEqual(negRes.ok, false);
      assert.strictEqual(negRes.insufficientStock, true);

      // 4. Báo Quản lý bổ sung kho ngay khi bị chặn xuất âm
      const reportRes = reportOutOfStockToManager({
        expertId: "exp-vet-01",
        expertName: "BS. Lê Huy Hoàng",
        shopProductId: target.shopProductId,
        requestedQty: initialWarehouse + 10,
        availableQty: initialWarehouse - 2,
        referenceCode: "ANM-RX-102",
      });
      assert.strictEqual(reportRes.ok, true);
      assert.strictEqual(reportRes.request?.type, "add");
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it("preserves isPreferredStaff (+10%) across sync and blocks regular leave on preferred-staff days (v1.5 BR-STF-01)", () => {
    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
      dispatchEvent: () => true,
    };

    try {
      syncCustomerBookingToExpertStore(
        {
          id: "bk-pref-01",
          code: "ANM-PREF-01",
          service: "Khám tổng quát",
          serviceSlug: "kham-tong-quat",
          doctorId: "exp-vet-01",
          petType: "Chó",
          petName: "Bơ",
          date: "2026-11-28",
          timeSlot: "09:00 - 10:00",
          fullName: "Nguyễn Minh Anh",
          phone: "0909111222",
          status: "Đã xác nhận",
          isPreferredStaff: true,
          preferredStaffSurcharge: 30000,
          createdAt: "2026-11-24T08:00:00Z",
        },
        "Khách hàng"
      );

      // Giả lập BS đã gắn medicalRecordId rồi LT cập nhật Check-in -> không ghi đè mất dữ liệu BS & vẫn giữ isPreferredStaff
      const firstStore = readExpertStore("exp-vet-01");
      writeExpertStore("exp-vet-01", {
        ...firstStore,
        appointments: firstStore.appointments.map((a) =>
          a.code === "ANM-PREF-01" ? { ...a, medicalRecordId: "mr-keep-01" } : a
        ),
      });

      syncCustomerBookingToExpertStore(
        {
          id: "bk-pref-01",
          code: "ANM-PREF-01",
          service: "Khám tổng quát",
          serviceSlug: "kham-tong-quat",
          doctorId: "exp-vet-01",
          petType: "Chó",
          petName: "Bơ",
          date: "2026-11-28",
          timeSlot: "09:00 - 10:00",
          fullName: "Nguyễn Minh Anh",
          phone: "0909111222",
          status: "Đã đến",
          createdAt: "2026-11-24T08:00:00Z",
        },
        "Lễ tân"
      );

      const synced = readExpertStore("exp-vet-01").appointments.find(
        (a) => a.code === "ANM-PREF-01"
      );
      assert.strictEqual(synced?.isPreferredStaff, true);
      assert.strictEqual(synced?.preferredStaffSurcharge, 30000);
      assert.strictEqual(synced?.medicalRecordId, "mr-keep-01");

      const leaveCheck = canRequestRegularLeaveOnDate(
        "2026-11-28",
        readExpertStore("exp-vet-01").appointments,
        "exp-vet-01",
        "2026-11-24"
      );
      assert.strictEqual(leaveCheck.allowed, false);
      assert.strictEqual(leaveCheck.conflictingAppointments.length, 1);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it("syncs BS emergency coordination request to 'Cần điều phối' and protects sibling NVCS lines & timeSlot on multi-service bookings", () => {
    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
      dispatchEvent: () => true,
    };

    try {
      const multiBooking = {
        id: "bk-multi-v15",
        code: "ANM-MULTI-15",
        service: "Khám tổng quát + Tắm Spa",
        doctorId: "exp-vet-01",
        doctorName: "BS. Lê Huy Hoàng",
        petType: "Chó",
        petName: "Mochi",
        date: "2026-11-27",
        startTime: "09:00",
        endTime: "11:00",
        timeSlot: "09:00 - 11:00",
        fullName: "Phạm Gia Bảo",
        phone: "0908333444",
        status: "Đã đến" as const,
        createdAt: "2026-11-25T08:00:00Z",
        items: [
          {
            id: "line-vet",
            serviceSlug: "kham-tong-quat",
            serviceName: "Khám tổng quát",
            category: "vet" as const,
            durationMinutes: 60,
            startTime: "09:00",
            endTime: "10:00",
            doctorId: "exp-vet-01",
            staffName: "BS. Lê Huy Hoàng",
            isPreferredStaff: true,
            basePrice: 300000,
            preferredStaffSurcharge: 30000,
            finalPrice: 330000,
            status: "pending" as const,
          },
          {
            id: "line-spa",
            serviceSlug: "spa-tam",
            serviceName: "Tắm Spa thảo mộc",
            category: "spa" as const,
            durationMinutes: 60,
            startTime: "10:00",
            endTime: "11:00",
            doctorId: "exp-spa-01",
            staffName: "Phan Thị Đình Thùy",
            isPreferredStaff: false,
            basePrice: 250000,
            preferredStaffSurcharge: 0,
            finalPrice: 250000,
            status: "pending" as const,
          },
        ],
      };

      storageMap.set(ADMIN_BOOKINGS_STORAGE_KEY, JSON.stringify([multiBooking]));
      syncMultiServiceBookingToAllExperts(multiBooking, "Khách hàng");

      // Cả BS lẫn NVCS đều nhận đúng dòng dịch vụ riêng
      const vetAppt = readExpertStore("exp-vet-01").appointments.find(
        (a) => a.id === "apt-cust-bk-multi-v15-line-0"
      );
      const spaAppt = readExpertStore("exp-spa-01").appointments.find(
        (a) => a.id === "apt-cust-bk-multi-v15-line-1"
      );
      assert.ok(vetAppt);
      assert.ok(spaAppt);
      assert.strictEqual(vetAppt.isPreferredStaff, true);
      assert.strictEqual(spaAppt.isPreferredStaff, false);

      // 1. BS hoàn tất dòng Khám (line-0) -> KHÔNG được đóng sớm dòng Spa của NVCS và giữ nguyên timeSlot "09:00 - 11:00"
      syncExpertAppointmentToAdminBookings({
        ...vetAppt,
        status: "completed",
        completedAt: "2026-11-27 10:00",
      });
      const afterVetDone = JSON.parse(
        storageMap.get(ADMIN_BOOKINGS_STORAGE_KEY) || "[]"
      )[0];
      assert.strictEqual(afterVetDone.status, "Đang làm");
      assert.strictEqual(afterVetDone.timeSlot, "09:00 - 11:00");
      assert.strictEqual(afterVetDone.items[0].status, "done");
      assert.strictEqual(afterVetDone.items[1].status, "pending");

      // 2. NVCS hoàn tất dòng Spa (line-1) -> lúc này toàn bộ đơn mới chuyển sang "Hoàn thành"
      syncExpertAppointmentToAdminBookings({
        ...spaAppt,
        status: "completed",
        completedAt: "2026-11-27 11:00",
      });
      const afterBothDone = JSON.parse(
        storageMap.get(ADMIN_BOOKINGS_STORAGE_KEY) || "[]"
      )[0];
      assert.strictEqual(afterBothDone.status, "Hoàn thành");
      assert.strictEqual(afterBothDone.items[1].status, "done");

      // 3. BS bấm Báo Quản lý điều phối (Nghỉ đột xuất) trên đơn khác -> chuyển thẳng sang "Cần điều phối"
      const singleBooking = {
        id: "bk-emg-coord",
        code: "ANM-EMG-99",
        service: "Khám tổng quát",
        doctorId: "exp-vet-01",
        petType: "Mèo",
        petName: "Nấm",
        date: "2026-11-28",
        timeSlot: "14:00 - 15:00",
        fullName: "Lê Minh",
        phone: "0912345678",
        status: "Đã xác nhận" as const,
        createdAt: "2026-11-25T09:00:00Z",
      };
      storageMap.set(ADMIN_BOOKINGS_STORAGE_KEY, JSON.stringify([singleBooking]));
      syncCustomerBookingToExpertStore(singleBooking, "Khách hàng");
      const emgAppt = readExpertStore("exp-vet-01").appointments.find(
        (a) => a.code === "ANM-EMG-99"
      )!;
      syncExpertAppointmentToAdminBookings({
        ...emgAppt,
        cancelRequest: {
          reason: "BS sốt cao đột xuất",
          requestedAt: "2026-11-28T07:30:00Z",
          status: "pending_admin",
        },
      });
      const coordBooking = JSON.parse(
        storageMap.get(ADMIN_BOOKINGS_STORAGE_KEY) || "[]"
      )[0];
      assert.strictEqual(coordBooking.status, "Cần điều phối");
      assert.strictEqual(coordBooking.needsEmergencyReassign, true);
      assert.strictEqual(coordBooking.emergencyNote, "BS sốt cao đột xuất");
      assert.strictEqual(coordBooking.timeSlot, "14:00 - 15:00");
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it("unifies prescription unit math across BS/KH/LT, syncs multi-service Rx to counter, reads manager custom shifts, and preserves doctor medical locks on pet hide/note sync", () => {
    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
      dispatchEvent: () => true,
    };

    try {
      // 1. Công thức SSOT tính số đơn vị thuốc khớp mọi cổng
      assert.strictEqual(computePrescriptionLineUnits(5), 1);
      assert.strictEqual(computePrescriptionLineUnits(14), 2);
      assert.strictEqual(computePrescriptionLineUnits(15), 3);

      // 2. Lễ tân tìm thấy đơn thuốc BS kê trên lịch nhiều dịch vụ (apt-cust-...-line-0) và tính đúng quantity = 2 cho 14 ngày
      const vetStore = readExpertStore("exp-vet-01");
      writeExpertStore("exp-vet-01", {
        ...vetStore,
        prescriptions: [
          {
            id: "rx-multi-14d",
            code: "RX-MULTI-14",
            expertId: "exp-vet-01",
            petId: "pet-001",
            ownerId: "own-001",
            appointmentId: "apt-cust-bk-rx-multi-line-0",
            issuedAt: "2026-11-27",
            diagnosis: "Viêm da dị ứng",
            severity: "mild",
            lines: [
              {
                medicineId: MEDICINE_CATALOG[0].id,
                dosage: "1 viên/ngày",
                days: 14,
                instruction: "Uống sau ăn",
              },
            ],
            refillsAllowed: 1,
            refillsUsed: 0,
            refillLog: [],
          },
          ...vetStore.prescriptions,
        ],
      });

      const foundRx = findPrescriptionsForBooking({
        id: "bk-rx-multi",
        code: "ANM-RX-MULTI",
        service: "Khám tổng quát + Tắm Spa",
        petType: "Chó",
        petName: "Mochi",
        date: "2026-11-27",
        fullName: "Phạm Gia Bảo",
        phone: "0908333444",
        createdAt: "2026-11-27T08:00:00Z",
      });
      assert.strictEqual(foundRx.length, 1);
      assert.strictEqual(foundRx[0].lines[0].quantity, 2);
      assert.strictEqual(
        foundRx[0].totalAmount,
        foundRx[0].lines[0].unitPrice * 2
      );

      // 3. Đọc Ca bổ sung & Khóa slot tạm của Quản lý cho BS qua hàm SSOT
      storageMap.set(
        CUSTOM_SHIFTS_STORAGE_KEY,
        JSON.stringify([
          {
            id: "cs-1",
            date: "2026-11-28",
            startTime: "15:00",
            endTime: "17:00",
            staffId: "st-1", // linkedExpertId = exp-vet-01
            kind: "blocked",
            reason: "Họp giao ban chuyên môn",
            createdBy: "Manager",
            updatedAt: "2026-11-27T08:00:00Z",
          },
          {
            id: "cs-2",
            date: "2026-11-28",
            startTime: "08:00",
            endTime: "10:00",
            staffId: "st-5", // exp-vet-03 (không thuộc exp-vet-01)
            kind: "supplemental",
            reason: "Tăng cường cao điểm",
            createdBy: "Manager",
            updatedAt: "2026-11-27T08:00:00Z",
          },
        ])
      );
      const vet1CustomShifts = readManagerCustomShiftsForExpert("exp-vet-01");
      assert.strictEqual(vet1CustomShifts.length, 1);
      assert.strictEqual(vet1CustomShifts[0].kind, "blocked");

      // 4. Đồng bộ ẩn pet & ghi chú KH không được ghi đè 4 trường đã khóa y tế (medicalLocked) của BS
      writeExpertPetsRegistry([
        {
          id: "pet-locked-1",
          name: "Pudding",
          species: "hamster",
          breed: "Hamster Bear",
          gender: "female",
          birthDate: "2025-05-01",
          weightKg: 0.14,
          photo: "/hamster.jpg",
          ownerId: "own-001",
          allergies: "Dị ứng mùn cưa thông",
          behaviors: "Nhạy cảm tiếng ồn",
          isNeutered: false,
          medicalLocked: true,
        },
      ]);

      syncCustomerPetToExpertRegistry({
        id: "pet-locked-1",
        name: "Pudding",
        species: "Chuột",
        weight: "0.99 kg", // cố tình truyền cân nặng khác -> phải bị bỏ qua vì medicalLocked = true
        allergies: "Không có",
        isHidden: true,
        hiddenAt: "2026-11-27T09:00:00Z",
      });

      const afterHide = readExpertPetsRegistry().find(
        (p) => p.id === "pet-locked-1"
      );
      assert.strictEqual(afterHide?.isHidden, true);
      assert.strictEqual(afterHide?.weightKg, 0.14);
      assert.strictEqual(afterHide?.allergies, "Dị ứng mùn cưa thông");

      // Thêm ghi chú cho bé chưa có trong registry (có fallbackPet) -> tự tạo & giữ nguyên ghi chú
      appendCustomerNoteToExpertPet("pet-brand-new", "Bông", "Bé hay nôn khi đi xe", {
        id: "pet-brand-new",
        name: "Bông",
        species: "Thỏ",
        breed: "Holland Lop",
        weight: "1.8 kg",
      });
      const brandNew = readExpertPetsRegistry().find(
        (p) => p.id === "pet-brand-new"
      );
      assert.ok(brandNew);
      assert.strictEqual(brandNew.species, "rabbit");
      assert.strictEqual(brandNew.customerNotes?.length, 1);
      assert.strictEqual(brandNew.customerNotes?.[0].content, "Bé hay nôn khi đi xe");
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it("keeps same-named pets of different owners strictly separate and isolates custom doctor sessions", () => {
    const storeMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storeMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storeMap.set(k, v);
        },
        removeItem: (k: string) => {
          storeMap.delete(k);
        },
      },
      dispatchEvent: () => true,
    };

    try {
      // 1. Ánh xạ ID bác sĩ nhất quán theo STAFF_PROFILES (không còn lẫn st-1 ↔ st-5)
      assert.strictEqual(resolveExpertStoreKey("st-1").expertId, "exp-vet-01");
      assert.strictEqual(resolveExpertStoreKey("st-4").expertId, "exp-vet-02");
      assert.strictEqual(resolveExpertStoreKey("st-5").expertId, "exp-vet-03");

      // 2. Tài khoản BS mới ngoài demo có expertId riêng biệt, không ghi đè exp-vet-01
      const customSession = resolveExpertIdentityFromSession({
        id: "u-vet-new-99",
        email: "bs.minh@animora.vn",
        fullName: "BS. Trần Văn Minh",
        role: "vet",
      });
      assert.ok(customSession);
      assert.notStrictEqual(customSession.expertId, "exp-vet-01");
      assert.ok(customSession.expertId.startsWith("exp-vet-custom-"));

      // 3. Đồng bộ bé trùng tên "Bơ" từ chủ nuôi MỚI (không được gộp vào pet-001 của own-001 Trần Anh Tuấn!)
      const newPetId = syncCustomerPetToExpertRegistry({
        id: "pet-owner-moi-bo",
        name: "Bơ",
        species: "Chó",
        breed: "Poodle",
        weight: "4.5 kg",
        ownerName: "Nguyễn Văn An",
        ownerPhone: "0909 555 888",
        ownerEmail: "vanan@example.com",
      });
      assert.strictEqual(newPetId, "pet-owner-moi-bo");
      const petsAfter = readExpertPetsRegistry();
      const originalBo = petsAfter.find((p) => p.id === "pet-001");
      const newBo = petsAfter.find((p) => p.id === "pet-owner-moi-bo");
      assert.ok(originalBo);
      assert.ok(newBo);
      assert.strictEqual(originalBo.ownerId, "own-001");
      assert.notStrictEqual(newBo.ownerId, "own-001");

      const ownersAfter = readExpertOwnersRegistry();
      const newOwner = ownersAfter.find((o) => o.id === newBo.ownerId);
      assert.ok(newOwner);
      assert.strictEqual(newOwner.fullName, "Nguyễn Văn An");
      assert.strictEqual(newOwner.phone, "0909 555 888");

      // 4. Đặt lịch cho khách mới có thú cưng trùng tên "Mochi" (trùng tên với pet-009 của own-007) -> tách riêng 100%
      syncCustomerBookingToExpertStore(
        {
          id: "bk-same-name-mochi",
          code: "ANM-SAME-NAME-01",
          service: "Khám tổng quát",
          serviceSlug: "kham-tong-quat",
          doctorId: "exp-vet-02",
          doctorName: "BS. Ngô Phước Toàn",
          petType: "Mèo",
          petName: "Mochi",
          petBreed: "Mèo ta",
          date: "2026-12-02",
          timeSlot: "10:00 - 10:45",
          fullName: "Lê Minh Quân",
          phone: "0988 123 999",
          email: "minhquan@example.com",
          status: "Đã xác nhận",
          createdAt: "2026-11-27T08:00:00Z",
        },
        "exp-vet-02"
      );
      const vet2Store = readExpertStore("exp-vet-02");
      const syncedAppt = vet2Store.appointments.find(
        (a) => a.code === "ANM-SAME-NAME-01"
      );
      assert.ok(syncedAppt);
      assert.notStrictEqual(syncedAppt.petId, "pet-009");
      assert.notStrictEqual(syncedAppt.ownerId, "own-007");
      const createdMochi = readExpertPetsRegistry().find(
        (p) => p.id === syncedAppt.petId
      );
      assert.ok(createdMochi);
      assert.strictEqual(createdMochi.ownerId, syncedAppt.ownerId);

      // 5. normalizeExpertStore tự hồi phục seed riêng cho cache cũ rỗng của BS 2 & lọc bỏ sổ sức khỏe rò rỉ từ BS 1
      const staleEmptyVet2 = {
        ...getInitialExpertStore("exp-vet-02"),
        appointments: [],
        medicalRecords: [],
        prescriptions: [],
        reviews: [],
        notifications: [],
        healthEntries: [
          {
            id: "leaked-from-vet1",
            petId: "pet-001",
            kind: "vaccine" as const,
            date: "2024-03-10",
            title: "Leaked entry",
            authorName: "BS. Lê Huy Hoàng",
          },
        ],
        weightLogs: [{ petId: "pet-001", date: "2024-02-01", weightKg: 10.9 }],
      };
      const normalized = normalizeExpertStore(staleEmptyVet2, "exp-vet-02");
      assert.ok(normalized.appointments.length >= 5);
      assert.ok(normalized.medicalRecords.length >= 2);
      assert.strictEqual(
        normalized.healthEntries.some((h) => h.petId === "pet-001"),
        false
      );
      assert.strictEqual(
        normalized.weightLogs.some((w) => w.petId === "pet-001"),
        false
      );
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});
