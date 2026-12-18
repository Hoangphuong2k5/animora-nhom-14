"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  Cake,
  CalendarClock,
  FileHeart,
  Lock,
  MessageSquareText,
  Phone,
  Pill,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
} from "lucide-react";
import type {
  ExpertPet,
  ExpertPetOwner,
  HealthEntry,
  MedicalRecord,
} from "@/types/expert.type";
import { getPetSpeciesLabel } from "@/constants/expert.constant";
import { ROUTES } from "@/constants/config.constant";
import { formatDateDdMmYyyy, getTodayLocalIso } from "@/utils/dateFormat";
import {
  PetAvatar,
  formatPetAgeVi,
  hasRealAllergy,
} from "@/components/expert/PetAvatar";

interface PetClinicalHeroCardProps {
  pet: ExpertPet;
  owner?: ExpertPetOwner | null;
  latestWeightKg?: number;
  weightDeltaKg?: number | null;
  medicalRecordsCount: number;
  prescriptionsCount: number;
  healthEntriesCount: number;
  upcomingRemindersCount: number;
}

export function PetClinicalHeroCard({
  pet,
  owner,
  latestWeightKg,
  weightDeltaKg,
  medicalRecordsCount,
  prescriptionsCount,
  healthEntriesCount,
  upcomingRemindersCount,
}: PetClinicalHeroCardProps) {
  const displayWeight = latestWeightKg ?? pet.weightKg;
  const ageLabel = formatPetAgeVi(pet.birthDate);
  const birthLabel = formatDateDdMmYyyy(pet.birthDate);
  const allergic = hasRealAllergy(pet.allergies);

  return (
    <section
      aria-label={`Thông tin tổng quan thú cưng ${pet.name}`}
      className="rounded-3xl border border-[#EBCFC6]/90 dark:border-border bg-white/95 dark:bg-card/90 backdrop-blur-md shadow-xs overflow-hidden"
    >
      {/* Dải nhấn màu thương hiệu mảnh trên cùng */}
      <div className="h-1 w-full bg-gradient-to-r from-[#6B1F2E] via-[#FF7F6B] to-[#F4B6C2]" />

      <div className="p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Thông tin nhận diện thú cưng & chủ nuôi */}
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <PetAvatar
              src={pet.photo}
              name={pet.name}
              species={pet.species}
              className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl border-2 border-[#EBCFC6]/90 dark:border-border shadow-xs"
              iconClassName="w-7 h-7"
            />

            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-heading font-extrabold text-xl text-[#3B1520] dark:text-foreground leading-tight">
                  {pet.name}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF4E8] dark:bg-muted text-[#6B1F2E] dark:text-[#F4B6C2] border border-[#EBCFC6]/80 dark:border-border">
                  {getPetSpeciesLabel(pet.species)} • {pet.breed}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-muted/80 text-zinc-600 dark:text-muted-foreground">
                  {pet.gender === "female" ? "Cái" : "Đực"}
                </span>
                {pet.isNeutered !== undefined && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-muted/80 text-zinc-600 dark:text-muted-foreground">
                    {pet.isNeutered ? "Đã triệt sản" : "Chưa triệt sản"}
                  </span>
                )}
                {pet.medicalLocked && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <Lock className="w-2.5 h-2.5" />
                    <span>BS đã khóa y tế</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Cake className="w-3.5 h-3.5 text-[#FF7F6B] shrink-0" />
                  <span>
                    {ageLabel ? (
                      <>
                        <strong className="text-zinc-800 dark:text-foreground/90">
                          {ageLabel}
                        </strong>{" "}
                        (Sinh {birthLabel})
                      </>
                    ) : (
                      <>Sinh: {birthLabel}</>
                    )}
                  </span>
                </span>

                {owner && (
                  <span className="inline-flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
                    <span>
                      Chủ nuôi:{" "}
                      <strong className="text-zinc-800 dark:text-foreground/90">
                        {owner.fullName}
                      </strong>
                    </span>
                    {owner.phone && (
                      <span className="inline-flex items-center gap-1 text-zinc-400 dark:text-muted-foreground">
                        <span>•</span>
                        <Phone className="w-3 h-3" />
                        <span className="font-mono text-[11px]">{owner.phone}</span>
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 4 chỉ số lâm sàng tóm tắt */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
            <div className="px-3 py-2 rounded-2xl bg-[#FAF6F0]/80 dark:bg-muted/55 border border-[#EBCFC6]/70 dark:border-border min-w-[104px]">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-zinc-400 dark:text-muted-foreground">
                <Scale className="w-3 h-3 text-[#FF7F6B]" />
                <span>Cân nặng</span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
                  {displayWeight} kg
                </span>
                {weightDeltaKg !== null &&
                  weightDeltaKg !== undefined &&
                  weightDeltaKg !== 0 && (
                    <span
                      className={`text-[10px] font-extrabold ${
                        weightDeltaKg > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {weightDeltaKg > 0 ? "+" : ""}
                      {weightDeltaKg.toFixed(1)}
                    </span>
                  )}
              </div>
            </div>

            <div className="px-3 py-2 rounded-2xl bg-[#FAF6F0]/80 dark:bg-muted/55 border border-[#EBCFC6]/70 dark:border-border min-w-[96px]">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-zinc-400 dark:text-muted-foreground">
                <Stethoscope className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                <span>Phiếu khám</span>
              </div>
              <div className="mt-0.5 font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
                {medicalRecordsCount}
              </div>
            </div>

            <div className="px-3 py-2 rounded-2xl bg-[#FAF6F0]/80 dark:bg-muted/55 border border-[#EBCFC6]/70 dark:border-border min-w-[96px]">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-zinc-400 dark:text-muted-foreground">
                <Pill className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                <span>Đơn thuốc</span>
              </div>
              <div className="mt-0.5 font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
                {prescriptionsCount}
              </div>
            </div>

            <div className="px-3 py-2 rounded-2xl bg-[#FAF6F0]/80 dark:bg-muted/55 border border-[#EBCFC6]/70 dark:border-border min-w-[104px]">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-zinc-400 dark:text-muted-foreground">
                <FileHeart className="w-3 h-3 text-[#FF7F6B]" />
                <span>Nhật ký</span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-heading font-extrabold text-base text-zinc-900 dark:text-foreground">
                  {healthEntriesCount}
                </span>
                {upcomingRemindersCount > 0 && (
                  <span className="text-[10px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                    ({upcomingRemindersCount} nhắc)
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Thanh cảnh báo an toàn y tế (Dị ứng + Điều hướng hồ sơ) */}
        <div className="pt-3.5 border-t border-zinc-100 dark:border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {allergic ? (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>
                Cảnh báo dị ứng:{" "}
                <strong className="font-extrabold">{pet.allergies}</strong>
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold w-fit">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Không ghi nhận tiền sử dị ứng</span>
            </div>
          )}

          <Link
            href={ROUTES.EXPERT_CLIENTS}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline shrink-0"
          >
            <span>Danh mục &amp; Audit log y tế</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

interface PetSafetySidebarCardProps {
  pet: ExpertPet;
  owner?: ExpertPetOwner | null;
  healthEntries: HealthEntry[];
  medicalRecords: MedicalRecord[];
}

interface UpcomingReminderItem {
  id: string;
  title: string;
  dateIso: string;
  sourceLabel: string;
  isOverdue: boolean;
  isDueSoon: boolean;
}

export function PetSafetySidebarCard({
  pet,
  owner,
  healthEntries,
  medicalRecords,
}: PetSafetySidebarCardProps) {
  const todayIso = getTodayLocalIso();

  const upcomingReminders = useMemo<UpcomingReminderItem[]>(() => {
    const items: UpcomingReminderItem[] = [];
    const todayDate = new Date(`${todayIso}T00:00:00`);

    const calcState = (iso: string) => {
      const target = new Date(`${iso}T00:00:00`);
      const diffDays = Math.round(
        (target.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      return {
        isOverdue: diffDays < 0,
        isDueSoon: diffDays >= 0 && diffDays <= 14,
      };
    };

    for (const entry of healthEntries) {
      if (!entry.nextDueDate) continue;
      if (entry.reminderStatus === "COMPLETED") continue;
      const state = calcState(entry.nextDueDate);
      items.push({
        id: `he-${entry.id}`,
        title: entry.title,
        dateIso: entry.nextDueDate,
        sourceLabel:
          entry.kind === "vaccine"
            ? "Tiêm phòng"
            : entry.kind === "deworm"
              ? "Tẩy giun"
              : "Theo dõi",
        ...state,
      });
    }

    for (const rec of medicalRecords) {
      if (!rec.revisitDate) continue;
      const state = calcState(rec.revisitDate);
      items.push({
        id: `mr-${rec.id}`,
        title: `Tái khám: ${rec.diagnosis}`,
        dateIso: rec.revisitDate,
        sourceLabel: "Tái khám",
        ...state,
      });
    }

    return items.sort((a, b) => a.dateIso.localeCompare(b.dateIso)).slice(0, 4);
  }, [healthEntries, medicalRecords, todayIso]);

  const unconfirmedNotes = useMemo(
    () => (pet.customerNotes || []).filter((n) => !n.confirmedByExpert),
    [pet.customerNotes]
  );

  return (
    <div className="rounded-3xl border border-zinc-200/80 dark:border-border bg-white/90 dark:bg-card/85 backdrop-blur-md p-5 space-y-4 text-xs shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-[#FFF4E8] dark:bg-muted flex items-center justify-center text-[#6B1F2E] dark:text-[#FF7F6B]">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <h3 className="font-heading font-extrabold text-sm text-zinc-900 dark:text-foreground">
            Lưu Ý &amp; Nhắc Lịch Lâm Sàng
          </h3>
        </div>
      </div>

      {/* 1. Lịch nhắc sắp tới */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-muted-foreground">
          <CalendarClock className="w-3.5 h-3.5 text-[#FF7F6B]" />
          <span>Lịch nhắc &amp; Tái khám ({upcomingReminders.length})</span>
        </div>

        {upcomingReminders.length === 0 ? (
          <div className="p-3 rounded-2xl border border-dashed border-zinc-200 dark:border-border bg-zinc-50/50 dark:bg-muted/30 text-[11px] text-zinc-400 dark:text-muted-foreground">
            Chưa có lịch tiêm nhắc hoặc hẹn tái khám nào đang chờ.
          </div>
        ) : (
          <div className="space-y-2">
            {upcomingReminders.map((item) => (
              <div
                key={item.id}
                className={`p-2.5 rounded-xl border space-y-1 ${
                  item.isOverdue
                    ? "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-900/50"
                    : item.isDueSoon
                      ? "bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-900/50"
                      : "bg-zinc-50/70 dark:bg-muted/45 border-zinc-200/70 dark:border-border"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-zinc-900 dark:text-foreground truncate">
                    {item.title}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${
                      item.isOverdue
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                        : item.isDueSoon
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                          : "bg-white dark:bg-card text-zinc-600 dark:text-muted-foreground border border-zinc-200 dark:border-border"
                    }`}
                  >
                    {item.isOverdue
                      ? "Quá hạn"
                      : item.isDueSoon
                        ? "Sắp đến hạn"
                        : item.sourceLabel}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-muted-foreground">
                  <BellRing className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                  <span className="font-semibold text-[#6B1F2E] dark:text-[#FF7F6B]">
                    {formatDateDdMmYyyy(item.dateIso)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Hành vi đặc biệt / Lưu ý khi tiếp xúc */}
      {(pet.behaviors || pet.ownerNote) && (
        <div className="p-3 rounded-2xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/50 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-900 dark:text-amber-300">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Hành vi &amp; Lưu ý khi thăm khám</span>
          </div>
          <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
            {pet.behaviors || pet.ownerNote}
          </p>
        </div>
      )}

      {/* 3. Ghi chú bổ sung từ khách hàng chưa xác nhận */}
      {unconfirmedNotes.length > 0 && (
        <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-900/50 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-blue-900 dark:text-blue-200">
              <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
              <span>Ghi chú mới từ chủ nuôi ({unconfirmedNotes.length})</span>
            </span>
          </div>
          <p className="text-[11px] text-blue-800/90 dark:text-blue-200/85 line-clamp-2 italic">
            &ldquo;{unconfirmedNotes[0].content}&rdquo;
          </p>
          <Link
            href={ROUTES.EXPERT_CLIENTS}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 hover:underline"
          >
            <span>Xác nhận vào hồ sơ y tế</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
      )}

      {/* 4. Thông tin liên hệ chủ nuôi */}
      {owner && (
        <div className="pt-3 border-t border-zinc-100 dark:border-border space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-muted-foreground">
            Liên hệ chủ sở hữu
          </div>
          <div className="font-bold text-zinc-900 dark:text-foreground">
            {owner.fullName}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-muted-foreground">
            {owner.phone && <span className="font-mono">{owner.phone}</span>}
            {owner.phone && owner.email && <span>•</span>}
            {owner.email && <span className="truncate">{owner.email}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Alias tương thích ngược nếu được import với tên cũ */
export function PetQuickProfileCard({
  pet,
  latestWeightKg,
}: {
  pet: ExpertPet;
  latestWeightKg?: number;
}) {
  return (
    <PetClinicalHeroCard
      pet={pet}
      latestWeightKg={latestWeightKg}
      medicalRecordsCount={0}
      prescriptionsCount={0}
      healthEntriesCount={0}
      upcomingRemindersCount={0}
    />
  );
}
