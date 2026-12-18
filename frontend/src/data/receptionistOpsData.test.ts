import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeVietnamPhone,
  isValidVietnamPhone,
  findOrCreateWalkInCustomer,
  upgradeWalkInToWebAccount,
  createWalkInPetProfile,
  getActivePetsForBooking,
  evaluateCustomerViolationStatus,
  evaluateWeightPriceAdjustment,
  applyWeightPriceDecision,
  collectBookingPaymentAndIssueInvoice,
  createManualRefundOrCompensation,
  type WalkInCustomerRecord,
  type WalkInPetRecord,
} from "./receptionistOpsData";
import type { Booking } from "@/types";

const SAMPLE_WALK_IN_CUSTOMERS: WalkInCustomerRecord[] = [
  {
    id: "cus-walkin-3",
    fullName: "Cô Nguyễn Thị Bạch Tuyết",
    phone: "0915888999",
    isWalkInGuest: true,
    hasWebAccount: false,
    createdBy: "LT. Phan Thị Đình Thùy",
    createdAt: "2026-11-20T08:30:00.000Z",
  },
];

const SAMPLE_WALK_IN_PETS: WalkInPetRecord[] = [
  {
    id: "wpet-1",
    customerId: "cus-walkin-3",
    ownerName: "Cô Nguyễn Thị Bạch Tuyết",
    ownerPhone: "0915888999",
    name: "Lu",
    species: "Chó",
    breed: "Poodle",
    gender: "Đực",
    age: "2 tuổi",
    weightKg: 4.5,
    allergies: "Không rõ",
    declarationSource: "customer_declared",
    lockedByVet: false,
    isHidden: false,
    createdBy: "LT. Phan Thị Đình Thùy",
    createdAt: "2026-11-20T08:31:00.000Z",
  },
];

test("1. Chuẩn hóa SĐT, tìm trước khi tạo khách vãng lai chống trùng và nâng cấp lên tài khoản Web", () => {
  assert.equal(normalizeVietnamPhone("+84 915 888 999"), "0915888999");
  assert.equal(isValidVietnamPhone("0915 888 999"), true);
  assert.equal(isValidVietnamPhone("012345"), false);
  assert.equal(isValidVietnamPhone("0902123123123"), false);
  assert.throws(
    () =>
      findOrCreateWalkInCustomer({
        fullName: "Tuan Anh 111",
        phone: "0909888777",
        existingCustomers: SAMPLE_WALK_IN_CUSTOMERS,
        actorName: "LT. Phan Thị Đình Thùy",
      }),
    /không được chứa chữ số/
  );

  // Tìm khách đã tồn tại (Cô Nguyễn Thị Bạch Tuyết - 0915888999) -> không tạo trùng
  const existingRes = findOrCreateWalkInCustomer({
    fullName: "Tên Khác",
    phone: "+84 915-888-999",
    existingCustomers: SAMPLE_WALK_IN_CUSTOMERS,
    actorName: "LT. Phan Thị Đình Thùy",
  });
  assert.equal(existingRes.created, false);
  assert.equal(existingRes.customer.id, "cus-walkin-3");

  // Tạo khách vãng lai mới không cần mật khẩu
  const newRes = findOrCreateWalkInCustomer({
    fullName: "Bác Trần Văn Bình",
    phone: "0909 123 456",
    existingCustomers: SAMPLE_WALK_IN_CUSTOMERS,
    actorName: "LT. Phan Thị Đình Thùy",
  });
  assert.equal(newRes.created, true);
  assert.equal(newRes.customer.isWalkInGuest, true);
  assert.equal(newRes.customer.hasWebAccount, false);
  assert.ok(newRes.auditLog);

  // Nâng cấp khách vãng lai lên tài khoản Web bằng OTP
  const upg = upgradeWalkInToWebAccount({
    customerId: newRes.customer.id,
    email: "tranvanbinh@gmail.com",
    authMethod: "otp",
    otpCode: "123456",
    existingCustomers: newRes.customers,
    actorName: "LT. Phan Thị Đình Thùy",
  });
  assert.equal(upg.updatedCustomer.hasWebAccount, true);
  assert.equal(upg.webUserAccount.id, newRes.customer.id);
  assert.equal(upg.webUserAccount.phone, "0909123456");
});

