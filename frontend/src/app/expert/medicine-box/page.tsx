"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, BriefcaseMedical, Loader2, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useExpert } from "@/components/expert/ExpertProvider";
import { VetRouteGuard } from "@/components/expert/VetOnly";
import { MedicineWarehouseStats } from "@/components/expert/medicine-box/MedicineWarehouseStats";
import {
  MedicineWarehouseTable,
  type CategoryFilter,
  type WarehouseFilter,
} from "@/components/expert/medicine-box/MedicineWarehouseTable";
import { MedicineRequestHistoryCard } from "@/components/expert/medicine-box/MedicineRequestHistoryCard";
import { MedicineUsageLedgerCard } from "@/components/expert/medicine-box/MedicineUsageLedgerCard";
import { MedicineUsageModal } from "@/components/expert/medicine-box/MedicineUsageModal";
import { MedicineRequestModal } from "@/components/expert/medicine-box/MedicineRequestModal";
import {
  cancelDoctorProposalApi,
  consumeClinicalSuppliesApi,
  createDoctorProposalApi,
  fetchDoctorProposalsApi,
  fetchDoctorWarehouseMedicinesApi,
  fetchDoctorWarehouseUsageLogsApi,
  type DoctorWarehouseMedicineRow,
  type DoctorWarehouseUsageLogRow,
  type WarehouseProposalRow,
} from "@/services/animora/clinicApi";
import type {
  MedicineBoxCategory,
  MedicineBoxItem,
  MedicineBoxLogEntry,
  MedicineBoxRequest,
  MedicineBoxRequestType,
  PetSpeciesCode,
} from "@/types/expert.type";

const VALID_SPECIES = new Set<PetSpeciesCode>(["dog", "cat", "rabbit", "hamster"]);

