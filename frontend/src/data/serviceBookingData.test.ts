import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TIME_SLOT_CONFIG,
  cleanBookingPhoneDigits,
  formatBookingPhoneOnBlur,
  validateBookingPhoneDigits,
  estimateServicePrice,
  formatBookingDisplayPrice,
  formatEstimatedPriceText,
  getTimeSlotsForDate,
  createSeededServiceBookings,
  parseServiceBookingUrl,
  generateServiceBookingCode,
  generateBookingIcsContent,
  parseVietnameseDateInput,
  formatIsoDateForDisplay,
  addDaysToIso,
  isDateClosed,
  resolveServiceBySlugOrName,
  mapPetSpeciesToBookingPetType,
  mapWeightStringToRangeId,
} from './serviceBookingData';
import { SERVICES_DATA } from './servicesData';
import { mapBackendServiceToLiveEntity } from '../services/animora/serviceApi';
import { buildPosSequentialSchedulePreview } from './receptionist/posOps';
import type { LiveDoctorDirectoryItem } from '../services/animora/doctorApi';

test('cleanBookingPhoneDigits strips non-digits, converts +84/84 to 0, and caps at 10 digits', () => {
  assert.equal(cleanBookingPhoneDigits('+84 337 203 332'), '0337203332');
  assert.equal(cleanBookingPhoneDigits('84912345678'), '0912345678');
  assert.equal(cleanBookingPhoneDigits('0912 345 678'), '0912345678');
  assert.equal(cleanBookingPhoneDigits('09123456789999'), '0912345678');
  assert.equal(cleanBookingPhoneDigits('abc033-720-3332xyz'), '0337203332');
});

test('formatBookingPhoneOnBlur formats 10-digit string as 4-3-3', () => {
  assert.equal(formatBookingPhoneOnBlur('0337203332'), '0337 203 332');
  assert.equal(formatBookingPhoneOnBlur('+84 912 345 678'), '0912 345 678');
  assert.equal(formatBookingPhoneOnBlur('0912'), '0912');
  assert.equal(formatBookingPhoneOnBlur('091234'), '0912 34');
});

test('validateBookingPhoneDigits returns exact VI and EN messages for empty, <10 digits, and bad prefix', () => {
  assert.equal(validateBookingPhoneDigits('', 'vi'), 'Vui lòng nhập số điện thoại');
  assert.equal(validateBookingPhoneDigits('', 'en'), 'Please enter your phone number');

  assert.equal(
    validateBookingPhoneDigits('09123', 'vi'),
    'Số điện thoại cần đủ 10 số (bạn đã nhập 5)'
  );
  assert.equal(
    validateBookingPhoneDigits('09123', 'en'),
    'Phone number must be 10 digits (you entered 5)'
  );

  assert.equal(
    validateBookingPhoneDigits('0123456789', 'vi'),
    'Số điện thoại phải bắt đầu bằng 03, 05, 07, 08 hoặc 09'
  );
  assert.equal(
    validateBookingPhoneDigits('0123456789', 'en'),
    'Phone number must start with 03, 05, 07, 08, or 09'
  );

  assert.equal(validateBookingPhoneDigits('0337203332', 'vi'), null);
  assert.equal(validateBookingPhoneDigits('+84 912 345 678', 'vi'), null);
});

test('estimateServicePrice respects dependsOnWeight and weight range tiers', () => {
  const checkup = SERVICES_DATA.find((s) => s.slug === 'kham-tong-quat')!;
  const vaccine = SERVICES_DATA.find((s) => s.slug === 'tiem-phong-vaccine')!;

  assert.equal(checkup.dependsOnWeight, true);
  assert.equal(estimateServicePrice(checkup, 'under_5'), 590000);
  assert.equal(estimateServicePrice(checkup, '5_to_10'), 690000);
  assert.equal(estimateServicePrice(checkup, '10_to_20'), 820000);
  assert.equal(estimateServicePrice(checkup, 'over_20'), 980000);

  // Vaccination does not depend on weight (v1.5 scope)
  assert.equal(vaccine.dependsOnWeight, false);
  assert.equal(estimateServicePrice(vaccine, 'over_20'), 250000);
  assert.equal(formatEstimatedPriceText(checkup, 'under_5', 'vi'), 'Từ 590.000đ');
  assert.equal(formatEstimatedPriceText(checkup, '5_to_10', 'en'), 'From 690.000đ');
});

