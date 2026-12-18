"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, ExternalLink } from "lucide-react";
import { CounterPosCustomerPetSection } from "@/components/receptionist/pos/CounterPosCustomerPetSection";
import { CounterPosServiceScheduleSection } from "@/components/receptionist/pos/CounterPosServiceScheduleSection";
import { CounterPosSummaryTicket } from "@/components/receptionist/pos/CounterPosSummaryTicket";
import { ROUTES } from "@/constants/config.constant";
import { useCounterPosBooking } from "@/hooks/receptionist/useCounterPosBooking";

export default function ReceptionistBookingHelpPage() {
  const pos = useCounterPosBooking();

  return (
    <div className="space-y-5 animate-fade-in pb-12">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-2">
            <CalendarPlus className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>Đặt Lịch Nhanh Tại Quầy</span>
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Thao tác 1 màn hình: Tra cứu SĐT → Chọn bé → Chọn dịch vụ → Làm ngay
            hoặc Hẹn giờ. Dùng chung bảng giá &amp; lịch nhân sự với kênh Online.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href={ROUTES.RECEPTIONIST}
            className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-bold text-zinc-700 dark:text-foreground hover:bg-zinc-50 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quầy Tiếp Nhận
          </Link>
          <Link
            href="/dat-lich"
            className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:bg-zinc-50 inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Trang đặt lịch KH
          </Link>
        </div>
      </div>

      {/* Main 2-Column POS Layout (key={formResetKey} remount sạch toàn bộ form ngay khi tạo đơn xong) */}
      <div
        key={pos.formResetKey}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        <div className="lg:col-span-8 space-y-4">
          <CounterPosCustomerPetSection
            customers={pos.customers}
            selectedCustomer={pos.selectedCustomer}
            customerPets={pos.customerPets}
            selectedPetId={pos.selectedPetId}
            violationAssessment={pos.violationAssessment}
            accountLockMeta={pos.selectedCustomerLockMeta}
            phoneSearch={pos.phoneSearch}
            newCustomerName={pos.newCustomerName}
            showQuickPetForm={pos.showQuickPetForm}
            quickPetName={pos.quickPetName}
            quickPetSpecies={pos.quickPetSpecies}
            quickPetWeight={pos.quickPetWeight}
            quickPetAllergies={pos.quickPetAllergies}
            onChangePhoneSearch={pos.setPhoneSearch}
            onChangeNewCustomerName={pos.setNewCustomerName}
            onLookupPhone={pos.handleLookupPhone}
            onCreateWalkInCustomer={pos.handleCreateWalkInCustomer}
            onSelectCustomer={(c) => {
              pos.setSelectedCustomer(c);
              pos.setPhoneSearch(c.phone || c.email || c.fullName);
            }}
            onSelectPetId={pos.setSelectedPetId}
            onToggleQuickPetForm={() =>
              pos.setShowQuickPetForm((prev) => !prev)
            }
            onChangeQuickPetName={pos.setQuickPetName}
            onChangeQuickPetSpecies={pos.setQuickPetSpecies}
            onChangeQuickPetWeight={pos.setQuickPetWeight}
            onChangeQuickPetAllergies={pos.setQuickPetAllergies}
            onCreateQuickPet={pos.handleCreateQuickPet}
          />

          <CounterPosServiceScheduleSection
            services={pos.services}
            selectedServiceIds={pos.selectedServiceIds}
            sequentialLines={pos.sequentialLines}
            sequentialError={pos.sequentialError}
            weightRange={pos.weightRange}
            petType={pos.selectedPetType}
            petSpecies={pos.selectedPetSpecies}
            petWeightKg={pos.selectedPet?.weightKg}
            selectedPetName={pos.selectedPet?.name}
            hasSelectedPet={Boolean(pos.selectedPet)}
            bookingMode={pos.bookingMode}
            date={pos.date}
            todayIso={pos.todayIso}
            maxDateIso={pos.maxDateIso}
            dateValidationError={pos.dateValidationError}
            isAfterClinicHoursWalkIn={pos.isAfterClinicHoursWalkIn}
            timeSlots={pos.timeSlots}
            freeStaffLabelsBySlot={pos.freeStaffLabelsBySlot}
            selectedTimeSlot={pos.selectedTimeSlot}
            eligibleStaff={pos.availableStaffForSlot}
            selectedStaffId={pos.selectedStaffId}
            autoAssignedStaff={pos.autoAssignedStaff}
            onToggleService={pos.handleToggleService}
            onMoveService={pos.handleMoveService}
            onSelectStaffForService={pos.handleSelectStaffForService}
            onChangeBookingMode={pos.setBookingMode}
            onChangeDate={pos.setDate}
            onSelectTimeSlot={pos.setSelectedTimeSlot}
            onSelectStaffId={pos.setSelectedStaffId}
          />
        </div>

        <div className="lg:col-span-4">
          <CounterPosSummaryTicket
            selectedCustomer={pos.selectedCustomer}
            selectedPet={pos.selectedPet}
            weightRange={pos.weightRange}
            petType={pos.selectedPetType}
            petSpecies={pos.selectedPetSpecies}
            petWeightKg={pos.selectedPet?.weightKg}
            selectedServices={pos.selectedServices}
            sequentialLines={pos.sequentialLines}
            sequentialError={pos.sequentialError}
            totalDurationMinutes={pos.totalDurationMinutes}
            basePrice={pos.basePrice}
            preferredStaffSurcharge={pos.preferredStaffSurcharge}
            totalPrice={pos.totalPrice}
            appliedVoucherCode={pos.appliedVoucherCode}
            voucherDiscountAmount={pos.voucherDiscountAmount}
            finalTotalPrice={pos.finalTotalPrice}
            bookingMode={pos.bookingMode}
            date={pos.date}
            timeSlot={pos.selectedTimeSlot}
            assignedStaff={pos.resolvedStaff}
            isAutoAssigned={!pos.selectedStaffId}
            violationAssessment={pos.violationAssessment}
            paymentOption={pos.paymentOption}
            note={pos.note}
            canSubmit={pos.canSubmit}
            isSubmitting={pos.isSubmitting}
            onApplyVoucher={pos.setAppliedVoucherCode}
            onRemoveVoucher={() => pos.setAppliedVoucherCode("")}
            onChangePaymentOption={pos.setPaymentOption}
            onChangeNote={pos.setNote}
            onSubmit={pos.handleSubmitCounterBooking}
          />
        </div>
      </div>
    </div>
  );
}