function parseSpeciesHint(raw?: string | null): PetSpeciesCode[] {
  if (!raw) return ["dog", "cat"];
  const list = raw
    .split(/[,;|/\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is PetSpeciesCode => VALID_SPECIES.has(s as PetSpeciesCode));
  return list.length > 0 ? list : ["dog", "cat"];
}

function mapMedicineRowToItem(row: DoctorWarehouseMedicineRow): MedicineBoxItem {
  const isVaccine = String(row.product_type || "").toUpperCase() === "VACCINE";
  const stock = Number(row.stock_quantity ?? 0);
  const minThreshold = Number(row.min_stock_threshold ?? 5);
  return {
    id: row.sku || row.product_code || `PROD-${row.product_id}`,
    shopProductId: String(row.product_id),
    itemType: isVaccine ? "vaccine" : "medicine",
    name: row.product_name,
    activeIngredient:
      row.brand?.trim() ||
      (row.description ? row.description.slice(0, 65) : "") ||
      (isVaccine ? "Vắc-xin phòng bệnh thú y" : "Thuốc thú y chuyên dụng"),
    form: row.unit_name || "Đơn vị",
    unit: row.unit_name || "đơn vị",
    speciesHint: parseSpeciesHint(row.target_species_codes),
    shelfStock: stock,
    warehouseStock: stock,
    usedByDoctorCount: Number(row.used_by_doctor_count ?? 0),
    minShelfThreshold: minThreshold,
    isHidden: Boolean(row.is_hidden),
    lastUpdatedAt: new Date().toISOString(),
  };
}

function mapProposalRowToRequest(
  row: WarehouseProposalRow,
  expertId: string,
  expertName: string
): MedicineBoxRequest {
  const pType = String(row.proposal_type || "RESTOCK").toUpperCase();
  const statusUpper = String(row.proposal_status || "PENDING").toUpperCase();
  return {
    id: String(row.proposal_id),
    expertId,
    expertName,
    type: pType === "DISCONTINUE" ? "discontinue" : "add",
    shopProductId: row.product_id ? String(row.product_id) : undefined,
    medicineName:
      row.product_name || row.proposed_product_name || `Đề xuất #${row.proposal_code}`,
    unit: row.unit_name || "đơn vị",
    quantity: Number(row.proposed_quantity ?? 0),
    isNewMedicineProposal: pType === "NEW_DRUG",
    discontinueAction: pType === "DISCONTINUE" ? "hide" : undefined,
    reason: row.reason,
    status:
      statusUpper === "APPROVED"
        ? "approved"
        : statusUpper === "REJECTED"
          ? "rejected"
          : "pending",
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at || undefined,
    adminNote: row.review_note || undefined,
    linkedPoCode: row.linked_po_code || undefined,
  };
}

function mapUsageLogRowToEntry(
  row: DoctorWarehouseUsageLogRow,
  expertId: string,
  expertName: string
): MedicineBoxLogEntry {
  const isImport = String(row.movement_type || "").toUpperCase() === "IMPORT";
  return {
    id: String(row.movement_id),
    expertId: isImport ? "warehouse" : expertId,
    expertName: row.actor_name || expertName,
    shopProductId: String(row.product_id),
    medicineName: row.product_name,
    unit: row.unit_name || "đơn vị",
    action: isImport ? "po_allocation" : "usage",
    quantityDelta: Number(row.quantity_delta ?? 0),
    beforeShelfStock: Number(row.stock_before ?? 0),
    afterShelfStock: Number(row.stock_after ?? 0),
    actorLabel: row.actor_name || (isImport ? "Kho chung Animora" : expertName),
    referenceCode:
      row.appointment_code ||
      (row.reference_id
        ? `${row.reference_type || "REF"}#${row.reference_id}`
        : undefined),
    note: row.reason || undefined,
    createdAt: row.created_at,
  };
}

export default function ExpertMedicineBoxPage() {
  const { profile, store, allPets } = useExpert();

  const [items, setItems] = useState<MedicineBoxItem[]>([]);
  const [requests, setRequests] = useState<MedicineBoxRequest[]>([]);
  const [logs, setLogs] = useState<MedicineBoxLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [warehouseFilter, setWarehouseFilter] =
    useState<WarehouseFilter>("all");

  // Request Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [reqType, setReqType] = useState<MedicineBoxRequestType>("add");
  const [isNewProposal, setIsNewProposal] = useState(false);
  const [customItemType, setCustomItemType] =
    useState<MedicineBoxCategory>("medicine");
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [customName, setCustomName] = useState("");
  const [customIngredient, setCustomIngredient] = useState("");
  const [customUnit, setCustomUnit] = useState("viên");
  const [quantity, setQuantity] = useState<number>(10);
  const [reason, setReason] = useState("");

  // Usage Modal state
  const [usageTarget, setUsageTarget] = useState<MedicineBoxItem | null>(null);
  const [usageQty, setUsageQty] = useState<number>(1);
  const [usageRefCode, setUsageRefCode] = useState("");
  const [usageNote, setUsageNote] = useState("");

  const loadWarehouseData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [medRows, proposalRows, logRows] = await Promise.all([
        fetchDoctorWarehouseMedicinesApi(),
        fetchDoctorProposalsApi(),
        fetchDoctorWarehouseUsageLogsApi(80),
      ]);

      const mappedItems = medRows.map(mapMedicineRowToItem);
      const mappedRequests = proposalRows.map((r) =>
        mapProposalRowToRequest(r, profile.id, profile.fullName)
      );
      const mappedLogs = logRows.map((l) =>
        mapUsageLogRowToEntry(l, profile.id, profile.fullName)
      );

      setItems(mappedItems);
      setRequests(mappedRequests);
      setLogs(mappedLogs);
      setSelectedProductId((prev) =>
        prev || (mappedItems.length > 0 ? mappedItems[0].shopProductId : "")
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải dữ liệu kho thuốc chung từ máy chủ SQL."
      );
    } finally {
      setLoading(false);
    }
  }, [profile.id, profile.fullName]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadWarehouseData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadWarehouseData]);

  const stats = useMemo(() => {
    const inStockTypes = items.filter((i) => i.warehouseStock > 0).length;
    const totalWarehouseUnits = items.reduce((s, i) => s + i.warehouseStock, 0);
    const totalUsedByMe = items.reduce(
      (s, i) => s + (i.usedByDoctorCount ?? 0),
      0
    );
    const usedTypesByMe = items.filter(
      (i) => (i.usedByDoctorCount ?? 0) > 0
    ).length;
    const lowWarehouseCount = items.filter(
      (i) => !i.isHidden && i.warehouseStock < i.minShelfThreshold
    ).length;
    const safeWarehouseCount = items.filter(
      (i) => !i.isHidden && i.warehouseStock >= i.minShelfThreshold
    ).length;
    const pendingRequestsCount = requests.filter(
      (r) => r.status === "pending"
    ).length;
    const medicineCount = items.filter((i) => i.itemType === "medicine").length;
    const vaccineCount = items.filter((i) => i.itemType === "vaccine").length;
    return {
      inStockTypes,
      totalTypes: items.length,
      totalWarehouseUnits,
      totalUsedByMe,
      usedTypesByMe,
      lowWarehouseCount,
      safeWarehouseCount,
      pendingRequestsCount,
      medicineCount,
      vaccineCount,
    };
  }, [items, requests]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((it) => {
        if (categoryFilter !== "all" && it.itemType !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          it.name.toLowerCase().includes(q) ||
          it.activeIngredient.toLowerCase().includes(q) ||
          it.id.toLowerCase().includes(q)
        );
      })
      .filter((it) => {
        if (warehouseFilter === "my_used") {
          return (it.usedByDoctorCount ?? 0) > 0;
        }
        if (warehouseFilter === "low") {
          return !it.isHidden && it.warehouseStock < it.minShelfThreshold;
        }
        if (warehouseFilter === "safe") {
          return !it.isHidden && it.warehouseStock >= it.minShelfThreshold;
        }
        return true;
      });
  }, [items, search, categoryFilter, warehouseFilter]);

  const selectedItem = useMemo(
    () => items.find((i) => i.shopProductId === selectedProductId) || items[0],
    [items, selectedProductId]
  );

  const activeDoctorAppointments = useMemo(
    () =>
      store.appointments.filter(
        (a) =>
          a.status === "in_progress" ||
          a.status === "upcoming" ||
          a.status === "completed"
      ),
    [store.appointments]
  );

  const openRequestModal = (
    type: "add" | "discontinue",
    item?: MedicineBoxItem,
    proposeNew = false
  ) => {
    setReqType(type);
    setIsNewProposal(type === "add" && proposeNew);
    setReason("");
    if (item) {
      setSelectedProductId(item.shopProductId);
      setQuantity(type === "add" ? 10 : 1);
    } else if (items.length > 0) {
      setSelectedProductId(items[0].shopProductId);
      setQuantity(type === "add" ? 10 : 1);
    }
    setModalOpen(true);
  };

  const handleSwitchReqType = (nextType: "add" | "discontinue") => {
    setReqType(nextType);
    setIsNewProposal(false);
    setQuantity(nextType === "add" ? 10 : 1);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      toast.error("Vui lòng nhập lý do gửi Quản lý tối thiểu 5 ký tự.");
      return;
    }

    const targetItem = !isNewProposal ? selectedItem : undefined;
    if (!isNewProposal && !targetItem) {
      toast.error("Vui lòng chọn mặt hàng trong kho chung.");
      return;
    }
    if (isNewProposal && reqType === "add" && customName.trim().length < 2) {
      toast.error("Vui lòng nhập tên thuốc / vắc-xin mới đề xuất.");
      return;
    }

    setSubmitting(true);
    try {
      if (reqType === "discontinue") {
        await createDoctorProposalApi({
          proposalType: "DISCONTINUE",
          productId: Number(targetItem!.shopProductId),
          proposedQuantity: null,
          reason: trimmedReason,
        });
        toast.success(
          "Đã gửi đề xuất ngừng kinh doanh thuốc khỏi Shop tới Quản lý duyệt!"
        );
      } else if (isNewProposal) {
        const displayName = customIngredient.trim()
          ? `${customName.trim()} (${customIngredient.trim()})`
          : customName.trim();
        const typeTag = customItemType === "vaccine" ? "Vắc-xin" : "Thuốc";
        await createDoctorProposalApi({
          proposalType: "NEW_DRUG",
          productId: null,
          proposedProductName: displayName,
          proposedQuantity: Math.max(1, Math.trunc(quantity)),
          reason: `[${typeTag} · ĐVT: ${customUnit.trim() || "đơn vị"}] ${trimmedReason}`,
        });
        toast.success("Đã gửi đề xuất thuốc / vắc-xin mới tới Quản lý duyệt!");
      } else {
        await createDoctorProposalApi({
          proposalType: "RESTOCK",
          productId: Number(targetItem!.shopProductId),
          proposedQuantity: Math.max(1, Math.trunc(quantity)),
          reason: trimmedReason,
        });
        toast.success(
          "Đã gửi yêu cầu bổ sung kho tới Quản lý — khi được duyệt sẽ tự động cộng vào Gợi ý nhập hàng!"
        );
      }

      setModalOpen(false);
      setCustomName("");
      setCustomIngredient("");
      setReason("");
      await loadWarehouseData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể gửi yêu cầu tới máy chủ."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async (reqId: string) => {
    try {
      await cancelDoctorProposalApi(reqId);
      toast.success("Đã hủy yêu cầu đang chờ duyệt.");
      await loadWarehouseData();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Chỉ có thể hủy yêu cầu của chính bạn khi đang chờ duyệt."
      );
    }
  };

  const handleOpenUsage = (item: MedicineBoxItem) => {
    setUsageTarget(item);
    setUsageQty(1);
    setUsageRefCode(activeDoctorAppointments[0]?.code || "");
    setUsageNote("");
  };

  const handleConfirmUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usageTarget || submitting) return;

    const codeTrim = usageRefCode.trim();
    if (!codeTrim) {
      toast.error(
        "Vui lòng chọn mã lịch hẹn / ca khám được phân công để ghi nhận xuất dùng!"
      );
      return;
    }

    const matchedAppt = store.appointments.find(
      (a) =>
        a.code.toLowerCase() === codeTrim.toLowerCase() || a.id === codeTrim
    );
    if (!matchedAppt) {
      toast.error(
        "Không tìm thấy ca khám khớp với mã đã nhập trong lịch phân công của bạn. Hãy bấm chọn nhanh ca khám bên dưới!"
      );
      return;
    }

    const qty = Math.trunc(usageQty);
    setSubmitting(true);
    try {
      await consumeClinicalSuppliesApi(matchedAppt.id, [
        {
          productId: Number(usageTarget.shopProductId),
          quantity: qty,
          note: usageNote.trim() || `Xuất dùng ca ${matchedAppt.code}`,
        },
      ]);
      const nextStock = Math.max(0, usageTarget.warehouseStock - qty);
      toast.success(
        `Đã ghi nhận xuất dùng ${qty} ${usageTarget.unit} ${usageTarget.name} cho ca ${matchedAppt.code}. Tồn kho chung còn ${nextStock} ${usageTarget.unit}.`
      );
      setUsageTarget(null);
      setUsageRefCode("");
      setUsageNote("");
      await loadWarehouseData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể ghi nhận xuất dùng thuốc."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportOutOfStock = async () => {
    if (!usageTarget || submitting) return;
    const requested = Math.max(1, Math.trunc(usageQty));
    const suggestedTopUp = Math.max(
      10,
      requested - usageTarget.warehouseStock + usageTarget.minShelfThreshold
    );
    const refPart = usageRefCode.trim()
      ? ` phục vụ ca khám ${usageRefCode.trim()}`
      : "";

    setSubmitting(true);
    try {
      await createDoctorProposalApi({
        proposalType: "RESTOCK",
        productId: Number(usageTarget.shopProductId),
        proposedQuantity: suggestedTopUp,
        reason: `Cảnh báo thiếu thuốc tại phòng khám${refPart}: cần ${requested} ${usageTarget.unit}, tồn kho chung chỉ còn ${usageTarget.warehouseStock} ${usageTarget.unit}. Đề nghị Quản lý nhập bổ sung gấp.`,
      });
      toast.success(
        `Đã chặn xuất âm & gửi đề xuất bổ sung gấp "${usageTarget.name}" tới Quản lý nghiệp vụ!`
      );
      setUsageTarget(null);
      setUsageRefCode("");
      setUsageNote("");
      await loadWarehouseData();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể gửi cảnh báo thiếu thuốc cho Quản lý."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <VetRouteGuard>
      <div className="space-y-6 pb-10">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-extrabold font-heading text-zinc-900 dark:text-foreground flex items-center gap-2.5">
                <BriefcaseMedical className="w-6 h-6 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                Kho Thuốc Chung &amp; Sổ Xuất Dùng ({profile.fullName})
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#6B1F2E]/10 text-[#6B1F2E] dark:bg-[#FF7F6B]/20 dark:text-[#FF7F6B]">
                Đồng bộ SQL trực tiếp • Kết nối Gợi ý nhập hàng
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              Mọi thuốc và vắc-xin nằm trong một kho chung duy nhất (bỏ kệ riêng
              bác sĩ). Mỗi lượt xuất dùng và đề xuất bổ sung thuốc (RESTOCK) được
              ghi trực tiếp vào SQL để tính Tốc độ tiêu thụ &amp; Gợi ý nhập hàng cho Quản lý.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadWarehouseData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-zinc-200 dark:border-border bg-white dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted text-zinc-700 dark:text-foreground cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={() => openRequestModal("add", undefined, true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#6B1F2E] hover:bg-[#521723] text-white cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4 text-[#FF7F6B]" />
              <span>Yêu cầu bổ sung kho / Đề xuất thuốc mới</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadWarehouseData()}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer self-start sm:self-auto"
            >
              Thử lại
            </button>
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="p-12 rounded-3xl border border-zinc-200/80 dark:border-border bg-white/80 dark:bg-card/80 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#6B1F2E]" />
            <span>Đang đồng bộ danh mục kho thuốc chung từ SQL Server...</span>
          </div>
        ) : (
          <>
            <MedicineWarehouseStats doctorName={profile.fullName} stats={stats} />

            <MedicineWarehouseTable
              items={items}
              filteredItems={filteredItems}
              search={search}
              onChangeSearch={setSearch}
              categoryFilter={categoryFilter}
              onChangeCategoryFilter={setCategoryFilter}
              warehouseFilter={warehouseFilter}
              onChangeWarehouseFilter={setWarehouseFilter}
              counts={stats}
              onOpenUsage={handleOpenUsage}
              onOpenRequest={(type, it) => openRequestModal(type, it)}
            />

            <MedicineRequestHistoryCard
              expertId={profile.id}
              requests={requests}
              onCancelRequest={(id) => void handleCancelRequest(id)}
            />

            <MedicineUsageLedgerCard doctorName={profile.fullName} logs={logs} />
          </>
        )}

        <MedicineUsageModal
          usageTarget={usageTarget}
          usageQty={usageQty}
          onChangeQty={setUsageQty}
          usageRefCode={usageRefCode}
          onChangeRefCode={setUsageRefCode}
          usageNote={usageNote}
          onChangeNote={setUsageNote}
          activeAppointments={activeDoctorAppointments}
          allPets={allPets}
          onClose={() => setUsageTarget(null)}
          onConfirm={(e) => void handleConfirmUsage(e)}
          onReportOutOfStock={() => void handleReportOutOfStock()}
        />

        <MedicineRequestModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          reqType={reqType}
          onSwitchReqType={handleSwitchReqType}
          isNewProposal={isNewProposal}
          onChangeIsNewProposal={setIsNewProposal}
          customItemType={customItemType}
          onChangeCustomItemType={setCustomItemType}
          customName={customName}
          onChangeCustomName={setCustomName}
          customIngredient={customIngredient}
          onChangeCustomIngredient={setCustomIngredient}
          customUnit={customUnit}
          onChangeCustomUnit={setCustomUnit}
          items={items}
          selectedProductId={selectedProductId}
          onChangeSelectedProductId={setSelectedProductId}
          selectedItem={selectedItem}
          quantity={quantity}
          onChangeQuantity={setQuantity}
          reason={reason}
          onChangeReason={setReason}
          onSubmit={(e) => void handleSubmitRequest(e)}
        />
      </div>
    </VetRouteGuard>
  );
}