test('estimateServicePrice and formatBookingDisplayPrice prioritize live SQL speciesPrices and booked estimatedPrice', () => {
  const baseCheckup = SERVICES_DATA.find((s) => s.slug === 'kham-tong-quat')!;
  const liveCheckup = {
    ...baseCheckup,
    dependsOnWeight: false,
    priceFrom: 75000,
    speciesPrices: [
      { species_code: 'DOG', weight_tier_id: null, price: 150000 },
      { species_code: 'CAT', weight_tier_id: null, price: 135000 },
      { species_code: 'RABBIT', weight_tier_id: null, price: 105000 },
      { species_code: 'RODENT', weight_tier_id: null, price: 75000 },
    ],
  };

  assert.equal(estimateServicePrice(liveCheckup, 'under_5', 'Mèo', 2), 135000);
  assert.equal(estimateServicePrice(liveCheckup, 'under_5', 'Chó', 4), 150000);
  assert.equal(estimateServicePrice(liveCheckup, 'under_5', 'Chuột', 0.2), 75000);
  assert.equal(estimateServicePrice(liveCheckup, undefined, undefined), 75000);

  assert.equal(
    formatBookingDisplayPrice(
      { estimatedPrice: 148500, petType: 'Mèo', weightRange: 'under_5' },
      baseCheckup,
      'vi'
    ),
    '148.500đ'
  );
});

test('getTimeSlotsForDate marks full seeded slots and past slots as disabled', () => {
  const baseDate = new Date(2026, 10, 2, 10, 30, 0); // 2026-11-02 10:30
  const todayIso = '2026-11-02';
  const tomorrowIso = addDaysToIso(todayIso, 1); // 2026-11-03
  const fullyBookedIso = addDaysToIso(todayIso, 3); // 2026-11-05
  const closedIso = addDaysToIso(todayIso, 5); // 2026-11-07 (closed offset 5)

  const seeded = createSeededServiceBookings(todayIso);

  // Tomorrow slots: v1.5 clinic hours 08:00-17:00 excluding lunch 12:00-13:00 (10 slots)
  const tomorrowSlots = getTimeSlotsForDate(tomorrowIso, seeded, baseDate);
  assert.equal(tomorrowSlots.length, 10);
  const slot09 = tomorrowSlots.find((s) => s.time === '09:00')!;
  const slot10 = tomorrowSlots.find((s) => s.time === '10:00')!;
  const slot14 = tomorrowSlots.find((s) => s.time === '14:00')!;
  assert.equal(slot09.isFull, true);
  assert.equal(slot09.disabled, true);
  assert.equal(slot09.reasonVi, 'Hết chỗ');
  assert.equal(slot10.disabled, false);
  assert.equal(slot14.isFull, true);

  // Today slots: anything <= 10:30 is past today
  const todaySlots = getTimeSlotsForDate(todayIso, seeded, baseDate);
  const today10 = todaySlots.find((s) => s.time === '10:00')!;
  const today11 = todaySlots.find((s) => s.time === '11:00')!;
  assert.equal(today10.isPastToday, true);
  assert.equal(today10.disabled, true);
  assert.equal(today11.isPastToday, false);
  assert.equal(today11.disabled, false);

  // Fully booked day: all slots disabled
  const fullDaySlots = getTimeSlotsForDate(fullyBookedIso, seeded, baseDate);
  assert.equal(fullDaySlots.every((s) => s.disabled), true);

  // Closed day: returns empty slots
  assert.equal(isDateClosed(closedIso, todayIso), true);
  const closedDaySlots = getTimeSlotsForDate(closedIso, seeded, baseDate);
  assert.equal(closedDaySlots.length, 0);
});

test('getTimeSlotsForDate disables slots where backend reports staff_pool_exhausted', () => {
  const slots = getTimeSlotsForDate('2026-12-16', [], new Date(2026, 11, 16, 10, 0, 0), TIME_SLOT_CONFIG, {
    durationMinutes: 30,
    minAdvanceHours: 0,
    busySlotsFromApi: [
      {
        start_at: '2026-12-16T14:00:00+07:00',
        end_at: '2026-12-16T14:30:00+07:00',
        source: 'staff_pool_exhausted',
      },
    ],
  });
  const slot14 = slots.find((s) => s.time === '14:00')!;
  const slot15 = slots.find((s) => s.time === '15:00')!;
  assert.equal(slot14.disabled, true);
  assert.equal(slot14.reasonVi, 'Kín lịch nhân sự');
  assert.equal(slot14.reasonEn, 'No staff free');
  assert.equal(slot15.disabled, false);
});

