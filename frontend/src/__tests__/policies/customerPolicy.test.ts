import test from "node:test";
import assert from "node:assert/strict";
import {
  buildUnifiedCustomerDirectory,
  canAddCustomerInternalNote,
  canRestoreHiddenPet,
  canToggleCustomerAccountLock,
  computeCustomerDirectoryKpis,
  filterUnifiedCustomers,
  normalizeCustomerSpecies,
  type CustomerInternalNote,
  type UnifiedCustomerPet,
} from "@/policies/customerPolicy";
import { INITIAL_CUSTOMERS } from "@/components/admin/customers/customersData";
import type {
  WalkInCustomerRecord,
  WalkInPetRecord,
} from "@/data/receptionist/types";
import {
  buildDefaultBookings,
  type ExtendedBooking,
} from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { CustomerOrder } from "@/types/order.type";
import { createInitialPetProfiles } from "@/data/petProfilesData";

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
  {
    id: "cus-walkin-4",
    fullName: "Chú Lê Văn Hòa",
    phone: "0984111222",
    isWalkInGuest: true,
    hasWebAccount: false,
    createdBy: "LT. Phan Thị Đình Thùy",
    createdAt: "2026-11-21T09:15:00.000Z",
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
  {
    id: "wpet-3",
    customerId: "cus-walkin-2",
    ownerName: "Nguyễn Minh Anh",
    ownerPhone: "0901234567",
    name: "Cà Phê",
    species: "Mèo",
    breed: "Mèo Anh lông ngắn",
    gender: "Đực",
    age: "2.5 tuổi",
    weightKg: 4.9,
    allergies: "Không ghi nhận",
    declarationSource: "vet_locked",
    lockedByVet: true,
    isHidden: true,
    createdBy: "Hệ thống",
    createdAt: "2026-02-04T09:10:00.000Z",
  },
];

const SAMPLE_SHOP_ORDERS: CustomerOrder[] = [
  {
    id: "ord-1",
    orderCode: "ORD-94821",
    customerName: "Phan Thị Đinh Thùy",
    phone: "0337203332",
    shippingAddress: "TP. Thủ Đức",
    items: [{ productId: "prod-1", productName: "Hạt", quantity: 1, price: 480000 }],
    totalAmount: 480000,
    paymentMethod: "COD",
    fulfillmentMethod: "delivery",
    stockDeducted: true,
    status: "shipping",
    createdAt: "2026-11-03 10:24",
  },
  {
    id: "ord-3",
    orderCode: "ORD-94819",
    customerName: "Phan Thị Đinh Thùy",
    phone: "0337203332",
    shippingAddress: "Q.1, TP.HCM",
    items: [{ productId: "prod-3", productName: "Pate", quantity: 1, price: 400000 }],
    totalAmount: 400000,
    paymentMethod: "COD",
    fulfillmentMethod: "delivery",
    stockDeducted: true,
    status: "received",
    createdAt: "2026-11-01 09:00",
  },
];

test("BR-CUS-01 / EC-CUS-02: Phân quyền nghiêm ngặt QL vs AD (Khóa TK Web, Khôi phục Pet ẩn, Ghi chú nội bộ)", () => {
  const webCus = { accountType: "web" as const, hasWebAccount: true };
  const walkInCus = { accountType: "walk_in" as const, hasWebAccount: false };

  // Quản lý bị chặn khóa/mở tài khoản
  assert.equal(canToggleCustomerAccountLock("manager", webCus).allowed, false);
  // Admin bị chặn khóa khách vãng lai (chưa có TK Web)
  assert.equal(canToggleCustomerAccountLock("admin", walkInCus).allowed, false);
  // Admin được phép khóa/mở TK Web
  assert.equal(canToggleCustomerAccountLock("admin", webCus).allowed, true);

  // Chỉ Quản lý được khôi phục thú cưng ĐÃ ẨN; Admin bị chặn (read-only)
  const hiddenPet: Pick<UnifiedCustomerPet, "isHidden"> = { isHidden: true };
  const activePet: Pick<UnifiedCustomerPet, "isHidden"> = { isHidden: false };
  assert.equal(canRestoreHiddenPet("manager", hiddenPet).allowed, true);
  assert.equal(canRestoreHiddenPet("manager", activePet).allowed, false);
  assert.equal(canRestoreHiddenPet("admin", hiddenPet).allowed, false);

  // Chỉ Quản lý thêm ghi chú nội bộ
  assert.equal(canAddCustomerInternalNote("manager").allowed, true);
  assert.equal(canAddCustomerInternalNote("admin").allowed, false);
});