test("2. Giới hạn 4 loài (Chó, Mèo, Chuột, Thỏ), đánh dấu 'Do khách khai' và lọc thú cưng đã ẩn", () => {
  // Tạo thú cưng thuộc 4 loài hợp lệ
  const created = createWalkInPetProfile({
    customerId: "cus-walkin-3",
    ownerName: "Cô Nguyễn Thị Bạch Tuyết",
    ownerPhone: "0915888999",
    name: "Jerry",
    species: "Chuột",
    weightKg: 0.4,
    allergies: "Dị ứng mùn cưa thông",
    existingPets: SAMPLE_WALK_IN_PETS,
    actorName: "LT. Phan Thị Đình Thùy",
  });
  assert.equal(created.pet.species, "Chuột");
  assert.equal(created.pet.declarationSource, "customer_declared");
  assert.equal(created.pet.lockedByVet, false);

  // Chặn loài ngoài phạm vi (Chim, Bò sát...)
  assert.throws(
    () =>
      createWalkInPetProfile({
        customerId: "cus-walkin-3",
        ownerName: "Cô Nguyễn Thị Bạch Tuyết",
        ownerPhone: "0915888999",
        name: "Rio",
        species: "Chim",
        existingPets: SAMPLE_WALK_IN_PETS,
        actorName: "LT. Phan Thị Đình Thùy",
      }),
    /chỉ nhận 4 loài: Chó, Mèo, Chuột, Thỏ/
  );

  // Hàm dùng chung getActivePetsForBooking ẩn các thú cưng có isHidden = true
  const activeOnly = getActivePetsForBooking([
    { id: "1", name: "A", isHidden: false },
    { id: "2", name: "B", isHidden: true },
  ]);
  assert.equal(activeOnly.length, 1);
  assert.equal(activeOnly[0].id, "1");
});