test('parseServiceBookingUrl parses /dat-lich, /dat-lich?service=slug, and /dat-lich/thanh-cong', () => {
  assert.deepEqual(parseServiceBookingUrl('/dat-lich', ''), {
    isBookingRoute: true,
    isSuccessRoute: false,
    preselectedServiceSlug: null,
  });

  assert.deepEqual(parseServiceBookingUrl('/dat-lich', '?service=spa-tam'), {
    isBookingRoute: true,
    isSuccessRoute: false,
    preselectedServiceSlug: 'spa-tam',
  });

  assert.deepEqual(parseServiceBookingUrl('/dat-lich', '?service=cat-tia-tao-kieu'), {
    isBookingRoute: true,
    isSuccessRoute: false,
    preselectedServiceSlug: 'cat-tia-tao-kieu',
  });

  assert.deepEqual(parseServiceBookingUrl('/dat-lich', '?service=tam-ve-sinh'), {
    isBookingRoute: true,
    isSuccessRoute: false,
    preselectedServiceSlug: 'tam-ve-sinh',
  });

  assert.deepEqual(parseServiceBookingUrl('/dat-lich/thanh-cong', ''), {
    isBookingRoute: true,
    isSuccessRoute: true,
    preselectedServiceSlug: null,
  });

  assert.deepEqual(parseServiceBookingUrl('/dich-vu', ''), {
    isBookingRoute: false,
    isSuccessRoute: false,
    preselectedServiceSlug: null,
  });
});

test('date parsing, booking code, and ICS generation work accurately', () => {
  assert.equal(parseVietnameseDateInput('15/11/2026'), '2026-11-15');
  assert.equal(parseVietnameseDateInput('31/02/2026'), null);
  assert.equal(formatIsoDateForDisplay('2026-11-15', 'vi'), '15-11-2026');

  const code = generateServiceBookingCode(0);
  assert.equal(code, 'DL-2026-0001');

  const ics = generateBookingIcsContent(
    {
      id: 'bk-1',
      code: 'DL-2026-0009',
      service: 'Spa & tắm',
      petType: 'Mèo',
      petName: 'Mây Mây',
      date: '2026-11-15',
      timeSlot: '10:00',
      fullName: 'Nguyễn Minh Anh',
      phone: '0912345678',
      createdAt: '2026-11-02T00:00:00Z',
    },
    'vi'
  );
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DL-2026-0009'));
  assert.ok(ics.includes('Mây Mây'));
});

test('saved pet mapping and service resolution work cleanly', () => {
  assert.equal(mapPetSpeciesToBookingPetType('Thỏ'), 'Thỏ & chuột');
  assert.equal(mapPetSpeciesToBookingPetType('Hamster'), 'Thỏ & chuột');
  assert.equal(mapWeightStringToRangeId('3.8 kg'), 'under_5');
  assert.equal(mapWeightStringToRangeId('7.8 kg'), '5_to_10');
  assert.equal(mapWeightStringToRangeId('24.5 kg'), 'over_20');
  assert.equal(resolveServiceBySlugOrName('spa-tam').id, 'spa');
});

test('getTimeSlotsForDate enforces service minAdvanceHours cut-off (ver1.4.1: min 3h online)', () => {
  const now = new Date(2026, 10, 2, 10, 30, 0); // 2026-11-02 10:30
  const todayIso = '2026-11-02';
  const tomorrowIso = '2026-11-03';

  // ver1.4.1 Phương án A: 3h cut-off from 10:30 -> 11:00, 12:00, 13:00 are disabled; 14:00 is allowed
  const threeHourSlots = getTimeSlotsForDate(todayIso, [], now, TIME_SLOT_CONFIG, {
    minAdvanceHours: 3,
  });
  assert.equal(threeHourSlots.find((s) => s.time === '11:00')?.disabled, true);
  assert.equal(threeHourSlots.find((s) => s.time === '12:00')?.disabled, true);
  assert.equal(threeHourSlots.find((s) => s.time === '13:00')?.disabled, true);
  assert.equal(threeHourSlots.find((s) => s.time === '14:00')?.disabled, false);

  // Kênh quầy (isCounterChannel = true) không bị chặn đặt trước 3 giờ
  const counterSlots = getTimeSlotsForDate(todayIso, [], now, TIME_SLOT_CONFIG, {
    minAdvanceHours: 3,
    isCounterChannel: true,
  });
  assert.equal(counterSlots.find((s) => s.time === '13:00')?.disabled, false);

  // 24h cut-off from 2026-11-02 10:30 -> tomorrow 10:00 is disabled; tomorrow 11:00 is allowed
  const dentalTomorrowSlots = getTimeSlotsForDate(
    tomorrowIso,
    [],
    now,
    TIME_SLOT_CONFIG,
    { minAdvanceHours: 24 }
  );
  assert.equal(dentalTomorrowSlots.find((s) => s.time === '10:00')?.disabled, true);
  assert.equal(dentalTomorrowSlots.find((s) => s.time === '11:00')?.disabled, false);
});

