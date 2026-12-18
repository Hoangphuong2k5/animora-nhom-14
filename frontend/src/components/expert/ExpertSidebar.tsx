"use client";

import React, { useEffect, useState } from "react";
import {
  BriefcaseMedical,
  Calendar,
  CalendarCheck,
  Dog,
  FileHeart,
  LayoutDashboard,
  Pill,
  Star,
} from "lucide-react";
import { useExpert } from "./ExpertProvider";
import { useExpertT } from "./expertI18n";
import { ROUTES } from "@/constants/config.constant";
import { PortalSidebar, PortalMenuItem } from "@/components/shared/portal";
import { API_MUTATION_SYNC_EVENT } from "@/services/animora/apiClient";
import { fetchDoctorProposalsApi } from "@/services/animora/clinicApi";

export function ExpertSidebar() {
  const { isVet, store } = useExpert();
  const { t } = useExpertT();
  const [pendingMedBoxCount, setPendingMedBoxCount] = useState(0);

  useEffect(() => {
    if (!isVet) return;
    let active = true;
    const syncCount = async () => {
      try {
        const proposals = await fetchDoctorProposalsApi();
        if (!active) return;
        setPendingMedBoxCount(
          proposals.filter(
            (p) => String(p.proposal_status || "").toUpperCase() === "PENDING"
          ).length
        );
      } catch {
        // Keep current badge count if network temporarily fails
      }
    };
    void syncCount();
    const handleSync = () => {
      void syncCount();
    };
    window.addEventListener(API_MUTATION_SYNC_EVENT, handleSync);
    return () => {
      active = false;
      window.removeEventListener(API_MUTATION_SYNC_EVENT, handleSync);
    };
  }, [isVet]);

  const pendingAppointmentsCount = store.appointments.filter(
    (a) => a.status === "pending" || !!a.rescheduleRequest
  ).length;

  const menuItems: PortalMenuItem[] = [
    {
      href: ROUTES.EXPERT,
      label: t.menu.overview,
      icon: LayoutDashboard,
      exact: true,
      badge: null,
    },
    {
      href: ROUTES.EXPERT_APPOINTMENTS,
      label: t.menu.appointments,
      icon: CalendarCheck,
      exact: false,
      badge: pendingAppointmentsCount > 0 ? String(pendingAppointmentsCount) : null,
    },
    {
      href: ROUTES.EXPERT_SCHEDULE,
      label: t.menu.schedule,
      icon: Calendar,
      exact: false,
      badge: null,
    },
    {
      href: ROUTES.EXPERT_CLIENTS,
      label: t.menu.clients,
      icon: Dog,
      exact: false,
      badge: null,
    },
    {
      href: ROUTES.EXPERT_HEALTH_RECORDS,
      label: t.menu.healthRecords,
      icon: FileHeart,
      exact: false,
      badge: null,
      hidden: !isVet,
    },
    {
      href: ROUTES.EXPERT_PRESCRIPTIONS,
      label: t.menu.prescriptions,
      icon: Pill,
      exact: false,
      badge: null,
      hidden: !isVet,
    },
    {
      href: ROUTES.EXPERT_MEDICINE_BOX,
      label: t.menu.medicineBox,
      icon: BriefcaseMedical,
      exact: false,
      badge: pendingMedBoxCount > 0 ? String(pendingMedBoxCount) : null,
      hidden: !isVet,
    },
    {
      href: ROUTES.EXPERT_REVIEWS,
      label: t.menu.reviews,
      icon: Star,
      exact: false,
      badge: null,
    },
  ];

  return (
    <PortalSidebar
      brandHref={ROUTES.EXPERT}
      menuItems={menuItems}
    />
  );
}
