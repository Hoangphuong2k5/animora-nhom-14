/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Info,
  LayoutGrid,
  List,
  Lock,
  Mail,
  PawPrint,
  Pencil,
  Phone,
  Search,
  UserRound,
} from "lucide-react";
import { useExpert } from "@/components/expert/ExpertProvider";
import { DataTable, ColumnDef } from "@/components/expert/DataTable";
import { ClientPetDrawer } from "@/components/expert/clients/ClientPetDrawer";
import { ClientPetFormModal } from "@/components/expert/clients/ClientPetFormModal";
import { ExpertPet, ExpertPetOwner } from "@/types/expert.type";
import { PET_SPECIES_LABELS } from "@/constants/expert.constant";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const SPECIES_FILTER_ITEMS: Record<string, string> = {
  all: "Loài: Tất cả",
  ...PET_SPECIES_LABELS,
};

export default function ExpertClientsPage() {
  const {
    profile,
    isVet,
    scopedPets,
    scopedOwners,
    store,
    allOwners,
    allServices,
    updatePet,
    confirmCustomerNoteToMedicalProfile,
  } = useExpert();

  const [viewMode, setViewMode] = useState<"by_owner" | "by_pet">("by_owner");
  const [filterSpecies, setFilterSpecies] = useState<string>("all");
  const [filterOwnerId, setFilterOwnerId] = useState<string>("all");
  const [ownerSearchQuery, setOwnerSearchQuery] = useState<string>("");
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [petModalOpen, setPetModalOpen] = useState(false);
  const [editingPetId, setEditingPetId] = useState<string | null>(null);

  const selectedPet = useMemo(
    () => (selectedPetId ? scopedPets.find((p) => p.id === selectedPetId) ?? null : null),
    [scopedPets, selectedPetId]
  );

  const editingPet = useMemo(
    () => (editingPetId ? scopedPets.find((p) => p.id === editingPetId) ?? null : null),
    [scopedPets, editingPetId]
  );

  const ownerFilterItems = useMemo(() => {
    const map: Record<string, string> = { all: "Chủ nuôi: Tất cả" };
    scopedOwners.forEach((o) => {
      map[o.id] = `${o.fullName}${o.phone ? ` (${o.phone})` : ""}`;
    });
    return map;
  }, [scopedOwners]);

  // Filter scoped pets by species + owner
  const filteredPets = useMemo(() => {
    const validOwnerFilter =
      filterOwnerId === "all" || scopedOwners.some((o) => o.id === filterOwnerId)
        ? filterOwnerId
        : "all";
    return scopedPets.filter((p) => {
      if (filterSpecies !== "all" && p.species !== filterSpecies) return false;
      if (validOwnerFilter !== "all" && p.ownerId !== validOwnerFilter) return false;
      return true;
    });
  }, [scopedPets, scopedOwners, filterSpecies, filterOwnerId]);

  // Compute sessions count & last session for each pet
  const petSessionStats = useMemo(() => {
    const map: Record<string, { count: number; lastDate: string }> = {};

    store.appointments.forEach((a) => {
      if (a.expertId !== profile.id) return;
      if (!map[a.petId]) {
        map[a.petId] = { count: 0, lastDate: a.startAt };
      }
      map[a.petId].count++;
      if (new Date(a.startAt) > new Date(map[a.petId].lastDate)) {
        map[a.petId].lastDate = a.startAt;
      }
    });

    return map;
  }, [store.appointments, profile.id]);

  // Nhóm hồ sơ thú cưng đi kèm từng Chủ nuôi (chế độ mặc định)
  const ownerGroups = useMemo(() => {
    const q = ownerSearchQuery.trim().toLowerCase();
    const map = new Map<
      string,
      {
        owner: ExpertPetOwner;
        pets: ExpertPet[];
        totalSessions: number;
        lastDate: string;
      }
    >();

    for (const pet of filteredPets) {
      const owner: ExpertPetOwner =
        allOwners.find((o) => o.id === pet.ownerId) ?? {
          id: pet.ownerId || "unknown-owner",
          fullName: "Chủ nuôi chưa cập nhật",
          phone: "",
          email: "",
        };

      if (q) {
        const ownerMatches =
          owner.fullName.toLowerCase().includes(q) ||
          (owner.phone || "").toLowerCase().includes(q) ||
          (owner.email || "").toLowerCase().includes(q);
        const petMatches =
          pet.name.toLowerCase().includes(q) ||
          pet.breed.toLowerCase().includes(q);
        if (!ownerMatches && !petMatches) continue;
      }

      const existing = map.get(owner.id) ?? {
        owner,
        pets: [],
        totalSessions: 0,
        lastDate: "",
      };
      existing.pets.push(pet);
      const stats = petSessionStats[pet.id];
      existing.totalSessions += stats?.count || 0;
      if (stats?.lastDate && (!existing.lastDate || stats.lastDate > existing.lastDate)) {
        existing.lastDate = stats.lastDate;
      }
      map.set(owner.id, existing);
    }

    return Array.from(map.values()).sort((a, b) =>
      (b.lastDate || "").localeCompare(a.lastDate || "") ||
      a.owner.fullName.localeCompare(b.owner.fullName, "vi")
    );
  }, [filteredPets, allOwners, ownerSearchQuery, petSessionStats]);

  // Appointment history for selected pet with this expert
  const selectedPetAppointments = useMemo(() => {
    if (!selectedPet) return [];
    return store.appointments.filter(
      (a) => a.petId === selectedPet.id && a.expertId === profile.id
    );
  }, [selectedPet, store.appointments, profile.id]);

  const selectedOwner = selectedPet
    ? allOwners.find((o) => o.id === selectedPet.ownerId)
    : null;

  const selectedSiblingPets = useMemo(() => {
    if (!selectedPet) return [];
    return scopedPets.filter(
      (p) => p.ownerId === selectedPet.ownerId && p.id !== selectedPet.id
    );
  }, [selectedPet, scopedPets]);

  const columns: ColumnDef<ExpertPet>[] = [
    {
      key: "pet",
      header: "Thú cưng",
      sortable: true,
      sortValue: (p) => p.name,
      render: (p) => {
        const unconfirmedNotesCount = (p.customerNotes ?? []).filter(
          (n) => !n.confirmedByExpert
        ).length;
        return (
          <div className={`flex items-center gap-3 ${p.isHidden ? "opacity-65" : ""}`}>
            <img
              src={p.photo}
              alt={p.name}
              className="w-10 h-10 rounded-xl object-cover shrink-0 border border-zinc-200 dark:border-border"
            />
            <div>
              <div className="font-extrabold text-zinc-900 dark:text-foreground flex items-center gap-1.5 flex-wrap">
                <span>{p.name}</span>
                <span className="text-[10px] text-zinc-400 font-normal">
                  ({p.gender === "male" ? "Đực" : "Cái"})
                </span>
                {p.medicalLocked && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <Lock className="w-2.5 h-2.5" />
                    <span>BS đã khóa y tế</span>
                  </span>
                )}
                {p.isHidden && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    Đã ẩn bởi KH
                  </span>
                )}
                {isVet && unconfirmedNotesCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
                    {unconfirmedNotesCount} ghi chú KH chờ xác nhận
                  </span>
                )}
              </div>
              <div className="text-[11px] text-zinc-400 font-medium">
                {p.breed} • {p.weightKg} kg
                {p.isNeutered !== undefined
                  ? ` • ${p.isNeutered ? "Đã triệt sản" : "Chưa triệt sản"}`
                  : ""}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: "species",
      header: "Loài",
      sortable: true,
      sortValue: (p) => p.species,
      render: (p) => (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-foreground/80">
          {PET_SPECIES_LABELS[p.species] || p.species}
        </span>
      ),
    },
    {
      key: "owner",
      header: "Chủ nuôi",
      sortable: true,
      sortValue: (p) => {
        const o = allOwners.find((ow) => ow.id === p.ownerId);
        return o?.fullName || "";
      },
      render: (p) => {
        const o = allOwners.find((ow) => ow.id === p.ownerId);
        return (
          <div>
            <div className="font-bold text-zinc-900 dark:text-foreground">{o?.fullName}</div>
            <div className="text-[11px] text-zinc-400">{o?.phone}</div>
          </div>
        );
      },
    },
    {
      key: "sessions",
      header: "Số lần phục vụ",
      sortable: true,
      sortValue: (p) => petSessionStats[p.id]?.count || 0,
      render: (p) => (
        <span className="font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B]">
          {petSessionStats[p.id]?.count || 0} lần
        </span>
      ),
    },
    {
      key: "lastDate",
      header: "Lần gần nhất",
      sortable: true,
      sortValue: (p) => petSessionStats[p.id]?.lastDate || "",
      render: (p) => {
        const last = petSessionStats[p.id]?.lastDate;
        return (
          <span className="text-zinc-600 dark:text-foreground/80 font-medium">
            {last ? last.split("T")[0] : "—"}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "Thao tác",
      render: (p) => {
        return (
          <div className="flex items-center gap-1.5 flex-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setSelectedPetId(p.id)}
              className="px-2.5 py-1 rounded-lg text-xs font-bold border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer"
            >
              {isVet ? "Hồ sơ & Log y tế" : "Xem hồ sơ (Chỉ xem)"}
            </button>
            {isVet && (
              <>
                <Link
                  href={`/expert/health-records?petId=${p.id}`}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/20 text-[#6B1F2E] dark:text-[#FF7F6B] hover:bg-[#6B1F2E]/20 transition-colors"
                >
                  Sổ SK
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPetId(p.id);
                    setPetModalOpen(true);
                  }}
                  title="Cập nhật cân nặng, dị ứng, hành vi, triệt sản & khóa dữ liệu y tế"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-border text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer"
                >
                  <Pencil className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                  <span>Cập nhật y tế</span>
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Page Header + View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold font-heading text-zinc-900 dark:text-foreground">
            Khách Hàng &amp; Thú Cưng Của {profile.fullName}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            {isVet
              ? `Danh sách tách riêng của ${profile.fullName}: ${scopedOwners.length} chủ nuôi đi kèm ${scopedPets.length} hồ sơ thú cưng. Bác sĩ làm chủ dữ liệu y tế (Cân nặng, Dị ứng, Hành vi, Triệt sản) và khóa với khách hàng sau lần cập nhật đầu tiên.`
              : `Danh mục ${scopedOwners.length} chủ nuôi và ${scopedPets.length} thú cưng đã từng đặt dịch vụ với chuyên viên (Chỉ xem).`}
          </p>
        </div>

        {/* Toggle Chế độ xem: Nhóm theo Chủ nuôi (mặc định) vs Bảng Thú cưng */}
        <div className="inline-flex w-fit items-center gap-1 p-1 rounded-2xl bg-[#f1f3f6] dark:bg-muted/80 border border-zinc-200/80 dark:border-border shrink-0">
          <button
            type="button"
            onClick={() => setViewMode("by_owner")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === "by_owner"
                ? "bg-[#6B1F2E] text-white shadow-xs"
                : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Theo Chủ nuôi ({scopedOwners.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("by_pet")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === "by_pet"
                ? "bg-[#6B1F2E] text-white shadow-xs"
                : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Bảng Thú cưng ({scopedPets.length})</span>
          </button>
        </div>
      </div>

      {/* Scope Disclaimer Banner */}
      <div className="p-3.5 rounded-2xl border border-blue-200 dark:border-blue-900/40 bg-blue-50/70 dark:bg-blue-950/20 text-xs text-blue-900 dark:text-blue-200 flex items-center gap-2.5">
        <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
        <span>
          <strong>Phân quyền Hồ sơ thú cưng (v1.5):</strong> Hồ sơ thú cưng do Khách hàng hoặc Lễ tân tại quầy tạo mới, luôn đi kèm chặt chẽ với Chủ nuôi.{" "}
          {isVet
            ? "Bác sĩ chỉ quản lý danh sách bệnh nhân thuộc phạm vi khám của mình, cập nhật dữ liệu y tế và ghi Audit Log mọi lần sửa."
            : "Nhân viên chăm sóc chỉ xem hồ sơ thú cưng để phục vụ an toàn."}
        </span>
      </div>

      {viewMode === "by_owner" ? (
        <div className="space-y-4">
          {/* Thanh tìm kiếm & lọc cho chế độ Nhóm theo Chủ nuôi */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ownerSearchQuery}
                onChange={(e) => setOwnerSearchQuery(e.target.value)}
                placeholder="Tìm theo tên chủ nuôi, SĐT, email hoặc tên/giống thú cưng..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-white dark:bg-card text-xs text-zinc-900 dark:text-foreground outline-none focus:border-[#6B1F2E] dark:focus:border-[#FF7F6B]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Select
                value={
                  filterOwnerId === "all" || scopedOwners.some((o) => o.id === filterOwnerId)
                    ? filterOwnerId
                    : "all"
                }
                onValueChange={(val) => {
                  if (val !== null) setFilterOwnerId(val);
                }}
                items={ownerFilterItems}
              >
                <SelectTrigger className="h-9! min-w-[190px] rounded-xl border-zinc-200 dark:border-border bg-white dark:bg-card px-3 text-xs font-semibold text-zinc-700 dark:text-foreground/80 cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Chủ nuôi: Tất cả</SelectItem>
                  {scopedOwners.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.fullName} {o.phone ? `(${o.phone})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={filterSpecies}
                onValueChange={(val) => {
                  if (val !== null) setFilterSpecies(val);
                }}
                items={SPECIES_FILTER_ITEMS}
              >
                <SelectTrigger className="h-9! min-w-[140px] rounded-xl border-zinc-200 dark:border-border bg-white dark:bg-card px-3 text-xs font-semibold text-zinc-700 dark:text-foreground/80 cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Loài: Tất cả</SelectItem>
                  <SelectItem value="dog">Chó</SelectItem>
                  <SelectItem value="cat">Mèo</SelectItem>
                  <SelectItem value="rabbit">Thỏ</SelectItem>
                  <SelectItem value="hamster">Chuột</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {ownerGroups.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center text-xs text-zinc-400">
              Không tìm thấy hồ sơ Chủ nuôi &amp; Thú cưng phù hợp bộ lọc hiện tại.
            </div>
          ) : (
            <div className="space-y-4">
              {ownerGroups.map(({ owner, pets, totalSessions, lastDate }) => (
                <div
                  key={owner.id}
                  className="rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card overflow-hidden shadow-xs"
                >
                  {/* Header Chủ nuôi */}
                  <div className="px-4 py-3 bg-[#FFF4E8]/75 dark:bg-[#4D1B2A]/35 border-b border-[#EBCFC6]/80 dark:border-[#6E2E40]/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#6B1F2E] text-white flex items-center justify-center shrink-0 font-extrabold text-sm">
                        <UserRound className="w-5 h-5 text-[#FF7F6B]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-heading font-extrabold text-sm text-zinc-900 dark:text-foreground">
                            {owner.fullName}
                          </h2>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/20 text-[#6B1F2E] dark:text-[#FF7F6B]">
                            <PawPrint className="w-3 h-3" />
                            <span>{pets.length} thú cưng</span>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                          {owner.phone && (
                            <a
                              href={`tel:${owner.phone.replace(/\s+/g, "")}`}
                              className="inline-flex items-center gap-1 font-semibold hover:text-[#6B1F2E] dark:hover:text-[#FF7F6B]"
                            >
                              <Phone className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                              <span>{owner.phone}</span>
                            </a>
                          )}
                          {owner.email && (
                            <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                              <Mail className="w-3 h-3" />
                              <span>{owner.email}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                      <span>
                        Tổng lượt phục vụ:{" "}
                        <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">
                          {totalSessions} lần
                        </strong>
                      </span>
                      {lastDate && (
                        <span>• Gần nhất: {lastDate.split("T")[0]}</span>
                      )}
                    </div>
                  </div>

                  {/* Danh sách hồ sơ Thú cưng đi kèm của Chủ nuôi này */}
                  <div className="divide-y divide-zinc-100 dark:divide-border">
                    {pets.map((p) => {
                      const unconfirmedNotesCount = (p.customerNotes ?? []).filter(
                        (n) => !n.confirmedByExpert
                      ).length;
                      const stats = petSessionStats[p.id];
                      return (
                        <div
                          key={p.id}
                          onClick={() => setSelectedPetId(p.id)}
                          className={`px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 hover:bg-zinc-50/80 dark:hover:bg-muted/30 transition-colors cursor-pointer ${
                            p.isHidden ? "opacity-65" : ""
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={p.photo}
                              alt={p.name}
                              className="w-11 h-11 rounded-xl object-cover shrink-0 border border-zinc-200 dark:border-border"
                            />
                            <div className="min-w-0">
                              <div className="font-extrabold text-sm text-zinc-900 dark:text-foreground flex items-center gap-1.5 flex-wrap">
                                <span>{p.name}</span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-foreground/80">
                                  {PET_SPECIES_LABELS[p.species] || p.species}
                                </span>
                                <span className="text-[11px] text-zinc-400 font-normal">
                                  ({p.gender === "male" ? "Đực" : "Cái"})
                                </span>
                                {p.medicalLocked && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                                    <Lock className="w-2.5 h-2.5" />
                                    <span>BS đã khóa y tế</span>
                                  </span>
                                )}
                                {p.isHidden && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                    Đã ẩn bởi KH
                                  </span>
                                )}
                                {isVet && unconfirmedNotesCount > 0 && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
                                    {unconfirmedNotesCount} ghi chú KH chờ xác nhận
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-zinc-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                                <span>
                                  {p.breed} • {p.weightKg} kg
                                  {p.isNeutered !== undefined
                                    ? ` • ${p.isNeutered ? "Đã triệt sản" : "Chưa triệt sản"}`
                                    : ""}
                                </span>
                                <span className="text-[#6B1F2E] dark:text-[#FF7F6B] font-bold">
                                  • {stats?.count || 0} lần khám
                                </span>
                                {p.allergies && (
                                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                    • Dị ứng: {p.allergies}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1.5 flex-wrap shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedPetId(p.id)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-zinc-200 dark:border-border hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer"
                            >
                              {isVet ? "Hồ sơ & Log y tế" : "Xem hồ sơ (Chỉ xem)"}
                            </button>
                            {isVet && (
                              <>
                                <Link
                                  href={`/expert/health-records?petId=${p.id}`}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/20 text-[#6B1F2E] dark:text-[#FF7F6B] hover:bg-[#6B1F2E]/20 transition-colors"
                                >
                                  Sổ SK
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPetId(p.id);
                                    setPetModalOpen(true);
                                  }}
                                  title="Cập nhật cân nặng, dị ứng, hành vi, triệt sản & khóa dữ liệu y tế"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-border text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-muted transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                                  <span>Cập nhật y tế</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Bảng Thú cưng (flat table view) */
        <DataTable
          data={filteredPets}
          columns={columns}
          keyExtractor={(p) => p.id}
          searchPlaceholder="Tìm theo tên thú cưng, giống loài, tên hoặc SĐT chủ nuôi..."
          searchFilter={(p, q) => {
            const o = allOwners.find((ow) => ow.id === p.ownerId);
            return (
              p.name.toLowerCase().includes(q) ||
              p.breed.toLowerCase().includes(q) ||
              (o?.fullName || "").toLowerCase().includes(q) ||
              (o?.phone || "").toLowerCase().includes(q) ||
              (o?.email || "").toLowerCase().includes(q)
            );
          }}
          onRowClick={(p) => setSelectedPetId(p.id)}
          emptyTitle="Chưa có thú cưng nào"
          emptyDescription="Hiện chưa có thú cưng nào hoàn tất hoặc đặt lịch với chuyên viên."
          extraFilters={
            <div className="flex items-center gap-2 flex-wrap">
              <Select
                value={
                  filterOwnerId === "all" || scopedOwners.some((o) => o.id === filterOwnerId)
                    ? filterOwnerId
                    : "all"
                }
                onValueChange={(val) => {
                  if (val !== null) setFilterOwnerId(val);
                }}
                items={ownerFilterItems}
              >
                <SelectTrigger className="h-9! min-w-[180px] rounded-xl border-zinc-200 dark:border-border bg-white dark:bg-card px-3 text-xs font-semibold text-zinc-700 dark:text-foreground/80 cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Chủ nuôi: Tất cả</SelectItem>
                  {scopedOwners.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.fullName} {o.phone ? `(${o.phone})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={filterSpecies}
                onValueChange={(val) => {
                  if (val !== null) setFilterSpecies(val);
                }}
                items={SPECIES_FILTER_ITEMS}
              >
                <SelectTrigger className="h-9! min-w-[140px] rounded-xl border-zinc-200 dark:border-border bg-white dark:bg-card px-3 text-xs font-semibold text-zinc-700 dark:text-foreground/80 cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Loài: Tất cả</SelectItem>
                  <SelectItem value="dog">Chó</SelectItem>
                  <SelectItem value="cat">Mèo</SelectItem>
                  <SelectItem value="rabbit">Thỏ</SelectItem>
                  <SelectItem value="hamster">Chuột</SelectItem>
                </SelectContent>
              </Select>
            </div>
          }
        />
      )}

      {/* Slide-over Pet Detail Drawer (Sub-Component) */}
      <ClientPetDrawer
        pet={selectedPet}
        owner={selectedOwner}
        siblingPets={selectedSiblingPets}
        appointments={selectedPetAppointments}
        services={allServices}
        isVet={isVet}
        onSelectPet={(petId) => setSelectedPetId(petId)}
        onEdit={(pet) => {
          setEditingPetId(pet.id);
          setPetModalOpen(true);
        }}
        onConfirmCustomerNote={confirmCustomerNoteToMedicalProfile}
        onClose={() => setSelectedPetId(null)}
      />

      {isVet && petModalOpen && editingPet && (
        <ClientPetFormModal
          key={`edit-${editingPet.id}`}
          isOpen={petModalOpen}
          editingPet={editingPet}
          owners={allOwners}
          onClose={() => {
            setPetModalOpen(false);
            setEditingPetId(null);
          }}
          onConfirmCustomerNote={confirmCustomerNoteToMedicalProfile}
          onSave={(data) => {
            updatePet(editingPet.id, data);
          }}
        />
      )}
    </div>
  );
}
