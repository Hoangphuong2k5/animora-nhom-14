/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo } from "react";
import {
  AlertTriangle,
  Calendar,
  Dog,
  Lock,
  MessageSquareWarning,
  Phone,
  RotateCcw,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import type { UnifiedPetRecord } from "@/policies/petDirectoryPolicy";
import { getFallbackPetPhotoV15 } from "@/policies/petDirectoryPolicy";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";

interface PetsTableProps {
  pets: UnifiedPetRecord[];
  canRestore?: boolean;
  onSelectPet: (pet: UnifiedPetRecord) => void;
  onRequestRestorePet?: (pet: UnifiedPetRecord) => void;
}

export function PetsTable({
  pets,
  canRestore = false,
  onSelectPet,
  onRequestRestorePet,
}: PetsTableProps) {
  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems: paginatedPets,
  } = usePagination(pets, 5);

  const petsKey = useMemo(() => pets.map((p) => p.id).join(","), [pets]);
  useEffect(() => {
    setCurrentPage(1);
  }, [petsKey, setCurrentPage]);

  return (
    <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
      {pets.length === 0 ? (
        <div className="py-16 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-muted flex items-center justify-center mx-auto text-zinc-400">
            <Dog className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-zinc-600 dark:text-muted-foreground">
            Không tìm thấy hồ sơ thú cưng nào phù hợp bộ lọc
          </p>
        </div>
      ) : (
        <>
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent border-zinc-200 dark:border-border">
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Thú cưng
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Loài &amp; Giống
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Cân nặng &amp; Y tế
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Chủ sở hữu
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Trạng thái &amp; Nhắc lịch
                </TableHead>
                <TableHead className="py-3 px-3 text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Lần khám gần nhất
                </TableHead>
                <TableHead className="py-3 px-3 text-right text-zinc-500 dark:text-muted-foreground uppercase tracking-wider font-semibold text-[11px]">
                  Thao tác
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60 text-zinc-700 dark:text-foreground/80">
              {paginatedPets.map((p) => (
                <TableRow
                  key={p.id}
                  onClick={() => onSelectPet(p)}
                  className="hover:bg-zinc-50 dark:hover:bg-muted/40 border-zinc-100 dark:border-border/60 transition-colors cursor-pointer group"
                >
                  {/* Photo & Name */}
                  <TableCell className="py-3.5 px-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.photo || getFallbackPetPhotoV15(p.species)}
                        alt={p.name}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getFallbackPetPhotoV15(
                            p.species
                          );
                        }}
                        className="w-11 h-11 rounded-2xl object-cover border border-zinc-200 dark:border-border shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-zinc-900 dark:text-foreground text-sm group-hover:text-[#6B1F2E] dark:group-hover:text-[#FF7F6B] transition-colors">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {p.gender} ·{" "}
                          {p.neutered ? "Đã triệt sản" : "Chưa triệt sản"}
                        </div>
                      </div>
                    </div>
                  </TableCell>

                  {/* Species & Breed */}
                  <TableCell className="py-3.5 px-3 max-w-[190px] whitespace-normal">
                    <div className="font-semibold text-zinc-800 dark:text-foreground/90">
                      {p.breed}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {p.species} · {p.age}
                    </div>
                  </TableCell>

                  {/* Weight & Medical lock */}
                  <TableCell className="py-3.5 px-3">
                    <div className="font-bold text-zinc-800 dark:text-foreground/90">
                      {p.weight > 0 ? `${p.weight} kg` : "Chưa ghi nhận"}
                    </div>
                    {p.medicalLocked ? (
                      <span className="inline-flex items-center gap-1 text-[10px] text-sky-600 dark:text-sky-400 font-semibold mt-0.5">
                        <Lock className="w-3 h-3" />
                        BS đã khóa y tế
                      </span>
                    ) : (
                      <span className="inline-flex text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                        Khách tự khai
                      </span>
                    )}
                  </TableCell>

                  {/* Owner & Source channel */}
                  <TableCell className="py-3.5 px-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-zinc-900 dark:text-foreground">
                        {p.ownerName}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold ${
                          p.sourceChannel === "walk_in"
                            ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                            : "bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300"
                        }`}
                      >
                        {p.sourceChannel === "walk_in" ? "Vãng lai" : "TK Web"}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-[#FF7F6B]" />
                      {p.ownerPhone || "Chưa có SĐT"}
                    </div>
                  </TableCell>

                  {/* Status & Due reminders */}
                  <TableCell className="py-3.5 px-3">
                    <div className="flex flex-col items-start gap-1">
                      {p.isHidden ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          Đã ẩn bởi KH
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          Đang hoạt động
                        </span>
                      )}

                      {p.overdueCareCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                          <AlertTriangle className="w-3 h-3" />
                          Quá hạn {p.overdueCareCount} lịch tiêm/giun
                        </span>
                      )}

                      {p.unconfirmedCustomerNotesCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          <MessageSquareWarning className="w-3 h-3" />
                          {p.unconfirmedCustomerNotesCount} ghi chú chờ BS
                        </span>
                      )}
                    </div>
                  </TableCell>

                  {/* Last visit */}
                  <TableCell className="py-3.5 px-3 text-zinc-600 dark:text-muted-foreground whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#FF7F6B]" />
                      <span>{formatDateDdMmYyyy(p.lastVisit)}</span>
                    </div>
                  </TableCell>

                  {/* Action */}
                  <TableCell
                    className="py-3.5 px-3 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {canRestore && p.isHidden && onRequestRestorePet && (
                        <button
                          type="button"
                          onClick={() => onRequestRestorePet(p)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Khôi phục</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectPet(p)}
                        className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-muted dark:hover:bg-muted/80 font-bold text-zinc-700 dark:text-foreground transition-colors cursor-pointer"
                      >
                        Mở sổ sức khỏe
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </>
      )}
    </div>
  );
}