test("BR-CUS-05 / EC-CUS-06: Chuẩn 4 loài (Chó, Mèo, Chuột, Thỏ), loại Chim/Bò sát & không mang trường microchip", () => {
  assert.equal(normalizeCustomerSpecies("Chó"), "Chó");
  assert.equal(normalizeCustomerSpecies("Mèo"), "Mèo");
  assert.equal(normalizeCustomerSpecies("Thỏ"), "Thỏ");
  assert.equal(normalizeCustomerSpecies("Hamster"), "Chuột");
  assert.equal(normalizeCustomerSpecies("Chuột"), "Chuột");
  assert.equal(normalizeCustomerSpecies("Chim"), null);
  assert.equal(normalizeCustomerSpecies("Bò sát"), null);
  assert.equal(normalizeCustomerSpecies("Khác"), null);

  const now = new Date("2026-11-24T10:00:00.000Z");
  const profilesWithBirdAndChip = createInitialPetProfiles(now).map((p) => ({
    ...p,
    ownerPhone: "0337203332",
  }));

  const dir = buildUnifiedCustomerDirectory({
    seedCustomers: INITIAL_CUSTOMERS,
    walkInCustomers: SAMPLE_WALK_IN_CUSTOMERS,
    petProfiles: profilesWithBirdAndChip,
    walkInPets: SAMPLE_WALK_IN_PETS,
    bookings: [],
    shopOrders: [],
    now,
  });

  const thuy = dir.find((c) => c.phone === "0337203332");
  assert.ok(thuy);
  // Bé Rio (species = Chim) phải bị loại hoàn toàn
  assert.equal(
    thuy.allPets.some((p) => p.name === "Rio"),
    false
  );
  // Bé Hạt Dẻ (species = Hamster) phải chuẩn hóa thành "Chuột"
  const hatDe = thuy.allPets.find((p) => p.name === "Hạt Dẻ");
  assert.ok(hatDe);
  assert.equal(hatDe.species, "Chuột");
  // Tuyệt đối không tồn tại thuộc tính microchip trên hồ sơ thú cưng hợp nhất
  for (const pet of thuy.allPets) {
    assert.equal("microchip" in pet, false);
  }
});

test("BR-CUS-02 / BR-CUS-03 / EC-CUS-01: Hợp nhất sống Web + Vãng lai + Bookings + Shop chống trùng theo SĐT 10 số", () => {
  const now = new Date("2026-11-24T10:00:00.000Z");
  const bookings = buildDefaultBookings(now);
  const upgradedWalkIn = SAMPLE_WALK_IN_CUSTOMERS.map((wc) =>
    wc.phone === "0915888999"
      ? {
          ...wc,
          email: "bachtuyet@gmail.com",
          hasWebAccount: true,
          webAccountMethod: "otp" as const,
          webAccountActivatedAt: "2026-11-23T10:00:00.000Z",
        }
      : wc
  );

  const notes: CustomerInternalNote[] = [
    {
      id: "n-1",
      customerPhone: "0915 888 999",
      customerName: "Cô Nguyễn Thị Bạch Tuyết",
      content: "Bé Lu sợ máy sấy lớn",
      createdBy: "Animora Manager",
      createdByRole: "manager",
      createdAt: "2026-11-23T12:00:00.000Z",
    },
  ];

  const dir = buildUnifiedCustomerDirectory({
    seedCustomers: INITIAL_CUSTOMERS,
    walkInCustomers: upgradedWalkIn,
    walkInPets: SAMPLE_WALK_IN_PETS,
    bookings,
    shopOrders: SAMPLE_SHOP_ORDERS,
    internalNotes: notes,
    now,
  });

  // Không trùng SĐT nào trong toàn danh sách
  const uniquePhones = new Set(dir.map((c) => c.phone));
  assert.equal(uniquePhones.size, dir.length);

  // Cô Bạch Tuyết nâng cấp từ Vãng lai -> Web giữ nguyên thú cưng Lu & ghi chú nội bộ
  const tuyet = dir.find((c) => c.phone === "0915888999");
  assert.ok(tuyet);
  assert.equal(tuyet.accountType, "web");
  assert.equal(tuyet.isWalkInUpgraded, true);
  assert.equal(tuyet.activePets.some((p) => p.name === "Lu"), true);
  assert.equal(tuyet.internalNotes.length, 1);

  // Chú Lê Văn Hòa vẫn là Khách vãng lai (status luôn active, không áp dụng khóa TK Web)
  const hoa = dir.find((c) => c.phone === "0984111222");
  assert.ok(hoa);
  assert.equal(hoa.accountType, "walk_in");
  assert.equal(hoa.status, "active");

  // Phan Thị Đinh Thùy tính live đơn Shop thực tế (ORD-94821: 480k + ORD-94819: 400k = 880k)
  const thuy = dir.find((c) => c.phone === "0337203332");
  assert.ok(thuy);
  assert.equal(thuy.shopSpent, 880000);
});