test('mapBackendServiceToLiveEntity assigns unique IDs to all 8 SQL Server services without checkup/spa collisions', () => {
  const sqlServices = [
    { service_id: 1, service_code: 'SV-KHAM-TQ', service_name: 'Khám tổng quát', service_kind: 'MEDICAL', duration_minutes: 30, is_weight_based: false },
    { service_id: 2, service_code: 'SV-TIEM', service_name: 'Tiêm phòng vắc-xin', service_kind: 'MEDICAL', duration_minutes: 20, is_weight_based: true },
    { service_id: 3, service_code: 'SV-TAY-GIUN', service_name: 'Tẩy giun nội/ngoại ký sinh', service_kind: 'MEDICAL', duration_minutes: 15, is_weight_based: true },
    { service_id: 4, service_code: 'SV-XN', service_name: 'Siêu âm / Xét nghiệm cơ bản', service_kind: 'MEDICAL', duration_minutes: 45, is_weight_based: false },
    { service_id: 5, service_code: 'SV-TAM', service_name: 'Tắm vệ sinh', service_kind: 'CARE', duration_minutes: 60, is_weight_based: true },
    { service_id: 6, service_code: 'SV-CAT-TIA', service_name: 'Cắt tỉa tạo kiểu', service_kind: 'CARE', duration_minutes: 90, is_weight_based: true },
    { service_id: 7, service_code: 'SV-SPA', service_name: 'Spa thảo mộc & Massage', service_kind: 'CARE', duration_minutes: 60, is_weight_based: false },
    { service_id: 8, service_code: 'SV-TAI-MONG', service_name: 'Vệ sinh tai – cắt móng', service_kind: 'CARE', duration_minutes: 30, is_weight_based: false },
  ];
  const mapped = sqlServices.map(mapBackendServiceToLiveEntity);
  const uniqueIds = new Set(mapped.map((s) => s.id));
  assert.equal(uniqueIds.size, 8);
  assert.notEqual(mapped[0].id, mapped[3].id); // Khám tổng quát !== Siêu âm / Xét nghiệm
  assert.equal(new Set(mapped.slice(4).map((s) => s.id)).size, 4); // 4 dịch vụ Spa độc lập
});