test("3. Đếm violation trong 90 ngày, khóa trả sau khi đạt 2 lỗi và mở khóa sau 2 ca trả trước hoàn thành", () => {
  const now = new Date("2026-11-22T10:00:00.000Z");
  const phone = "0977888999";

  const bookings: Booking[] = [
    {
      id: "v1",
      code: "DL-V1",
      service: "Khám tổng quát",
      petType: "Chó",
      date: "2026-11-01",
      timeSlot: "09:00",
      fullName: "Khách Vi Phạm",
      phone,
      paymentTiming: "postpaid",
      status: "Không đến",
      noShowMarkedAt: "2026-11-01T09:20:00.000Z",
      createdAt: "2026-10-30T08:00:00.000Z",
    },
    {
      id: "v2",
      code: "DL-V2",
      service: "Spa & tắm",
      petType: "Chó",
      date: "2026-11-10",
      timeSlot: "10:00",
      fullName: "Khách Vi Phạm",
      phone,
      paymentTiming: "postpaid",
      status: "Đã hủy",
      cancelledAt: "2026-11-10T01:30:00.000Z",
      cancellationFee: 100000,
      createdAt: "2026-11-08T08:00:00.000Z",
    },
  ];

  const lockedState = evaluateCustomerViolationStatus(phone, bookings, now);
  assert.equal(lockedState.violationCount, 2);
  assert.equal(lockedState.isPostpaidLocked, true);
  assert.ok(lockedState.lockReasonMessage?.includes("khóa lựa chọn"));

  // Sau khi đã chạm 2/2 và bị khóa Trả sau, không cộng dồn lên 3/2
  const withExtraViolation: Booking[] = [
    ...bookings,
    {
      id: "v3-after-lock",
      code: "DL-V3",
      service: "Khám tổng quát",
      petType: "Chó",
      date: "2026-11-11",
      timeSlot: "09:00",
      fullName: "Khách Vi Phạm",
      phone,
      paymentTiming: "postpaid",
      status: "Không đến",
      noShowMarkedAt: "2026-11-11T09:20:00.000Z",
      createdAt: "2026-11-10T08:00:00.000Z",
    },
  ];
  const cappedState = evaluateCustomerViolationStatus(phone, withExtraViolation, now);
  assert.equal(cappedState.violationCount, 2);
  assert.equal(cappedState.isPostpaidLocked, true);
  assert.equal(cappedState.violatingBookings?.length, 2);

  // ver1.4.1 (🔴2): Đơn online hẹn "counter" hoặc chưa thanh toán (unpaid) KHÔNG được tính mở khóa
  const bookingsWithLoopholeAttempt: Booking[] = [
    ...bookings,
    {
      id: "p-unpaid",
      code: "DL-P-UNPAID",
      service: "Khám tổng quát",
      petType: "Chó",
      date: "2026-11-12",
      timeSlot: "09:00",
      fullName: "Khách Vi Phạm",
      phone,
      bookingChannel: "online",
      paymentTiming: "prepaid",
      paymentState: "unpaid",
      paymentMethod: "online",
      status: "Hoàn thành",
      completedAt: "2026-11-12T10:00:00.000Z",
      createdAt: "2026-11-11T08:00:00.000Z",
    },
    {
      id: "p-online-counter",
      code: "DL-P-COUNTER",
      service: "Khám tổng quát",
      petType: "Chó",
      date: "2026-11-13",
      timeSlot: "09:00",
      fullName: "Khách Vi Phạm",
      phone,
      bookingChannel: "online",
      paymentTiming: "prepaid",
      paymentState: "paid",
      paymentMethod: "counter",
      status: "Hoàn thành",
      completedAt: "2026-11-13T10:00:00.000Z",
      createdAt: "2026-11-12T08:00:00.000Z",
    },
  ];
  const stillLocked = evaluateCustomerViolationStatus(phone, bookingsWithLoopholeAttempt, now);
  assert.equal(stillLocked.isPostpaidLocked, true);
  assert.equal(stillLocked.prepaidCompletedSinceLock, 0);

  // Khách hoàn thành 2 ca trả trước thực tế sau thời điểm bị khóa -> mở lại quyền trả sau & ghi postpaidUnlockedAt
  const bookingsWith2Prepaid: Booking[] = [
    ...bookings,
    {
      id: "p1",
      code: "DL-P1",
      service: "Khám tổng quát",
      petType: "Chó",
      date: "2026-11-15",
      timeSlot: "09:00",
      fullName: "Khách Vi Phạm",
      phone,
      bookingChannel: "online",
      paymentTiming: "prepaid",
      paymentState: "paid",
      paymentMethod: "vnpay",
      status: "Hoàn thành",
      completedAt: "2026-11-15T10:00:00.000Z",
      createdAt: "2026-11-14T08:00:00.000Z",
    },
    {
      id: "p2",
      code: "DL-P2",
      service: "Spa & tắm",
      petType: "Chó",
      date: "2026-11-18",
      timeSlot: "14:00",
      fullName: "Khách Vi Phạm",
      phone,
      bookingChannel: "counter",
      paymentTiming: "prepaid",
      paymentState: "paid",
      paymentMethod: "counter",
      status: "Hoàn thành",
      completedAt: "2026-11-18T15:30:00.000Z",
      createdAt: "2026-11-17T08:00:00.000Z",
    },
  ];

  const unlockedState = evaluateCustomerViolationStatus(phone, bookingsWith2Prepaid, now);
  assert.equal(unlockedState.isPostpaidLocked, false);
  assert.equal(unlockedState.violationCount, 0);
  assert.equal(unlockedState.postpaidUnlockedAt ? true : false, true);
});