test("BR-CUS-04 / EC-CUS-03 / EC-CUS-04: Vi phạm 90 ngày, Khóa Trả sau 2/2 với chi tiết mã hẹn & tự mở khóa sau 2 ca Trả trước paid", () => {
  const now = new Date("2026-11-24T10:00:00.000Z");
  const bookings = buildDefaultBookings(now);

  const dir = buildUnifiedCustomerDirectory({
    seedCustomers: INITIAL_CUSTOMERS,
    walkInCustomers: SAMPLE_WALK_IN_CUSTOMERS,
    walkInPets: SAMPLE_WALK_IN_PETS,
    bookings,
    shopOrders: SAMPLE_SHOP_ORDERS,
    now,
  });

  // Đặng Quốc Minh (0988123990) là Tài khoản Web có 2 vi phạm trong seed bookings (DL-2026-1010 No-show & DL-2026-1011 Hủy muộn < 3h)
  const minh = dir.find((c) => c.phone === "0988123990");
  assert.ok(minh);
  assert.equal(minh.accountType, "web");
  assert.equal(minh.hasWebAccount, true);
  assert.equal(minh.violationLevel, "locked_postpaid");
  assert.equal(minh.violation.isPostpaidLocked, true);
  assert.equal(minh.violation.violationCount, 2);
  assert.equal(minh.violation.violatingBookings?.length, 2);
  // Doanh thu không cộng các đơn Không đến / Đã hủy không thu phí
  assert.equal(minh.serviceSpent, 0);

  // Khách có lịch quầy (counter) đứng trước rồi mới có lịch online đứng sau vẫn phải được nâng thành Tài khoản Web
  const mixedBookings: ExtendedBooking[] = [
    {
      id: "mix-1",
      code: "DL-MIX-1",
      service: "Spa",
      petType: "Chó",
      petName: "Milu",
      date: "2026-11-20",
      timeSlot: "09:00 - 10:00",
      fullName: "Nguyễn Test Mixed",
      phone: "0977000111",
      bookingChannel: "counter",
      bookingMode: "walk_in_now",
      createdByRole: "receptionist",
      paymentTiming: "postpaid",
      price: 200000,
      status: "Hoàn thành",
      createdAt: "2026-11-20T09:00:00.000Z",
    },
    {
      id: "mix-2",
      code: "DL-MIX-2",
      service: "Khám",
      petType: "Chó",
      petName: "Milu",
      date: "2026-11-22",
      timeSlot: "10:00 - 11:00",
      fullName: "Nguyễn Test Mixed",
      phone: "0977000111",
      bookingChannel: "online",
      bookingMode: "scheduled",
      createdByRole: "owner",
      paymentTiming: "postpaid",
      price: 300000,
      status: "Không đến",
      noShowMarkedAt: "2026-11-22T10:20:00.000Z",
      createdAt: "2026-11-21T09:00:00.000Z",
    },
  ];
  const mixedDir = buildUnifiedCustomerDirectory({
    seedCustomers: [],
    walkInCustomers: [],
    walkInPets: [],
    bookings: mixedBookings,
    shopOrders: [],
    now,
  });
  const mixedCustomer = mixedDir.find((c) => c.phone === "0977000111");
  assert.ok(mixedCustomer);
  assert.equal(mixedCustomer.accountType, "web");
  assert.equal(mixedCustomer.hasWebAccount, true);

  // Khách vãng lai thực thụ (chưa tạo TK Web) không bị khóa Trả sau Online
  const walkInOnly = dir.find((c) => c.accountType === "walk_in");
  assert.ok(walkInOnly);
  assert.equal(walkInOnly.violationLevel, "normal");
  assert.equal(walkInOnly.violation.isPostpaidLocked, false);

  // Hoàn thành thêm 2 ca Trả trước (paid) sau thời điểm khóa -> hệ thống tự mở khóa Trả sau & ghi postpaidUnlockedAt
  const unlockedBookings: ExtendedBooking[] = [
    ...bookings,
    {
      id: "pre-1",
      code: "DL-2026-9901",
      service: "Khám tổng quát",
      petType: "Chó",
      petName: "Rocky",
      date: "2026-11-23",
      timeSlot: "09:00 - 10:00",
      fullName: "Đặng Quốc Minh",
      phone: "0988123990",
      bookingChannel: "online",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      price: 350000,
      status: "Hoàn thành",
      completedAt: "2026-11-23T10:00:00.000Z",
      createdAt: "2026-11-22T15:00:00.000Z",
    },
    {
      id: "pre-2",
      code: "DL-2026-9902",
      service: "Spa & Tắm thảo mộc",
      petType: "Chó",
      petName: "Rocky",
      date: "2026-11-24",
      timeSlot: "08:00 - 09:00",
      fullName: "Đặng Quốc Minh",
      phone: "0988123990",
      bookingChannel: "online",
      paymentTiming: "prepaid",
      paymentMethod: "online",
      paymentStatus: "paid",
      paymentState: "paid",
      price: 300000,
      status: "Hoàn thành",
      completedAt: "2026-11-24T09:00:00.000Z",
      createdAt: "2026-11-23T15:00:00.000Z",
    },
  ];

  const dirAfterUnlock = buildUnifiedCustomerDirectory({
    seedCustomers: INITIAL_CUSTOMERS,
    walkInCustomers: SAMPLE_WALK_IN_CUSTOMERS,
    walkInPets: SAMPLE_WALK_IN_PETS,
    bookings: unlockedBookings,
    shopOrders: SAMPLE_SHOP_ORDERS,
    now,
  });
  const minhAfter = dirAfterUnlock.find((c) => c.phone === "0988123990");
  assert.ok(minhAfter);
  assert.equal(minhAfter.violationLevel, "normal");
  assert.equal(minhAfter.violation.isPostpaidLocked, false);
  assert.equal(minhAfter.violation.violationCount, 0);
  assert.ok(minhAfter.violation.postpaidUnlockedAt);
  assert.equal(minhAfter.serviceSpent, 650000);
});