test('buildPosSequentialSchedulePreview uses liveStaffPool from SQL Server doctors and exact pet weightKg', () => {
  const checkup = mapBackendServiceToLiveEntity({
    service_id: 1,
    service_code: 'SV-KHAM-TQ',
    service_name: 'Khám tổng quát',
    service_kind: 'MEDICAL',
    duration_minutes: 30,
    is_weight_based: false,
    prices: [
      { species_id: 1, species_code: 'DOG', weight_tier_id: null, price: 150000 },
      { species_id: 2, species_code: 'CAT', weight_tier_id: null, price: 135000 },
    ],
  });
  const ultrasound = mapBackendServiceToLiveEntity({
    service_id: 4,
    service_code: 'SV-XN',
    service_name: 'Siêu âm / Xét nghiệm cơ bản',
    service_kind: 'MEDICAL',
    duration_minutes: 45,
    is_weight_based: false,
    prices: [
      { species_id: 1, species_code: 'DOG', weight_tier_id: null, price: 300000 },
      { species_id: 2, species_code: 'CAT', weight_tier_id: null, price: 270000 },
    ],
  });
  const liveVet: LiveDoctorDirectoryItem = {
    id: '11',
    staffId: 11,
    userId: 501,
    staffCode: 'BS-501',
    canonicalExpertId: '11',
    name: 'BS. Phan Thị Đình Thùy',
    roleTitleVi: 'Bác sĩ Thú y',
    roleTitleEn: 'Veterinarian',
    expertType: 'vet',
    staffRole: 'vet',
    avatar: '',
    specialtyVi: 'Khám lâm sàng',
    specialtyEn: 'Clinical',
    experienceYears: 5,
    baseRating: 5,
    baseReviewCount: 1,
    rating: 5,
    reviewCount: 1,
    completedCases: 10,
    serviceCategories: ['vet'],
    bioVi: '',
    bioEn: '',
    reviews: [],
  };

  const preview = buildPosSequentialSchedulePreview({
    selectedServices: [checkup, ultrasound],
    allDoctors: [liveVet],
    bookings: [],
    dateIso: '2026-12-03',
    firstStartTime: '09:00',
    weightRange: 'under_5',
    petType: 'Mèo',
    weightKg: 2,
    preferredStaffByServiceId: { [checkup.id]: '11' },
  });

  assert.equal(preview.ok, true);
  assert.equal(preview.lines.length, 2);
  assert.equal(preview.lines[0].assignedStaff?.name, 'BS. Phan Thị Đình Thùy');
  assert.equal(preview.lines[0].basePrice, 135000);
  assert.equal(preview.lines[0].preferredStaffSurcharge, 13500);
  assert.equal(preview.lines[1].assignedStaff?.name, 'BS. Phan Thị Đình Thùy');
  assert.equal(preview.lines[1].basePrice, 270000);
  assert.equal(preview.lines[1].preferredStaffSurcharge, 0);
  assert.equal(preview.grandTotal, 418500);
});

test('estimateServicePrice matches identically across customer wizard and POS for no-pet, Cat (dami), Dog (cici), and Rabbit (<1kg)', () => {
  const checkup = mapBackendServiceToLiveEntity({
    service_id: 1,
    service_code: 'SV-KHAM-TQ',
    service_name: 'Khám tổng quát',
    service_kind: 'MEDICAL',
    duration_minutes: 30,
    is_weight_based: false,
    prices: [
      { species_id: 1, species_code: 'DOG', weight_tier_id: null, price: 150000 },
      { species_id: 2, species_code: 'CAT', weight_tier_id: null, price: 135000 },
      { species_id: 3, species_code: 'RABBIT', weight_tier_id: null, price: 120000 },
      { species_id: 4, species_code: 'RODENT', weight_tier_id: null, price: 75000 },
    ],
  });
  const bath = mapBackendServiceToLiveEntity({
    service_id: 5,
    service_code: 'SV-TAM',
    service_name: 'Tắm vệ sinh',
    service_kind: 'CARE',
    duration_minutes: 60,
    is_weight_based: true,
    prices: [
      { species_id: 1, species_code: 'DOG', weight_tier_id: 1, min_weight_kg: 0, max_weight_kg: 5, sort_order: 1, price: 150000 },
      { species_id: 2, species_code: 'CAT', weight_tier_id: 5, min_weight_kg: 0, max_weight_kg: 3, sort_order: 1, price: 135000 },
      { species_id: 4, species_code: 'RODENT', weight_tier_id: 11, min_weight_kg: 0, max_weight_kg: 1, sort_order: 1, price: 75000 },
    ],
  });

  // Chưa chọn bé -> cả 2 cổng đều hiển thị giá khởi điểm thấp nhất 4 loài (75.000đ)
  assert.equal(estimateServicePrice(checkup, undefined, undefined, undefined), 75000);
  assert.equal(estimateServicePrice(bath, undefined, undefined, undefined), 75000);

  // Bé dami (Mèo, 2kg) -> cả 2 cổng đều hiển thị 135.000đ
  assert.equal(estimateServicePrice(checkup, 'under_5', 'Mèo', 2), 135000);
  assert.equal(estimateServicePrice(bath, 'under_5', 'Mèo', 2), 135000);

  // Bé cici (Chó, 4kg) -> cả 2 cổng đều hiển thị 150.000đ
  assert.equal(estimateServicePrice(checkup, 'under_5', 'Chó', 4), 150000);
  assert.equal(estimateServicePrice(bath, 'under_5', 'Chó', 4), 150000);

  // Bé Thỏ 0.8kg giữ nguyên loài Thỏ (120.000đ), không bị gộp nhầm sang Chuột (75.000đ)
  assert.equal(estimateServicePrice(checkup, 'under_5', 'Thỏ', 0.8), 120000);
});