test("4. Điều chỉnh giá theo cân nặng thực tế: Tự tính giá mới, Khách đồng ý vs. Khách từ chối (0đ, 0 violation)", () => {
  const spaBooking: Booking = {
    id: "bk-spa-1",
    code: "DL-2026-0999",
    serviceSlug: "spa-tam",
    service: "Spa & tắm",
    petType: "Chó",
    petName: "Bơ",
    weightRange: "under_5",
    declaredWeightKg: 4.2,
    estimatedPrice: 490000,
    paymentTiming: "prepaid",
    paymentState: "paid",
    date: "2026-11-22",
    timeSlot: "10:00",
    fullName: "Phan Thị Đinh Thùy",
    phone: "0337203332",
    status: "Đã đến",
    createdAt: "2026-11-21T08:00:00.000Z",
  };

  // Cân thực tế tăng lên 12.5kg (hạng 10_to_20 -> giá 790.000đ, chênh +300.000đ)
  const quote = evaluateWeightPriceAdjustment(spaBooking, 12.5);
  assert.equal(quote.oldPrice, 490000);
  assert.equal(quote.newPrice, 790000);
  assert.equal(quote.differenceAmount, 300000);
  assert.equal(quote.financialAction, "prepaid_surcharge");

  // Nhánh 1: Khách đồng ý -> tạo phiếu thu bù 300.000đ
  const accepted = applyWeightPriceDecision({
    booking: spaBooking,
    actualWeightKg: 12.5,
    weightSource: "counter_measured",
    customerAccepted: true,
    actorName: "LT. Phan Thị Đình Thùy",
  });
  assert.equal(accepted.updatedBooking.estimatedPrice, 790000);
  assert.equal(accepted.manualLedgerEntry?.kind, "surcharge");
  assert.equal(accepted.manualLedgerEntry?.amount, 300000);

  // Nhánh 2: Khách không đồng ý -> trả bé lại, 0đ, cancelWithoutPenalty = true, hoàn 100% tiền trả trước (490.000đ)
  const declined = applyWeightPriceDecision({
    booking: spaBooking,
    actualWeightKg: 12.5,
    weightSource: "vet_measured",
    customerAccepted: false,
    actorName: "LT. Phan Thị Đình Thùy",
  });
  assert.equal(declined.updatedBooking.status, "Đã hủy");
  assert.equal(declined.updatedBooking.cancelWithoutPenalty, true);
  assert.equal(declined.updatedBooking.cancellationFee, 0);
  assert.equal(declined.updatedBooking.refundAmount, 490000);
  assert.equal(declined.manualLedgerEntry?.kind, "refund");
  assert.equal(declined.manualLedgerEntry?.amount, 490000);

  // Kiểm tra đơn hủy do từ chối giá cân mới KHÔNG bị tính vào violation_count
  const violationCheck = evaluateCustomerViolationStatus(
    spaBooking.phone,
    [declined.updatedBooking],
    new Date("2026-11-22T12:00:00.000Z")
  );
  assert.equal(violationCheck.violationCount, 0);
});

test("6. Thu tiền ('Đã thu'), Xuất hóa đơn và Ghi nhận Hoàn/Bù tiền thủ công", () => {
  const booking: Booking = {
    id: "bk-pay-1",
    code: "DL-2026-0777",
    serviceSlug: "kham-tong-quat",
    service: "Khám tổng quát",
    petType: "Mèo",
    petName: "Mây Mây",
    weightRange: "under_5",
    estimatedPrice: 590000,
    paymentTiming: "postpaid",
    paymentState: "unpaid",
    date: "2026-11-22",
    timeSlot: "14:00",
    fullName: "Nguyễn Minh Anh",
    phone: "0901234567",
    status: "Đã đến",
    createdAt: "2026-11-22T08:00:00.000Z",
  };

  const collected = collectBookingPaymentAndIssueInvoice({
    booking,
    paymentMethod: "cash",
    actorName: "LT. Phan Thị Đình Thùy",
  });
  assert.equal(collected.updatedBooking.paymentState, "paid");
  assert.equal(collected.updatedBooking.status, "Hoàn thành");
  assert.ok(collected.invoice.invoiceCode.startsWith("INV-"));
  assert.equal(collected.invoice.finalAmount, 590000);

  const manualRef = createManualRefundOrCompensation({
    bookingId: booking.id,
    bookingCode: booking.code!,
    customerName: booking.fullName,
    customerPhone: booking.phone,
    kind: "refund",
    amount: 100000,
    method: "vnpay",
    reason: "Hoàn tiền chênh lệch hạng cân cho khách",
    actorName: "LT. Phan Thị Đình Thùy",
  });
  assert.equal(manualRef.entry.amount, 100000);
  assert.equal(manualRef.auditLog.action, "manual_refund_compensation");
});