test("BR-CUS-06 / EC-CUS-08: Tách thú cưng ẩn/hiện, tìm SĐT chuẩn hóa (+84/dấu cách), tìm tên pet ẩn & tính KPI", () => {
  const now = new Date("2026-11-24T10:00:00.000Z");
  const dir = buildUnifiedCustomerDirectory({
    seedCustomers: INITIAL_CUSTOMERS,
    walkInCustomers: SAMPLE_WALK_IN_CUSTOMERS,
    walkInPets: SAMPLE_WALK_IN_PETS,
    bookings: buildDefaultBookings(now),
    shopOrders: SAMPLE_SHOP_ORDERS,
    now,
  });

  const kpis = computeCustomerDirectoryKpis(dir);
  // Có ít nhất 2 thú cưng ẩn mẫu (Cà Phê của Nguyễn Minh Anh + Lulu của Hoàng Văn Tuấn)
  assert.ok(kpis.totalHiddenPets >= 2);
  assert.ok(kpis.postpaidLockedCount >= 1);
  assert.ok(kpis.walkInCount >= 2);

  // EC-CUS-08: Tìm SĐT định dạng +84 có dấu chấm/gạch ngang
  const byFormattedPhone = filterUnifiedCustomers(dir, {
    searchQuery: "+84 915.888-999",
    accountType: "all",
    violationFilter: "all",
    statusFilter: "all",
  });
  assert.equal(byFormattedPhone.length, 1);
  assert.equal(byFormattedPhone[0].phone, "0915888999");

  // Tìm theo tên thú cưng ĐÃ ẨN ("Cà Phê")
  const byHiddenPetName = filterUnifiedCustomers(dir, {
    searchQuery: "Cà Phê",
    accountType: "all",
    violationFilter: "all",
    statusFilter: "has_hidden_pets",
  });
  assert.equal(byHiddenPetName.length, 1);
  assert.equal(byHiddenPetName[0].phone, "0901234567");
  assert.equal(byHiddenPetName[0].hiddenPets[0].name, "Cà Phê");
});
