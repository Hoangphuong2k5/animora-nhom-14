"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useExpert } from "@/components/expert/ExpertProvider";
import { getAppointmentStartReadiness } from "@/policies/expertPolicy";
import { DataTable, ColumnDef } from "@/components/expert/DataTable";
import { AppointmentDrawer } from "@/components/expert/AppointmentDrawer";
import { AppointmentTabs } from "@/components/expert/appointments/AppointmentTabs";
import { AppointmentFilterBar } from "@/components/expert/appointments/AppointmentFilterBar";
import { useAppointmentFilters } from "@/hooks/expert/useAppointmentFilters";
import { useExpertAppointmentNavigation } from "@/hooks/expert/useExpertAppointmentNavigation";
import { ExpertAppointment } from "@/types/expert.type";

function AppointmentsContent() {
  const searchParams = useSearchParams();
  const queryCode = searchParams.get("code");
  const queryTab = searchParams.get("tab");
  const queryDate = searchParams.get("date");

  const { profile, store, allPets, allOwners, allServices, startAppointment } = useExpert();

  const roleServices = React.useMemo(
    () => allServices.filter((s) => s.expertTypes.includes(profile.expertType)),
    [allServices, profile.expertType]
  );

  const {
    activeTab,
    setActiveTab,
    filterService,
    setFilterService,
    filterPayment,
    setFilterPayment,
    filterDateRange,
    setFilterDateRange,
    selectedAppt,
    setSelectedAppt,
    filteredAppointments,
    tabCounts,
  } = useAppointmentFilters(store.appointments, queryCode, queryTab, queryDate);

  const { openMedicalModal, openPrescriptionWizard } =
    useExpertAppointmentNavigation(selectedAppt);

  const columns: ColumnDef<ExpertAppointment>[] = [
    {
      key: "code",
      header: "Mã lịch",
      sortable: true,
      sortValue: (a) => a.code,
      render: (a) => (
        <div>
          <span className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
            {a.code}
          </span>
          {a.cancelRequest?.status === "pending_admin" && (
            <div className="mt-0.5">
              <span className="inline-block px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60">
                Chờ Quản lý điều phối
              </span>
            </div>
          )}
          {a.status === "upcoming" && (
            <div className="mt-0.5">
              {a.checkedInAt ? (
                <span className="inline-block px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-300/60">
                  Đã check-in quầy
                </span>
              ) : (
                <span className="inline-block px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-300/70">
                  Đang chờ check-in
                </span>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "client",
      header: "Khách hàng",
      sortable: true,
      sortValue: (a) => {
        const o = allOwners.find((ow) => ow.id === a.ownerId);
        return o?.fullName || "";
      },
      render: (a) => {
        const o = allOwners.find((ow) => ow.id === a.ownerId);
        return (
          <div>
            <div className="font-bold text-zinc-900 dark:text-foreground">
              {o?.fullName || "Chưa rõ"}
            </div>
            <div className="text-[11px] text-zinc-400">{o?.phone}</div>
          </div>
        );
      },
    },
    {
      key: "pet",
      header: "Thú cưng",
      sortable: true,
      sortValue: (a) => {
        const p = allPets.find((pet) => pet.id === a.petId);
        return p?.name || "";
      },
      render: (a) => {
        const p = allPets.find((pet) => pet.id === a.petId);
        return (
          <div className="flex items-center gap-2">
            <img
              src={p?.photo}
              alt={p?.name}
              className="w-8 h-8 rounded-lg object-cover shrink-0 border border-zinc-200 dark:border-border"
            />
            <div>
              <div className="font-bold text-zinc-900 dark:text-foreground">
                {p?.name}
              </div>
              <div className="text-[11px] text-zinc-400">
                {p?.breed} ({a.actualWeightKg ?? p?.weightKg}kg)
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: "service",
      header: "Dịch vụ",
      render: (a) => {
        const s = allServices.find((srv) => srv.id === a.serviceId);
        const mergedCount = a.mergedAppointmentItemIds?.length ?? 1;
        const displayServiceName =
          mergedCount > 1
            ? a.serviceName || s?.name.vi || "Dịch vụ Animora"
            : s?.name.vi || a.serviceName || "Dịch vụ Animora";
        const itemPrice =
          a.lineFinalAmount ?? a.adjustedPrice ?? a.finalTotalAmount ?? s?.price ?? 0;
        const bookingItems = a.bookingItems;
        const isMultiService = Boolean(bookingItems && bookingItems.length > 1);
        const totalBookingAmount = a.finalTotalAmount ?? itemPrice;
        const allItemsMergedIntoRow =
          Boolean(bookingItems && mergedCount >= bookingItems.length);
        return (
          <div
            className="max-w-[230px]"
            title={isMultiService ? a.bookingServiceNames || displayServiceName : displayServiceName}
          >
            <div className="font-bold text-zinc-900 dark:text-foreground truncate">
              {displayServiceName}
            </div>
            <div className="text-[11px] text-[#6B1F2E] dark:text-[#FF7F6B] font-semibold tabular-nums">
              {itemPrice.toLocaleString("vi-VN")}đ
              {isMultiService && bookingItems ? (
                <span className="ml-1.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                  {allItemsMergedIntoRow
                    ? `• Gồm ${bookingItems.length} dịch vụ`
                    : `• Tổng ${bookingItems.length} DV: ${totalBookingAmount.toLocaleString("vi-VN")}đ`}
                </span>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      key: "time",
      header: "Giờ hẹn",
      sortable: true,
      sortValue: (a) => a.startAt,
      render: (a) => (
        <div>
          <div className="font-bold text-zinc-900 dark:text-foreground">
            {a.startAt.split("T")[1]?.slice(0, 5)}
          </div>
          <div className="text-[11px] text-zinc-400">
            {a.startAt.split("T")[0]}
          </div>
        </div>
      ),
    },
    {
      key: "payment",
      header: "Thanh toán",
      render: (a) => {
        const balanceDue = Math.max(0, Number(a.serviceBalanceDue ?? 0));
        const hasWeightTopupDue = a.paymentTiming === "prepaid" && balanceDue > 0;
        const isFullyPaid = a.paymentState === "paid" && balanceDue <= 0;
        return (
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
              isFullyPaid
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                : "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
            }`}
          >
            {a.paymentTiming === "prepaid" ? "Trả trước" : "Trả sau"} (
            {hasWeightTopupDue
              ? `Thiếu +${balanceDue.toLocaleString("vi-VN")}đ`
              : isFullyPaid
                ? "Đã trả"
                : "Chờ thu"}
            )
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "Thao tác",
      render: (a) => {
        const readiness = getAppointmentStartReadiness(a);
        return (
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {a.status === "upcoming" ? (
              !readiness.ready && readiness.reason === "waiting_checkin" ? (
                <button
                  type="button"
                  onClick={() => setSelectedAppt(a)}
                  title="Đang chờ Lễ tân check-in tại quầy trước khi bắt đầu ca — bấm để xem chi tiết"
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50 transition-colors cursor-pointer"
                >
                  Chờ check-in
                </button>
              ) : !readiness.ready && readiness.reason === "waiting_previous_item" ? (
                <button
                  type="button"
                  onClick={() => setSelectedAppt(a)}
                  title={`Chờ hoàn tất dịch vụ #${readiness.pendingPrev.sequenceOrder}: ${readiness.pendingPrev.serviceName}`}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50 transition-colors cursor-pointer"
                >
                  Chờ DV #{readiness.pendingPrev.sequenceOrder}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startAppointment(a.id)}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#6B1F2E] text-white hover:bg-[#521723] transition-colors cursor-pointer"
                >
                  Bắt đầu ca
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => setSelectedAppt(a)}
                className="px-2.5 py-1 rounded-lg text-xs font-bold border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer"
              >
                Chi tiết
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-extrabold font-heading text-zinc-900 dark:text-foreground">
          Quản Lý Lịch Hẹn & Dịch Vụ
        </h1>
        <p className="text-xs text-zinc-500 mt-0.5">
          Theo dõi, tiếp nhận và hoàn tất các ca phục vụ của khách hàng dành riêng cho bạn.
        </p>
      </div>

      {/* Tabs */}
      <AppointmentTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        tabCounts={tabCounts}
      />

      {/* Main Table with Filters */}
      <DataTable
        data={filteredAppointments}
        columns={columns}
        keyExtractor={(a) => a.id}
        emptyTitle={
          filterDateRange === "today"
            ? "Không có lịch hẹn phù hợp trong hôm nay"
            : filterDateRange === "week"
            ? "Không có lịch hẹn phù hợp từ hôm nay trở đi"
            : undefined
        }
        emptyDescription={
          filterDateRange !== "all" && store.appointments.length > 0
            ? `Đang bật bộ lọc "${filterDateRange === "today" ? "Chỉ hôm nay" : "Từ hôm nay trở đi"}" — chuyển sang "Tất cả ngày" để xem toàn bộ ${store.appointments.length} lịch hẹn.`
            : undefined
        }
        emptyAction={
          (filterDateRange !== "all" ||
            filterService !== "all" ||
            filterPayment !== "all") &&
          store.appointments.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setFilterDateRange("all");
                setFilterService("all");
                setFilterPayment("all");
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[#6B1F2E] text-white hover:bg-[#521723] transition-colors cursor-pointer"
            >
              {filterDateRange !== "all" ? "Xem tất cả ngày" : "Đặt lại bộ lọc"}
            </button>
          ) : undefined
        }
        searchPlaceholder="Tìm theo mã lịch, tên khách hoặc ghi chú..."
        searchFilter={(a, q) => {
          const o = allOwners.find((ow) => ow.id === a.ownerId);
          const p = allPets.find((pet) => pet.id === a.petId);
          return (
            a.code.toLowerCase().includes(q) ||
            (o?.fullName || "").toLowerCase().includes(q) ||
            (p?.name || "").toLowerCase().includes(q) ||
            (a.customerNote || "").toLowerCase().includes(q)
          );
        }}
        onRowClick={(a) => setSelectedAppt(a)}
        extraFilters={
          <AppointmentFilterBar
            filterDateRange={filterDateRange}
            onDateRangeChange={setFilterDateRange}
            filterService={filterService}
            onServiceChange={setFilterService}
            filterPayment={filterPayment}
            onPaymentChange={setFilterPayment}
            services={roleServices}
          />
        }
      />

      {/* Appointment Drawer */}
      <AppointmentDrawer
        appointment={selectedAppt}
        onClose={() => setSelectedAppt(null)}
        onOpenMedicalModal={openMedicalModal}
        onOpenPrescriptionWizard={openPrescriptionWizard}
      />
    </div>
  );
}

export default function ExpertAppointmentsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-zinc-400">Đang tải lịch hẹn...</div>}>
      <AppointmentsContent />
    </Suspense>
  );
}
