import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluatePosTimeSlotsWithStaff } from "@/data/receptionist/posOps";
import type { LiveDoctorDirectoryItem } from "@/services/animora/doctorApi";
import type { ExtendedBooking } from "@/components/shared/operations/bookings/bookingsTypesAndData";
import type { TimeSlotAvailability } from "@/data/serviceBookingData";
import { SERVICES_DATA, type ServiceEntity } from "@/data/servicesData";

function makeStaff(
  userId: number,
  name: string,
  role: "vet" | "spa"
): LiveDoctorDirectoryItem {
  return {
    id: String(userId),
    userId,
    staffId: userId,
    staffCode: `STF-${userId}`,
    canonicalExpertId: String(userId),
    name,
    roleTitleVi: role === "vet" ? "Bác sĩ thú y" : "NV Chăm sóc",
    roleTitleEn: role === "vet" ? "Veterinarian" : "Care Specialist",
    expertType: role === "vet" ? "vet" : "groomer",
    staffRole: role === "vet" ? "vet" : "care_staff",
    avatar: "",
    specialtyVi: "",
    specialtyEn: "",
    experienceYears: 3,
    baseRating: 5,
    baseReviewCount: 0,
    rating: 5,
    reviewCount: 0,
    completedCases: 0,
    serviceCategories: [role],
    bioVi: "",
    bioEn: "",
    reviews: [],
  };
}

function makeRawSlot(time: string, disabled = false): TimeSlotAvailability {
  return {
    time,
    bookedCount: 0,
    capacity: 6,
    isFull: false,
    isPastToday: false,
    disabled,
  };
}

function makeBooking(
  id: string,
  doctorId: string,
  startTime: string,
  endTime: string
): ExtendedBooking {
  return {
    id,
    code: `BKG-${id}`,
    fullName: "Khách Test",
    phone: "0901000001",
    email: "test@animora.vn",
    petId: `pet-${id}`,
    petName: "Mây Mây",
    petType: "Mèo",
    service: "Vệ sinh tai – cắt móng",
    date: "2026-12-16",
    timeSlot: `${startTime} - ${endTime}`,
    startTime,
    endTime,
    durationMinutes: 30,
    status: "Đã đến",
    bookingChannel: "online",
    paymentTiming: "prepaid",
    paymentStatus: "paid",
    estimatedPrice: 60000,
    price: 60000,
    doctorId,
    createdAt: "2026-12-16T01:00:00.000Z",
  };
}

const staffPool: LiveDoctorDirectoryItem[] = [
  makeStaff(101, "BS. An", "vet"),
  makeStaff(102, "BS. Bình", "vet"),
  makeStaff(103, "BS. Chi", "vet"),
  makeStaff(104, "BS. Dũng", "vet"),
  makeStaff(201, "NV. Hoa", "spa"),
  makeStaff(202, "NV. Lan", "spa"),
];

const spaService: ServiceEntity = {
  ...(SERVICES_DATA.find((s) => s.category === "spa") || SERVICES_DATA[0]),
  id: "spa-test",
  slug: "ve-sinh-tai-cat-mong",
  category: "spa",
  durationMinutes: 30,
};

const vetService: ServiceEntity = {
  ...(SERVICES_DATA.find((s) => s.category === "vet") || SERVICES_DATA[0]),
  id: "vet-test",
  slug: "kham-tong-quat",
  category: "vet",
  durationMinutes: 30,
};

describe("evaluatePosTimeSlotsWithStaff", () => {
  it("disables 15:00 with 'Hết NVCS rảnh' when all 2 NVCS are busy at 15:00 instead of showing '4 BS • 2 NVCS'", () => {
    const bookings = [
      makeBooking("b1", "201", "15:00", "15:30"),
      makeBooking("b2", "202", "15:00", "15:30"),
    ];

    const res = evaluatePosTimeSlotsWithStaff({
      rawTimeSlots: [makeRawSlot("15:00"), makeRawSlot("16:00")],
      allDoctors: staffPool,
      bookings,
      dateIso: "2026-12-16",
      selectedServices: [spaService],
      weightRange: "under_5",
      petType: "Mèo",
      weightKg: 3.8,
      preferredStaffByServiceId: {},
    });

    assert.equal(res.timeSlots[0].disabled, true);
    assert.equal(res.timeSlots[0].reasonVi, "Hết NVCS rảnh");
    assert.equal(res.freeStaffLabelsBySlot["15:00"], undefined);

    assert.equal(res.timeSlots[1].disabled, false);
    assert.equal(res.freeStaffLabelsBySlot["16:00"], "2 NVCS rảnh");
  });

  it("shows true per-slot free vet & care counts when no service is selected and disables slot if 0 BS and 0 NVCS", () => {
    const bookings = [
      makeBooking("b1", "201", "15:00", "15:30"),
      makeBooking("b2", "202", "15:00", "15:30"),
      makeBooking("b3", "101", "16:00", "16:30"),
      makeBooking("b4", "102", "16:00", "16:30"),
      makeBooking("b5", "103", "16:00", "16:30"),
      makeBooking("b6", "104", "16:00", "16:30"),
      makeBooking("b7", "201", "16:00", "16:30"),
      makeBooking("b8", "202", "16:00", "16:30"),
    ];

    const res = evaluatePosTimeSlotsWithStaff({
      rawTimeSlots: [makeRawSlot("15:00"), makeRawSlot("16:00")],
      allDoctors: staffPool,
      bookings,
      dateIso: "2026-12-16",
      selectedServices: [],
      weightRange: "under_5",
      petType: "Mèo",
      weightKg: 3.8,
      preferredStaffByServiceId: {},
    });

    assert.equal(res.timeSlots[0].disabled, false);
    assert.equal(res.freeStaffLabelsBySlot["15:00"], "4 BS • 0 NVCS");

    assert.equal(res.timeSlots[1].disabled, true);
    assert.equal(res.timeSlots[1].reasonVi, "Hết nhân sự");
  });

  it("keeps 15:00 enabled and shows '4 BS rảnh' when a vet service is selected while only NVCS are busy", () => {
    const bookings = [
      makeBooking("b1", "201", "15:00", "15:30"),
      makeBooking("b2", "202", "15:00", "15:30"),
    ];

    const res = evaluatePosTimeSlotsWithStaff({
      rawTimeSlots: [makeRawSlot("15:00")],
      allDoctors: staffPool,
      bookings,
      dateIso: "2026-12-16",
      selectedServices: [vetService],
      weightRange: "under_5",
      petType: "Mèo",
      weightKg: 3.8,
      preferredStaffByServiceId: {},
    });

    assert.equal(res.timeSlots[0].disabled, false);
    assert.equal(res.freeStaffLabelsBySlot["15:00"], "4 BS rảnh");
  });
});
