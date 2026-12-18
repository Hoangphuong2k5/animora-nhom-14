"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  Eye,
  Image as ImageIcon,
  Percent,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  ALLOWED_PET_SPECIES,
  ALLOWED_WEIGHT_TIERS_BY_SPECIES,
  type AllowedPetSpecies,
  buildClonedServiceDraft,
  buildServiceSlug,
  canManageServicePricing,
  evaluateServiceDeactivateGuard,
  evaluateServiceDeleteGuard,
  getSpeciesPriceDisplayRange,
  isWeightTierAllowedForSpecies,
  previewBulkPriceAdjustment,
  resolveServiceCounterPaymentMode,
  resolveServiceOnlinePaymentMode,
  SERVICE_PRICING_SYNC_EVENT,
  SPECIES_WEIGHT_TIER_LABELS,
  type ServiceCatalogConfigItem,
  type ServiceCounterPaymentMode,
  type ServiceOnlinePaymentMode,
  type ServicePricingPortalMode,
  type SpeciesFixedPrices,
  type SpeciesWeightMatrix,
  validateServiceCatalogInput,
  WEIGHT_TIER_IDS,
  WEIGHT_TIER_LABELS,
} from "@/sync/servicePricingSync";
import {
  bulkAdjustServicePricesApi,
  createAdminServiceApi,
  deleteAdminServiceApi,
  fetchAllServicesRawApi,
  fetchWeightTiers,
  updateAdminServiceApi,
  updateAdminServiceStatusApi,
  type AdminServicePriceInput,
  type BackendServiceDTO,
  type SpeciesCode,
  type WeightTierDTO,
} from "@/services/animora/serviceApi";
import { resolveServiceImage } from "@/data/servicesData";
import {
  fetchManagerBookingsApi,
  type ManagerBookingRow,
} from "@/services/animora/managerApi";
import type { Booking, BookingStatus } from "@/types";
import { useLiveClinicSettings } from "@/hooks/portal/useLiveClinicSettings";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function formatVnd(amount: number): string {
  return `${Math.round(amount || 0).toLocaleString("vi-VN")}₫`;
}

function mapSqlBookingStatusToUi(status: string): BookingStatus {
  switch (String(status || "").toUpperCase()) {
    case "HOLDING":
    case "PENDING_PAYMENT":
      return "Giữ chỗ";
    case "NEEDS_REASSIGNMENT":
      return "Cần điều phối";
    case "CONFIRMED":
      return "Đã xác nhận";
    case "CHECKED_IN":
      return "Đã đến";
    case "IN_PROGRESS":
      return "Đang làm";
    case "COMPLETED":
      return "Hoàn thành";
    case "CANCELLED":
    case "EXPIRED":
    case "HOLD_EXPIRED":
      return "Đã hủy";
    case "NO_SHOW":
      return "Không đến";
    default:
      return "Mới";
  }
}

function mapManagerBookingToGuardBooking(row: ManagerBookingRow): Booking {
  const serviceName = String(row.service_name || "").trim();
  return {
    id: String(row.appointment_id),
    code: row.appointment_code || String(row.appointment_id),
    service: serviceName,
    serviceSlug: serviceName ? buildServiceSlug(serviceName) : undefined,
    petType: row.species_name || row.species_code || "Chó",
    petName: row.pet_name || undefined,
    date: String(row.scheduled_date || "").slice(0, 10),
    startTime: row.start_time ? String(row.start_time).slice(0, 5) : undefined,
    endTime: row.end_time ? String(row.end_time).slice(0, 5) : undefined,
    fullName: row.customer_name || "Khách hàng",
    phone: row.customer_phone || "",
    status: mapSqlBookingStatusToUi(row.appointment_status),
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapBackendDtoToServiceConfig(dto: BackendServiceDTO): ServiceCatalogConfigItem {
  const id = String(dto.service_id ?? dto.id ?? "");
  const name = String(dto.service_name ?? dto.name ?? "Dịch vụ Animora");
  const isMedical = String(dto.service_kind || "").toUpperCase() === "MEDICAL";
  const category: "vet" | "spa" = isMedical ? "vet" : "spa";
  const prices = Array.isArray(dto.prices) ? dto.prices : [];
  const baseFallback = Number(dto.min_price ?? dto.price ?? 250000);

  const speciesMap: Record<"DOG" | "CAT" | "RABBIT" | "RODENT", AllowedPetSpecies> = {
    DOG: "Chó",
    CAT: "Mèo",
    RABBIT: "Thỏ",
    RODENT: "Chuột",
  };

  const fixedPrices: SpeciesFixedPrices = {
    Chó: baseFallback,
    Mèo: baseFallback,
    Thỏ: baseFallback,
    Chuột: baseFallback,
  };

  const weightMatrix: SpeciesWeightMatrix = {
    Chó: { under_5: baseFallback, "5_to_10": baseFallback, "10_to_20": baseFallback, over_20: baseFallback },
    Mèo: { under_5: baseFallback, "5_to_10": baseFallback, "10_to_20": baseFallback, over_20: baseFallback },
    Thỏ: { under_5: baseFallback, "5_to_10": baseFallback, "10_to_20": baseFallback, over_20: baseFallback },
    Chuột: { under_5: baseFallback, "5_to_10": baseFallback, "10_to_20": baseFallback, over_20: baseFallback },
  };

  for (const p of prices) {
    const sp = speciesMap[p.species_code as keyof typeof speciesMap];
    if (!sp) continue;
    const val = Number(p.price ?? baseFallback);
    if (!p.weight_tier_id) {
      fixedPrices[sp] = val;
      weightMatrix[sp] = { under_5: val, "5_to_10": val, "10_to_20": val, over_20: val };
    } else {
      const sort = Number(p.sort_order ?? 1);
      if (sort <= 1) {
        weightMatrix[sp].under_5 = val;
        fixedPrices[sp] = val;
      } else if (sort === 2) {
        weightMatrix[sp]["5_to_10"] = val;
      } else if (sort === 3) {
        weightMatrix[sp]["10_to_20"] = val;
      } else {
        weightMatrix[sp].over_20 = val;
      }
    }
  }

  const slug = dto.slug || buildServiceSlug(name) || `svc-${id}`;
  return {
    id,
    slug,
    name,
    category,
    thumbnailUrl:
      dto.thumbnail_url ??
      dto.thumbnailUrl ??
      dto.image ??
      resolveServiceImage({
        slug,
        serviceCode: dto.service_code,
        category,
      }),
    durationMinutes: Number(dto.duration_minutes ?? dto.duration_min ?? 45),
    weightBased: Boolean(dto.is_weight_based),
    paymentPolicy: dto.allow_postpay === false ? "prepaid" : "postpaid",
    onlinePaymentMode: dto.allow_postpay === false ? "prepaid_only" : "allow_both",
    counterPaymentMode: "flexible",
    active: dto.is_active !== false,
    speciesFixedPrices: fixedPrices,
    speciesWeightMatrix: weightMatrix,
    updatedAt: new Date().toISOString(),
    updatedBy: "AnimoraDB",
  };
}

const DEFAULT_FIXED: SpeciesFixedPrices = {
  Chó: 300000,
  Mèo: 270000,
  Thỏ: 240000,
  Chuột: 210000,
};

const DEFAULT_MATRIX: SpeciesWeightMatrix = {
  Chó: { under_5: 250000, "5_to_10": 320000, "10_to_20": 420000, over_20: 550000 },
  Mèo: { under_5: 220000, "5_to_10": 290000, "10_to_20": 370000, over_20: 480000 },
  Thỏ: { under_5: 200000, "5_to_10": 250000, "10_to_20": 320000, over_20: 400000 },
  Chuột: { under_5: 180000, "5_to_10": 180000, "10_to_20": 180000, over_20: 180000 },
};

export interface ServiceConfigTabProps {
  addSignal?: number;
  bulkAdjustSignal?: number;
  readOnly?: boolean;
  /** Ngữ cảnh cổng sử dụng để áp dụng guard RBAC 2 lớp, nhãn chỉ xem & chủ thể Audit Log. */
  portalMode?: ServicePricingPortalMode;
  /** Ẩn nút "+ Thêm dịch vụ" nội bộ khi trang cha (/admin/settings) đã cung cấp nút riêng. */
  hideInternalAddButton?: boolean;
  /** Tên người thao tác ghi nhận vào Audit Log khi ở chế độ cấu hình (mặc định: Quản trị viên (Admin)). */
  actorName?: string;
}

export function ServiceConfigTab({
  addSignal = 0,
  bulkAdjustSignal = 0,
  readOnly = false,
  portalMode,
  hideInternalAddButton = false,
  actorName,
}: ServiceConfigTabProps) {
  const effectiveMode: ServicePricingPortalMode =
    portalMode ?? (readOnly ? "readonly" : "admin");
  const managePermission = canManageServicePricing(effectiveMode);
  const isReadOnlyMode = Boolean(readOnly || !managePermission.allowed);
  void actorName;
  const showInternalAddButton = !isReadOnlyMode && !hideInternalAddButton;

  const { policies } = useLiveClinicSettings();

  const [services, setServices] = useState<ServiceCatalogConfigItem[]>([]);
  const [weightTiers, setWeightTiers] = useState<WeightTierDTO[]>([]);
  const [liveBookings, setLiveBookings] = useState<Booking[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "vet" | "spa">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<ServiceCatalogConfigItem | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Form states (Add / Edit / Clone)
  const [name, setName] = useState("");
  const [category, setCategory] = useState<"vet" | "spa">("vet");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [durationStr, setDurationStr] = useState("45");
  const [weightBased, setWeightBased] = useState(false);
  const [onlinePaymentMode, setOnlinePaymentMode] =
    useState<ServiceOnlinePaymentMode>("allow_both");
  const [counterPaymentMode, setCounterPaymentMode] =
    useState<ServiceCounterPaymentMode>("flexible");
  const [active, setActive] = useState(true);
  const [fixedPrices, setFixedPrices] = useState<SpeciesFixedPrices>(DEFAULT_FIXED);
  const [weightMatrix, setWeightMatrix] = useState<SpeciesWeightMatrix>(DEFAULT_MATRIX);
  const [changeReason, setChangeReason] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Toggle status modal (bắt buộc lý do >= 5 ký tự)
  const [toggleTarget, setToggleTarget] = useState<ServiceCatalogConfigItem | null>(null);
  const [toggleReason, setToggleReason] = useState("");
  const [toggleReasonError, setToggleReasonError] = useState("");
  const [toggleUpcomingCount, setToggleUpcomingCount] = useState(0);
  const [toggleUpcomingCodes, setToggleUpcomingCodes] = useState<string[]>([]);

  // Bulk % price adjustment modal
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkScope, setBulkScope] = useState<"all" | "vet" | "spa">("all");
  const [bulkPercentStr, setBulkPercentStr] = useState("10");
  const [bulkReason, setBulkReason] = useState("");
  const [bulkReasonError, setBulkReasonError] = useState("");

  const fieldRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const loadServices = useCallback(async () => {
    try {
      const [rows, tiers, bookingRows] = await Promise.all([
        fetchAllServicesRawApi({ includeInactive: true }),
        fetchWeightTiers().catch(() => [] as WeightTierDTO[]),
        fetchManagerBookingsApi().catch(() => [] as ManagerBookingRow[]),
      ]);
      setServices(rows.map(mapBackendDtoToServiceConfig));
      if (tiers.length > 0) setWeightTiers(tiers);
      setLiveBookings(bookingRows.map(mapManagerBookingToGuardBooking));
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể tải bảng giá dịch vụ từ máy chủ."
      );
    }
  }, []);

  const getSpeciesCode = (sp: AllowedPetSpecies): SpeciesCode => {
    if (sp === "Mèo") return "CAT";
    if (sp === "Thỏ") return "RABBIT";
    if (sp === "Chuột") return "RODENT";
    return "DOG";
  };

  const getTierLabelForSpecies = (
    sp: AllowedPetSpecies,
    tier: (typeof WEIGHT_TIER_IDS)[number]
  ): string => {
    const sortOrder = WEIGHT_TIER_IDS.indexOf(tier) + 1;
    const spCode = getSpeciesCode(sp);
    const liveTier = weightTiers.find(
      (t) => t.species_code === spCode && t.sort_order === sortOrder
    );
    return (
      liveTier?.tier_name ||
      SPECIES_WEIGHT_TIER_LABELS[sp]?.[tier] ||
      WEIGHT_TIER_LABELS[tier]
    );
  };

  const buildPricesPayload = (
    isWeighted: boolean,
    fixed: SpeciesFixedPrices,
    matrix: SpeciesWeightMatrix
  ): AdminServicePriceInput[] => {
    const list: AdminServicePriceInput[] = [];
    for (const sp of ALLOWED_PET_SPECIES) {
      const species_code = getSpeciesCode(sp);
      if (!isWeighted) {
        list.push({
          species_code,
          weight_tier_id: null,
          price: Number(fixed[sp] || 50000),
        });
      } else {
        const allowed = ALLOWED_WEIGHT_TIERS_BY_SPECIES[sp];
        for (const tier of allowed) {
          const sortOrder = WEIGHT_TIER_IDS.indexOf(tier) + 1;
          const liveTier = weightTiers.find(
            (t) => t.species_code === species_code && t.sort_order === sortOrder
          );
          list.push({
            species_code,
            weight_tier_id: liveTier?.weight_tier_id ?? null,
            sort_order: sortOrder,
            price: Number(matrix[sp][tier] || 50000),
          });
        }
      }
    }
    return list;
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadServices();
    });
    const onSync = () => {
      void loadServices();
    };
    window.addEventListener(SERVICE_PRICING_SYNC_EVENT, onSync);
    return () => {
      cancelled = true;
      window.removeEventListener(SERVICE_PRICING_SYNC_EVENT, onSync);
    };
  }, [loadServices]);

  const openAddModal = () => {
    if (isReadOnlyMode || !managePermission.allowed) return;
    setEditingItem(null);
    setName("");
    setCategory("vet");
    setThumbnailUrl(resolveServiceImage({ category: "vet" }));
    setDurationStr("45");
    setWeightBased(false);
    setOnlinePaymentMode("allow_both");
    setCounterPaymentMode("flexible");
    setActive(true);
    setFixedPrices({ ...DEFAULT_FIXED });
    setWeightMatrix({
      Chó: { ...DEFAULT_MATRIX.Chó },
      Mèo: { ...DEFAULT_MATRIX.Mèo },
      Thỏ: { ...DEFAULT_MATRIX.Thỏ },
      Chuột: { ...DEFAULT_MATRIX.Chuột },
    });
    setChangeReason("Thêm dịch vụ mới vào bảng giá hệ thống");
    setFormErrors({});
    setConfirmingDelete(false);
    setIsModalOpen(true);
  };

  const openCloneModal = (source: ServiceCatalogConfigItem) => {
    if (isReadOnlyMode || !managePermission.allowed) return;
    const draft = buildClonedServiceDraft(source, services);
    setEditingItem(null);
    setName(draft.name);
    setCategory(draft.category);
    setThumbnailUrl(
      source.thumbnailUrl || resolveServiceImage({ slug: source.slug, category: source.category })
    );
    setDurationStr(String(draft.durationMinutes));
    setWeightBased(draft.weightBased);
    setOnlinePaymentMode(resolveServiceOnlinePaymentMode(draft));
    setCounterPaymentMode(resolveServiceCounterPaymentMode(draft));
    setActive(true);
    setFixedPrices({ ...draft.speciesFixedPrices });
    setWeightMatrix({
      Chó: { ...draft.speciesWeightMatrix.Chó },
      Mèo: { ...draft.speciesWeightMatrix.Mèo },
      Thỏ: { ...draft.speciesWeightMatrix.Thỏ },
      Chuột: { ...draft.speciesWeightMatrix.Chuột },
    });
    setChangeReason(`Nhân bản cấu hình từ dịch vụ "${source.name}"`);
    setFormErrors({});
    setConfirmingDelete(false);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (addSignal <= 0 || isReadOnlyMode || !managePermission.allowed) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) openAddModal();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addSignal, isReadOnlyMode, managePermission.allowed]);

  useEffect(() => {
    if (bulkAdjustSignal <= 0 || isReadOnlyMode || !managePermission.allowed) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setBulkScope("all");
        setBulkPercentStr("10");
        setBulkReason("");
        setBulkReasonError("");
        setIsBulkOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [bulkAdjustSignal, isReadOnlyMode, managePermission.allowed]);

  const openEditModal = (item: ServiceCatalogConfigItem) => {
    if (isReadOnlyMode || !managePermission.allowed) return;
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setThumbnailUrl(
      item.thumbnailUrl || resolveServiceImage({ slug: item.slug, category: item.category })
    );
    setDurationStr(String(item.durationMinutes));
    setWeightBased(item.weightBased);
    setOnlinePaymentMode(resolveServiceOnlinePaymentMode(item));
    setCounterPaymentMode(resolveServiceCounterPaymentMode(item));
    setActive(item.active);
    setFixedPrices({ ...item.speciesFixedPrices });
    setWeightMatrix({
      Chó: { ...item.speciesWeightMatrix.Chó },
      Mèo: { ...item.speciesWeightMatrix.Mèo },
      Thỏ: { ...item.speciesWeightMatrix.Thỏ },
      Chuột: { ...item.speciesWeightMatrix.Chuột },
    });
    setChangeReason("");
    setFormErrors({});
    setConfirmingDelete(false);
    setIsModalOpen(true);
  };

  const deleteGuard = useMemo(() => {
    if (!editingItem || isReadOnlyMode) return null;
    return evaluateServiceDeleteGuard(editingItem, services, liveBookings);
  }, [editingItem, services, liveBookings, isReadOnlyMode]);

  const handleDeleteService = async () => {
    if (isReadOnlyMode || !managePermission.allowed || !editingItem) return;
    const guard = evaluateServiceDeleteGuard(editingItem, services, liveBookings);
    if (!guard.allowed) {
      toast.error(guard.reason || "Không thể xóa vật lý dịch vụ này.");
      return;
    }
    const cleanReason = changeReason.trim() || undefined;

    try {
      await deleteAdminServiceApi(editingItem.id, cleanReason);
      if (expandedId === editingItem.id) setExpandedId(null);
      setConfirmingDelete(false);
      setIsModalOpen(false);
      setEditingItem(null);
      window.dispatchEvent(new Event(SERVICE_PRICING_SYNC_EVENT));
      toast.success(`Đã xóa dịch vụ "${editingItem.name}"!`);
      await loadServices();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xóa dịch vụ.");
    }
  };

  const handleQuickPauseFromDeleteGuard = () => {
    if (!editingItem) return;
    setIsModalOpen(false);
    openToggleModal(editingItem);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyMode || !managePermission.allowed) return;
    const cleanName = name.trim();
    const duration = parseInt(durationStr, 10);

    const validation = validateServiceCatalogInput(
      {
        name: cleanName,
        durationMinutes: duration,
        weightBased,
        active,
        speciesFixedPrices: fixedPrices,
        speciesWeightMatrix: weightMatrix,
      },
      services,
      editingItem?.id
    );

    if (!validation.valid) {
      setFormErrors(validation.errors);
      if (validation.firstErrorField) {
        const el = fieldRefs.current[validation.firstErrorField];
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus();
      }
      toast.error(validation.firstErrorMessage || "Vui lòng kiểm tra lại bảng giá dịch vụ.");
      return;
    }

    if (changeReason.trim().length < 5) {
      setFormErrors({
        changeReason:
          "Vui lòng nhập lý do điều chỉnh bảng giá (tối thiểu 5 ký tự) để ghi Audit Log.",
      });
      fieldRefs.current.changeReason?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      fieldRefs.current.changeReason?.focus();
      toast.error("Bắt buộc nhập lý do tối thiểu 5 ký tự.");
      return;
    }

    const basePrice = weightBased ? weightMatrix.Chó.under_5 : fixedPrices.Chó;
    const pricesPayload = buildPricesPayload(weightBased, fixedPrices, weightMatrix);
    const payload = {
      name: cleanName,
      category: category === "vet" ? "Khám lâm sàng" : "Chăm sóc & Spa",
      service_kind: (category === "vet" ? "medical" : "care") as "medical" | "care",
      is_weight_based: weightBased,
      thumbnail_url: thumbnailUrl.trim() || null,
      price: basePrice,
      prices: pricesPayload,
      duration_min: duration,
      allow_postpay: onlinePaymentMode !== "prepaid_only",
      is_active: active,
      reason: changeReason.trim(),
    };

    try {
      if (editingItem) {
        await updateAdminServiceApi(editingItem.id, payload);
        toast.success("Đã cập nhật dịch vụ & bảng giá!");
      } else {
        await createAdminServiceApi(payload);
        toast.success("Đã thêm dịch vụ mới!");
      }
      window.dispatchEvent(new Event(SERVICE_PRICING_SYNC_EVENT));
      setFormErrors({});
      setIsModalOpen(false);
      await loadServices();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể lưu dịch vụ.");
    }
  };

  const openToggleModal = (item: ServiceCatalogConfigItem) => {
    if (isReadOnlyMode || !managePermission.allowed) return;
    const guard = evaluateServiceDeactivateGuard(item, services, liveBookings);
    if (!guard.allowed) {
      toast.error(guard.reason || "Không thể tạm ngưng dịch vụ cuối cùng.");
      return;
    }
    setToggleTarget(item);
    setToggleUpcomingCount(guard.upcomingBookingCount);
    setToggleUpcomingCodes(guard.upcomingBookingCodes);
    setToggleReason("");
    setToggleReasonError("");
  };

  const handleConfirmToggleActive = async () => {
    if (!toggleTarget) return;
    const clean = toggleReason.trim();
    if (clean.length < 5) {
      setToggleReasonError("Vui lòng nhập lý do bật/tắt dịch vụ (tối thiểu 5 ký tự).");
      return;
    }
    const nextActive = !toggleTarget.active;
    try {
      await updateAdminServiceStatusApi(toggleTarget.id, nextActive, clean);
      window.dispatchEvent(new Event(SERVICE_PRICING_SYNC_EVENT));
      toast.success(
        nextActive
          ? `Đã bật lại dịch vụ "${toggleTarget.name}".`
          : `Đã tạm ngưng "${toggleTarget.name}".`
      );
      setToggleTarget(null);
      await loadServices();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể đổi trạng thái dịch vụ.");
    }
  };

  const bulkPreview = useMemo(() => {
    const pct = parseFloat(bulkPercentStr);
    return previewBulkPriceAdjustment(services, bulkScope, pct);
  }, [services, bulkScope, bulkPercentStr]);

  const handleApplyBulkAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkPreview.valid) {
      toast.error(bulkPreview.error || "Mức điều chỉnh % chưa hợp lệ.");
      return;
    }
    const cleanReason = bulkReason.trim();
    if (cleanReason.length < 5) {
      setBulkReasonError(
        "Vui lòng nhập lý do điều chỉnh giá hàng loạt (tối thiểu 5 ký tự)."
      );
      return;
    }

    const pct = parseFloat(bulkPercentStr);
    try {
      const res = await bulkAdjustServicePricesApi({
        scope: bulkScope,
        percent: pct,
        reason: cleanReason,
      });
      window.dispatchEvent(new Event(SERVICE_PRICING_SYNC_EVENT));
      setIsBulkOpen(false);
      toast.success(
        `Đã điều chỉnh giá hàng loạt ${pct > 0 ? "+" : ""}${pct}% cho ${res.affectedServices} dịch vụ (${res.affectedPriceRows} dòng giá) trong 1 giao dịch SQL!`
      );
      await loadServices();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể điều chỉnh giá hàng loạt.");
    }
  };

  const visibleServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((s) => {
      if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
      if (statusFilter === "active" && !s.active) return false;
      if (statusFilter === "paused" && s.active) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q)
      );
    });
  }, [services, searchQuery, categoryFilter, statusFilter]);

  const { paginatedItems, currentPage, setCurrentPage, totalPages } =
    usePagination(visibleServices, 5);

  return (
    <div className="space-y-4">
      {/* Thanh tiêu đề & bộ lọc gọn 1 hàng */}
      <div className="p-4 sm:p-5 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B] shrink-0" />
                <span>Bảng Giá Dịch Vụ Theo Loài &amp; Hạng Cân</span>
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#6B1F2E]/10 dark:bg-[#FF7F6B]/15 text-[#6B1F2E] dark:text-[#FF7F6B] text-[10px] font-bold whitespace-nowrap">
                <Star className="w-3 h-3 fill-current" />
                Chọn đích danh: +{policies.preferredStaffSurchargePct}% / dòng
              </span>
              {isReadOnlyMode && (
                <span
                  title={managePermission.reason}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[10px] font-bold whitespace-nowrap"
                >
                  <Eye className="w-3 h-3 shrink-0" />
                  {effectiveMode === "manager"
                    ? "Chỉ xem · Cấu hình bởi Admin"
                    : "Chỉ xem (Tra cứu)"}
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500">
              {isReadOnlyMode
                ? "Tra cứu bảng giá đồng bộ realtime từ Cài đặt hệ thống (Admin) · Bảo toàn giá chụp đơn cũ · Bấm vào dòng dịch vụ để xem chi tiết từng hạng cân."
                : "Đồng bộ realtime sang Đặt lịch & Quầy Lễ tân · Bảo toàn giá chụp đơn cũ · Chặn xóa vật lý dịch vụ đã có lịch hẹn."}
            </p>
          </div>

          {showInternalAddButton && (
            <div className="flex flex-nowrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setBulkScope("all");
                  setBulkPercentStr("10");
                  setBulkReason("");
                  setBulkReasonError("");
                  setIsBulkOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 hover:bg-zinc-100 dark:bg-muted text-zinc-700 dark:text-foreground font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                <Percent className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                <span>Chỉnh giá %</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold text-xs cursor-pointer shadow-xs whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm dịch vụ</span>
              </button>
            </div>
          )}
        </div>

        {/* Bộ lọc 1 hàng: Tìm kiếm + Nhóm chuyên môn + Trạng thái */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 pt-1 border-t border-zinc-100 dark:border-border/60">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm tên dịch vụ hoặc mã slug..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-xs outline-none focus:ring-2 focus:ring-[#6B1F2E]/20"
              />
            </div>

            <Select
              value={categoryFilter}
              onValueChange={(v) => {
                if (v === "all" || v === "vet" || v === "spa") {
                  setCategoryFilter(v);
                  setCurrentPage(1);
                }
              }}
              items={{
                all: `Tất cả nhóm (${services.length})`,
                vet: "Thú y & Lâm sàng",
                spa: "Chăm sóc & Spa",
              }}
            >
              <SelectTrigger className="w-full sm:w-44 h-9! rounded-xl border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-xs font-semibold px-3">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  Tất cả nhóm ({services.length})
                </SelectItem>
                <SelectItem value="vet" className="text-xs">
                  Thú y &amp; Lâm sàng
                </SelectItem>
                <SelectItem value="spa" className="text-xs">
                  Chăm sóc &amp; Spa
                </SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                if (v === "all" || v === "active" || v === "paused") {
                  setStatusFilter(v);
                  setCurrentPage(1);
                }
              }}
              items={{
                all: "Mọi trạng thái",
                active: "Đang mở bán",
                paused: "Đang tạm ngưng",
              }}
            >
              <SelectTrigger className="w-full sm:w-40 h-9! rounded-xl border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-xs font-semibold px-3">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  Mọi trạng thái
                </SelectItem>
                <SelectItem value="active" className="text-xs">
                  Đang mở bán
                </SelectItem>
                <SelectItem value="paused" className="text-xs">
                  Đang tạm ngưng
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <span className="text-[11px] font-semibold text-zinc-500 whitespace-nowrap">
            Hiển thị <strong className="text-foreground">{visibleServices.length}</strong> / {services.length} dịch vụ
          </span>
        </div>
      </div>

      {/* Bảng danh mục dịch vụ (5 dòng/trang, mở rộng ma trận tại chỗ) */}
      <div className="rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm overflow-hidden">
        <div>
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-[#FBF6F7] dark:bg-muted/60 border-b border-zinc-200 dark:border-border">
              <TableRow className="hover:bg-transparent">
                <TableHead className="py-3 pl-3.5 pr-2 font-bold text-[11px] uppercase tracking-wider text-zinc-500">
                  Dịch vụ &amp; Thời lượng
                </TableHead>
                <TableHead className="py-3 px-2 font-bold text-[11px] uppercase tracking-wider text-zinc-500">
                  Cơ chế tính giá
                </TableHead>
                {ALLOWED_PET_SPECIES.map((sp) => (
                  <TableHead
                    key={sp}
                    className="py-3 px-2 text-center font-bold text-[11px] uppercase tracking-wider text-zinc-500 whitespace-nowrap"
                  >
                    {sp}
                  </TableHead>
                ))}
                <TableHead className="py-3 px-2 text-center font-bold text-[11px] uppercase tracking-wider text-zinc-500 whitespace-nowrap">
                  Trạng thái
                </TableHead>
                {!isReadOnlyMode && (
                  <TableHead className="py-3 pl-1.5 pr-3.5 text-right font-bold text-[11px] uppercase tracking-wider text-zinc-500 whitespace-nowrap">
                    Thao tác
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-100 dark:divide-border/60">
              {paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={isReadOnlyMode ? 7 : 8}
                    className="py-10 text-center text-xs text-zinc-500"
                  >
                    Không tìm thấy dịch vụ nào khớp bộ lọc hiện tại.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item) => {
                  const isExpanded = expandedId === item.id;
                  const onlineMode = resolveServiceOnlinePaymentMode(item);
                  const counterMode = resolveServiceCounterPaymentMode(item);
                  return (
                    <React.Fragment key={item.id}>
                      <TableRow
                        onClick={() =>
                          setExpandedId((prev) => (prev === item.id ? null : item.id))
                        }
                        className={`transition-colors cursor-pointer ${
                          isExpanded
                            ? "bg-[#6B1F2E]/5 dark:bg-[#FF7F6B]/8"
                            : "hover:bg-zinc-50/70 dark:hover:bg-muted/30"
                        }`}
                      >
                        <TableCell className="py-3.5 pl-3.5 pr-2">
                          <div className="flex items-start gap-1.5">
                            <span className="mt-0.5 text-zinc-400 shrink-0">
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </span>
                            <img
                              src={
                                item.thumbnailUrl ||
                                resolveServiceImage({ slug: item.slug, category: item.category })
                              }
                              alt={item.name}
                              className="w-12 h-8 rounded-lg object-cover border border-zinc-200 dark:border-border shrink-0 mt-0.5"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[13px] text-zinc-900 dark:text-foreground leading-snug">
                                {item.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-zinc-400">
                                <span
                                  className={`px-2 py-0.2 rounded-md font-bold ${
                                    item.category === "vet"
                                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                                      : "bg-pink-500/12 text-pink-600 dark:text-pink-400"
                                  }`}
                                >
                                  {item.category === "vet" ? "Thú y" : "Chăm sóc & Spa"}
                                </span>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                  <Clock className="w-3 h-3" />
                                  {item.durationMinutes} phút
                                </span>
                                {onlineMode === "prepaid_only" && (
                                  <span className="px-1.5 py-0.2 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 font-bold text-[10px] whitespace-nowrap">
                                    Online: Trả trước
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="py-3.5 px-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold whitespace-nowrap ${
                              item.weightBased
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                            }`}
                          >
                            {item.weightBased ? (
                              <>
                                <Scale className="w-3 h-3" />
                                Theo hạng cân
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3 h-3" />
                                Cố định theo loài
                              </>
                            )}
                          </span>
                        </TableCell>

                        {ALLOWED_PET_SPECIES.map((sp) => {
                          const { minPrice: minP, maxPrice: maxP } =
                            getSpeciesPriceDisplayRange(item, sp);
                          return (
                            <TableCell
                              key={sp}
                              className="py-3.5 px-2 text-center tabular-nums whitespace-nowrap"
                            >
                              {minP === maxP ? (
                                <span className="font-bold text-xs text-zinc-900 dark:text-foreground">
                                  {formatVnd(minP)}
                                </span>
                              ) : (
                                <div className="inline-flex flex-col items-center leading-tight">
                                  <span className="font-bold text-[11px] text-zinc-900 dark:text-foreground">
                                    {formatVnd(minP)}
                                  </span>
                                  <span className="font-bold text-[11px] text-[#6B1F2E] dark:text-[#FF7F6B]">
                                    – {formatVnd(maxP)}
                                  </span>
                                </div>
                              )}
                            </TableCell>
                          );
                        })}

                        <TableCell
                          className="py-3.5 px-2 text-center"
                          onClick={isReadOnlyMode ? undefined : (e) => e.stopPropagation()}
                        >
                          {isReadOnlyMode ? (
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                                item.active
                                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                                  : "bg-zinc-200/70 dark:bg-muted text-zinc-500 border-zinc-300 dark:border-border"
                              }`}
                            >
                              {item.active ? "Đang mở" : "Tạm ngưng"}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openToggleModal(item)}
                              title="Bấm để bật/tắt trạng thái (yêu cầu lý do Audit Log)"
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                                item.active
                                  ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/20"
                                  : "bg-zinc-200/70 dark:bg-muted text-zinc-500 border-zinc-300 dark:border-border hover:bg-zinc-300/70"
                              }`}
                            >
                              {item.active ? "Đang mở" : "Tạm ngưng"}
                            </button>
                          )}
                        </TableCell>

                        {!isReadOnlyMode && (
                          <TableCell
                            className="py-3.5 pl-1.5 pr-3.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openCloneModal(item)}
                                title="Nhân bản dịch vụ"
                                className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-[#222735] dark:hover:bg-[#2C3347] border border-zinc-200/80 dark:border-[#343C52] text-zinc-600 dark:text-muted-foreground cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-[#222735] dark:hover:bg-[#2C3347] border border-zinc-200/80 dark:border-[#343C52] font-bold text-[11px] text-zinc-700 dark:text-foreground cursor-pointer whitespace-nowrap"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Sửa</span>
                              </button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>

                      {/* Hàng mở rộng: Ma trận chi tiết hạng cân sinh học & cấu hình kênh */}
                      {isExpanded && (
                        <TableRow className="bg-zinc-50/70 dark:bg-muted/25 hover:bg-zinc-50/70 dark:hover:bg-muted/25">
                          <TableCell
                            colSpan={isReadOnlyMode ? 7 : 8}
                            className="py-3.5 px-4 sm:px-6"
                          >
                            <div className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-zinc-800 dark:text-foreground">
                                  Chi tiết bảng giá theo hạng cân — {item.name}
                                </span>
                                <div className="flex flex-wrap items-center gap-3 text-zinc-500">
                                  <span>
                                    Online:{" "}
                                    <strong className="text-foreground">
                                      {onlineMode === "prepaid_only"
                                        ? "Bắt buộc Trả trước (PayOS / CK)"
                                        : "Trả trước Online & Trả sau tại quầy"}
                                    </strong>
                                  </span>
                                  <span>
                                    Quầy LT:{" "}
                                    <strong className="text-foreground">
                                      {counterMode === "prepay_before_service"
                                        ? "Thu trước khi làm"
                                        : "Linh hoạt (Thu trước / Thu sau)"}
                                    </strong>
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                {ALLOWED_PET_SPECIES.map((sp) => {
                                  const allowedTiers =
                                    ALLOWED_WEIGHT_TIERS_BY_SPECIES[sp];
                                  return (
                                    <div
                                      key={sp}
                                      className="p-3 rounded-xl bg-zinc-50/80 dark:bg-muted/40 border border-zinc-200/60 dark:border-border/70 space-y-1.5"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="font-bold text-zinc-900 dark:text-foreground">
                                          {sp}
                                        </span>
                                        <span className="text-[10px] text-zinc-400">
                                          {item.weightBased
                                            ? `${allowedTiers.length} hạng cân`
                                            : "Đồng giá"}
                                        </span>
                                      </div>
                                      {item.weightBased ? (
                                        <div className="space-y-1 text-[11px] tabular-nums">
                                          {allowedTiers.map((tier) => (
                                            <div
                                              key={tier}
                                              className="flex items-center justify-between text-zinc-600 dark:text-muted-foreground"
                                            >
                                              <span>{getTierLabelForSpecies(sp, tier)}</span>
                                              <span className="font-bold text-zinc-900 dark:text-foreground">
                                                {formatVnd(item.speciesWeightMatrix[sp][tier])}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <div className="text-sm font-extrabold text-[#6B1F2E] dark:text-[#FF7F6B] tabular-nums pt-0.5">
                                          {formatVnd(item.speciesFixedPrices[sp])}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="px-4 py-3 border-t border-zinc-100 dark:border-border/60">
          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>

      {/* Modal 1: Thêm / Sửa / Nhân bản dịch vụ & Cấu hình Thanh toán theo kênh */}
      {!isReadOnlyMode && (
        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
          <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
            <DialogHeader className="pr-8">
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                {editingItem
                  ? `Cấu hình bảng giá: ${editingItem.name}`
                  : "Thêm dịch vụ mới (4 loài chuẩn)"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Áp dụng ngay cho đơn mới &amp; cân đo tại quầy; đơn đã đặt bảo toàn 100% giá chụp. Giá tối thiểu 50.000₫, hạng cân nặng hơn không thấp hơn hạng nhẹ hơn.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSave} className="space-y-4 text-xs mt-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-semibold text-zinc-500 block mb-1">
                    Tên dịch vụ *
                  </label>
                  <input
                    ref={(el) => {
                      fieldRefs.current.name = el;
                    }}
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formErrors.name) {
                        setFormErrors((prev) => {
                          const next = { ...prev };
                          delete next.name;
                          return next;
                        });
                      }
                    }}
                    placeholder="VD: Spa & Tắm thảo mộc"
                    className={`w-full h-10 rounded-xl bg-[#FBF6F7] dark:bg-muted border px-3 font-semibold ${
                      formErrors.name
                        ? "border-rose-500"
                        : "border-[#EAD6DA] dark:border-border"
                    }`}
                  />
                  {formErrors.name && (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                      {formErrors.name}
                    </p>
                  )}
                </div>
                <div>
                  <label className="font-semibold text-zinc-500 block mb-1">
                    Thời lượng (phút) *
                  </label>
                  <input
                    ref={(el) => {
                      fieldRefs.current.durationMinutes = el;
                    }}
                    type="number"
                    min={15}
                    max={240}
                    step={5}
                    value={durationStr}
                    onChange={(e) => setDurationStr(e.target.value)}
                    className={`w-full h-10 rounded-xl bg-[#FBF6F7] dark:bg-muted border px-3 tabular-nums font-bold ${
                      formErrors.durationMinutes
                        ? "border-rose-500"
                        : "border-[#EAD6DA] dark:border-border"
                    }`}
                  />
                  {formErrors.durationMinutes && (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                      {formErrors.durationMinutes}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-zinc-500 block mb-1">
                    Nhóm chuyên môn
                  </label>
                  <Select
                    value={category}
                    onValueChange={(v) => {
                      if (v === "vet" || v === "spa") setCategory(v);
                    }}
                    items={{
                      vet: "Thú y & Lâm sàng (BS)",
                      spa: "Chăm sóc & Spa (NVCS)",
                    }}
                  >
                    <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-semibold px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="vet">Thú y &amp; Lâm sàng (BS)</SelectItem>
                      <SelectItem value="spa">Chăm sóc &amp; Spa (NVCS)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="font-semibold text-zinc-500 block mb-1">
                    Trạng thái dịch vụ
                  </label>
                  <Select
                    value={active ? "active" : "paused"}
                    onValueChange={(v) => {
                      if (v === "active" || v === "paused") setActive(v === "active");
                    }}
                    items={{
                      active: "Đang mở bán",
                      paused: "Tạm ngưng",
                    }}
                  >
                    <SelectTrigger className="w-full h-10! rounded-xl bg-[#FBF6F7] dark:bg-muted border-[#EAD6DA] dark:border-border text-xs font-semibold px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Đang mở bán</SelectItem>
                      <SelectItem value="paused">Tạm ngưng</SelectItem>
                    </SelectContent>
                  </Select>
                  {formErrors.active && (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                      {formErrors.active}
                    </p>
                  )}
                </div>

                <div className="flex flex-col justify-end">
                  <button
                    type="button"
                    onClick={() => setWeightBased((prev) => !prev)}
                    className={`h-10 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      weightBased
                        ? "border-amber-600 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted text-zinc-600 dark:text-muted-foreground"
                    }`}
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>{weightBased ? "Theo hạng cân: BẬT" : "Cố định/loài"}</span>
                  </button>
                </div>
              </div>

              {/* Ảnh minh họa dịch vụ (hiển thị trên Trang chủ & /dich-vu) */}
              <div className="p-3.5 rounded-2xl bg-[#FBF6F7] dark:bg-muted/50 border border-[#EAD6DA] dark:border-border space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-semibold text-zinc-600 dark:text-muted-foreground inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                    <span>Ảnh minh họa dịch vụ (URL hoặc chọn nhanh mẫu)</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[128px_1fr] gap-3 items-start">
                  <div className="w-full sm:w-32 aspect-[16/9] rounded-xl overflow-hidden border border-zinc-200 dark:border-border bg-zinc-100 dark:bg-muted shrink-0">
                    <img
                      src={thumbnailUrl.trim() || resolveServiceImage({ category })}
                      alt="Xem trước ảnh dịch vụ"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-2 min-w-0">
                    <input
                      type="text"
                      value={thumbnailUrl}
                      onChange={(e) => setThumbnailUrl(e.target.value)}
                      placeholder="/assets/services/kham-tong-quat.jpg"
                      className="w-full h-9 rounded-xl bg-white dark:bg-card border border-[#EAD6DA] dark:border-border px-3 text-xs"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: "Khám TQ", url: "/assets/services/kham-tong-quat.jpg" },
                        { label: "Tiêm vắc-xin", url: "/assets/services/tiem-phong-vaccine.jpg" },
                        { label: "Tẩy giun", url: "/assets/services/tay-giun-dinh-ky.jpg" },
                        { label: "Siêu âm / XN", url: "/assets/services/sieu-am-xet-nghiem.jpg" },
                        { label: "Tắm VS", url: "/assets/services/tam-ve-sinh.jpg" },
                        { label: "Cắt tỉa", url: "/assets/services/cat-tia-tao-kieu.jpg" },
                        { label: "Spa thảo mộc", url: "/assets/services/spa-tam.jpg" },
                        { label: "Tai – móng", url: "/assets/services/ve-sinh-tai-mong.jpg" },
                      ].map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setThumbnailUrl(preset.url)}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer transition-colors ${
                            thumbnailUrl.trim() === preset.url
                              ? "border-[#6B1F2E] bg-[#6B1F2E]/10 text-[#6B1F2E] dark:border-[#FF7F6B] dark:bg-[#FF7F6B]/15 dark:text-[#FF7F6B]"
                              : "border-zinc-200 dark:border-border bg-white dark:bg-card text-zinc-600 dark:text-muted-foreground hover:bg-zinc-50 dark:hover:bg-muted"
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Thanh toán chi tiết theo từng kênh (Online vs Quầy) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-indigo-500/5 border border-indigo-500/20">
                <div>
                  <label className="font-semibold text-zinc-600 dark:text-muted-foreground block mb-1">
                    Thanh toán kênh Online (Web)
                  </label>
                  <Select
                    value={onlinePaymentMode}
                    onValueChange={(v) => {
                      if (v === "allow_both" || v === "prepaid_only") {
                        setOnlinePaymentMode(v);
                      }
                    }}
                    items={{
                      allow_both: "Trả trước Online & Trả sau tại quầy",
                      prepaid_only: "Bắt buộc Trả trước Online (PayOS / CK)",
                    }}
                  >
                    <SelectTrigger className="w-full h-9! rounded-xl bg-white dark:bg-card border-zinc-200 dark:border-border text-xs font-semibold px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="allow_both">
                        Trả trước Online &amp; Trả sau tại quầy
                      </SelectItem>
                      <SelectItem value="prepaid_only">
                        Bắt buộc Trả trước Online (PayOS / CK)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    Khách bị khóa Trả sau (2/2) luôn bắt buộc Trả trước Online.
                  </p>
                </div>

                <div>
                  <label className="font-semibold text-zinc-600 dark:text-muted-foreground block mb-1">
                    Thanh toán kênh Quầy Lễ tân
                  </label>
                  <Select
                    value={counterPaymentMode}
                    onValueChange={(v) => {
                      if (v === "flexible" || v === "prepay_before_service") {
                        setCounterPaymentMode(v);
                      }
                    }}
                    items={{
                      flexible: "Linh hoạt (Thu trước hoặc Thu sau)",
                      prepay_before_service: "Thu ngay trước khi làm",
                    }}
                  >
                    <SelectTrigger className="w-full h-9! rounded-xl bg-white dark:bg-card border-zinc-200 dark:border-border text-xs font-semibold px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="flexible">
                        Linh hoạt (Thu trước hoặc Thu sau)
                      </SelectItem>
                      <SelectItem value="prepay_before_service">
                        Thu ngay trước khi làm
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    Hỗ trợ Tiền mặt, Chuyển khoản và PayOS QR tại quầy.
                  </p>
                </div>
              </div>

              {/* Ma trận giá sinh học theo loài & hạng cân */}
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-muted/40 border border-zinc-200/70 dark:border-border space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-zinc-800 dark:text-foreground">
                    {weightBased
                      ? "Ma trận giá theo loài & hạng cân sinh học (VNĐ)"
                      : "Giá cố định theo từng loài (VNĐ)"}
                  </div>
                  {weightBased && (
                    <span className="text-[10px] text-zinc-400">
                      Ô có dấu — không áp dụng cho loài tương ứng
                    </span>
                  )}
                </div>

                {weightBased ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="text-zinc-500 border-b border-zinc-200 dark:border-border">
                          <th className="py-2 pr-2 text-left font-bold">Loài</th>
                          {WEIGHT_TIER_IDS.map((tier) => (
                            <th key={tier} className="py-2 px-1.5 text-right font-bold">
                              {WEIGHT_TIER_LABELS[tier]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200/60 dark:divide-border/50">
                        {ALLOWED_PET_SPECIES.map((sp: AllowedPetSpecies) => (
                          <tr key={sp}>
                            <td className="py-2.5 pr-2 whitespace-nowrap">
                              <span className="font-bold text-zinc-800 dark:text-foreground">
                                {sp}
                              </span>
                              <span className="ml-1.5 text-[10px] text-zinc-400">
                                ({ALLOWED_WEIGHT_TIERS_BY_SPECIES[sp].length} mức)
                              </span>
                            </td>
                            {WEIGHT_TIER_IDS.map((tier) => {
                              const allowed = isWeightTierAllowedForSpecies(sp, tier);
                              if (!allowed) {
                                return (
                                  <td
                                    key={tier}
                                    title={`Không áp dụng hạng cân ${WEIGHT_TIER_LABELS[tier]} cho loài ${sp}`}
                                    className="py-1.5 px-1 text-center text-zinc-400 dark:text-muted-foreground/50 select-none"
                                  >
                                    <div className="h-9 rounded-xl border border-dashed border-zinc-200/80 dark:border-border/50 bg-zinc-100/50 dark:bg-muted/25 flex items-center justify-center text-[11px]">
                                      —
                                    </div>
                                  </td>
                                );
                              }
                              const fieldKey = `matrix_${sp}_${tier}`;
                              const hasErr = Boolean(formErrors[fieldKey]);
                              return (
                                <td key={tier} className="py-1.5 px-1">
                                  <div className="text-[10px] text-zinc-400 text-right mb-0.5 truncate">
                                    {getTierLabelForSpecies(sp, tier)}
                                  </div>
                                  <div className="relative flex items-center">
                                    <input
                                      ref={(el) => {
                                        fieldRefs.current[fieldKey] = el;
                                      }}
                                      type="number"
                                      min={50000}
                                      step={10000}
                                      value={weightMatrix[sp][tier]}
                                      onChange={(e) => {
                                        const val = Math.max(
                                          0,
                                          parseInt(e.target.value, 10) || 0
                                        );
                                        setWeightMatrix((prev) => ({
                                          ...prev,
                                          [sp]: { ...prev[sp], [tier]: val },
                                        }));
                                        if (hasErr) {
                                          setFormErrors((prev) => {
                                            const next = { ...prev };
                                            delete next[fieldKey];
                                            return next;
                                          });
                                        }
                                      }}
                                      className={`w-full h-9 rounded-xl bg-white dark:bg-card border pl-2.5 pr-6 text-right tabular-nums font-bold text-xs focus:outline-none focus:ring-2 ${
                                        hasErr
                                          ? "border-rose-500 focus:ring-rose-500/30"
                                          : "border-zinc-200 dark:border-border focus:ring-[#6B1F2E]/30 dark:focus:ring-[#FF7F6B]/30"
                                      }`}
                                    />
                                    <span className="absolute right-2 text-[10px] text-zinc-400 pointer-events-none">
                                      ₫
                                    </span>
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {ALLOWED_PET_SPECIES.map((sp) => {
                      const fieldKey = `fixed_${sp}`;
                      const hasErr = Boolean(formErrors[fieldKey]);
                      return (
                        <div key={sp}>
                          <label className="text-[11px] font-semibold text-zinc-500 block mb-1">
                            {sp}
                          </label>
                          <div className="relative flex items-center">
                            <input
                              ref={(el) => {
                                fieldRefs.current[fieldKey] = el;
                              }}
                              type="number"
                              min={50000}
                              step={10000}
                              value={fixedPrices[sp]}
                              onChange={(e) => {
                                const val = Math.max(
                                  0,
                                  parseInt(e.target.value, 10) || 0
                                );
                                setFixedPrices((prev) => ({ ...prev, [sp]: val }));
                                if (hasErr) {
                                  setFormErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[fieldKey];
                                    return next;
                                  });
                                }
                              }}
                              className={`w-full h-9 rounded-xl bg-white dark:bg-card border pl-2.5 pr-6 text-right tabular-nums font-bold ${
                                hasErr
                                  ? "border-rose-500"
                                  : "border-zinc-200 dark:border-border"
                              }`}
                            />
                            <span className="absolute right-2 text-[10px] text-zinc-400 pointer-events-none">
                              ₫
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {Object.entries(formErrors)
                  .filter(([k]) => k.startsWith("matrix_") || k.startsWith("fixed_"))
                  .slice(0, 2)
                  .map(([k, msg]) => (
                    <p
                      key={k}
                      className="text-[11px] font-semibold text-rose-600 dark:text-rose-400"
                    >
                      {msg}
                    </p>
                  ))}
              </div>

              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Lý do điều chỉnh bảng giá (bắt buộc ≥ 5 ký tự để ghi Audit Log) *
                </label>
                <input
                  ref={(el) => {
                    fieldRefs.current.changeReason = el;
                  }}
                  type="text"
                  value={changeReason}
                  onChange={(e) => {
                    setChangeReason(e.target.value);
                    if (formErrors.changeReason) {
                      setFormErrors((prev) => {
                        const next = { ...prev };
                        delete next.changeReason;
                        return next;
                      });
                    }
                  }}
                  placeholder="VD: Cập nhật giá mùa cao điểm cuối năm theo phê duyệt Ban giám đốc..."
                  className={`w-full h-10 rounded-xl bg-[#FBF6F7] dark:bg-muted border px-3 ${
                    formErrors.changeReason
                      ? "border-rose-500"
                      : "border-[#EAD6DA] dark:border-border"
                  }`}
                />
                {formErrors.changeReason && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                    {formErrors.changeReason}
                  </p>
                )}
              </div>

              {/* Guard chặn xóa vật lý nếu dịch vụ có lịch hẹn */}
              {editingItem && deleteGuard && !deleteGuard.allowed && (
                <div className="p-3 rounded-2xl border border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px]">
                  <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{deleteGuard.reason}</span>
                  </div>
                  {deleteGuard.suggestPauseInstead && editingItem.active && (
                    <button
                      type="button"
                      onClick={handleQuickPauseFromDeleteGuard}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Chuyển Tạm ngưng
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                <div>
                  {editingItem &&
                    deleteGuard?.allowed &&
                    (confirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleDeleteService}
                          className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingDelete(false)}
                          className="px-2.5 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted font-bold cursor-pointer"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 font-bold cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa dịch vụ</span>
                      </button>
                    ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted font-bold cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold cursor-pointer shadow-sm"
                  >
                    Lưu thay đổi &amp; Đồng bộ
                  </button>
                </div>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Modal 2: Xác nhận Bật/Tắt trạng thái dịch vụ (bắt buộc lý do + cảnh báo ca sắp tới) */}
      {!isReadOnlyMode && (
        <Dialog
          open={Boolean(toggleTarget)}
          onOpenChange={(open) => {
            if (!open) setToggleTarget(null);
          }}
        >
          <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6">
            <DialogHeader className="pr-6">
              <DialogTitle className="text-base font-bold">
                {toggleTarget?.active
                  ? `Tạm ngưng dịch vụ "${toggleTarget.name}"?`
                  : `Mở bán lại dịch vụ "${toggleTarget?.name}"?`}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {toggleTarget?.active
                  ? "Dịch vụ sẽ bị ẩn khỏi luồng Đặt lịch Online và Tại quầy; các lịch hẹn đã đặt trước đó vẫn giữ nguyên và phục vụ bình thường."
                  : "Dịch vụ sẽ xuất hiện trở lại ngay trên trang Đặt lịch và Quầy Lễ tân."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 mt-2 text-xs">
              {toggleTarget?.active && toggleUpcomingCount > 0 && (
                <div className="p-3 rounded-xl border border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200">
                  <strong>Lưu ý:</strong> Hiện có{" "}
                  <strong>{toggleUpcomingCount} lịch hẹn đang hiệu lực</strong>{" "}
                  ({toggleUpcomingCodes.join(", ")}) sử dụng dịch vụ này. Các lịch đó vẫn giữ nguyên giá chụp &amp; thực hiện bình thường.
                </div>
              )}

              <div>
                <label className="font-semibold text-zinc-500 block mb-1">
                  Lý do thay đổi trạng thái (tối thiểu 5 ký tự) *
                </label>
                <input
                  type="text"
                  value={toggleReason}
                  onChange={(e) => {
                    setToggleReason(e.target.value);
                    setToggleReasonError("");
                  }}
                  placeholder="VD: Bảo trì thiết bị phòng khám / Mở lại dịch vụ theo lịch mới..."
                  className="w-full h-10 rounded-xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border px-3"
                />
                {toggleReasonError && (
                  <p className="text-rose-600 dark:text-rose-400 font-semibold mt-1">
                    {toggleReasonError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setToggleTarget(null)}
                  className="px-4 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmToggleActive}
                  className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold cursor-pointer"
                >
                  Xác nhận &amp; Ghi Audit Log
                </button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Modal 3: Điều chỉnh giá hàng loạt theo % (xem trước Trước -> Sau) */}
      {!isReadOnlyMode && (
        <Dialog open={isBulkOpen} onOpenChange={setIsBulkOpen}>
          <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto scrollbar-thin rounded-2xl bg-popover text-popover-foreground border border-border p-6">
            <DialogHeader className="pr-8">
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <Percent className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
                <span>Điều Chỉnh Giá Hàng Loạt Theo Tỷ Lệ (%)</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Tự động làm tròn bội số 10.000₫, giữ sàn tối thiểu 50.000₫ và bảo toàn 100% giá chụp cho mọi lịch hẹn đã đặt trước đó.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleApplyBulkAdjustment} className="space-y-4 mt-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-zinc-500 block mb-1">
                    Phạm vi áp dụng
                  </label>
                  <Select
                    value={bulkScope}
                    onValueChange={(v) => {
                      if (v === "all" || v === "vet" || v === "spa") setBulkScope(v);
                    }}
                    items={{
                      all: "Toàn bộ danh mục dịch vụ",
                      vet: "Chỉ nhóm Thú y & Lâm sàng",
                      spa: "Chỉ nhóm Chăm sóc & Spa",
                    }}
                  >
                    <SelectTrigger className="w-full h-10! rounded-xl bg-zinc-50 dark:bg-muted border-zinc-200 dark:border-border text-xs font-semibold px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Toàn bộ danh mục dịch vụ</SelectItem>
                      <SelectItem value="vet">Chỉ nhóm Thú y &amp; Lâm sàng</SelectItem>
                      <SelectItem value="spa">Chỉ nhóm Chăm sóc &amp; Spa</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="font-semibold text-zinc-500 block mb-1">
                    Mức thay đổi (-50% đến +100%) *
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      min={-50}
                      max={100}
                      step={5}
                      value={bulkPercentStr}
                      onChange={(e) => setBulkPercentStr(e.target.value)}
                      className="w-full h-10 rounded-xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border pl-3 pr-9 font-extrabold tabular-nums"
                    />
                    <span className="absolute right-3 font-bold text-zinc-400">%</span>
                  </div>
                </div>
              </div>

              {/* Xem trước Trước -> Sau */}
              <div className="rounded-2xl border border-border overflow-hidden">
                <div className="px-3.5 py-2 bg-muted/50 font-bold text-[11px] flex items-center justify-between">
                  <span>Xem trước biến động bảng giá ({bulkPreview.rows.length} dịch vụ)</span>
                  <span className="text-muted-foreground">Hiển thị mức giá khởi điểm Chó &amp; Mèo</span>
                </div>
                {bulkPreview.valid ? (
                  <div className="max-h-52 overflow-y-auto divide-y divide-border/60">
                    {bulkPreview.rows.map((row) => (
                      <div
                        key={row.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="font-bold text-foreground">{row.name}</div>
                        <div className="flex items-center gap-4 tabular-nums">
                          <span>
                            Chó: <span className="text-muted-foreground line-through">{formatVnd(row.dogBefore)}</span>{" "}
                            → <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">{formatVnd(row.dogAfter)}</strong>
                          </span>
                          <span>
                            Mèo: <span className="text-muted-foreground line-through">{formatVnd(row.catBefore)}</span>{" "}
                            → <strong className="text-[#6B1F2E] dark:text-[#FF7F6B]">{formatVnd(row.catAfter)}</strong>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 text-center text-rose-600 dark:text-rose-400 font-semibold">
                    {bulkPreview.error}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="font-semibold text-zinc-500 block">
                  Lý do điều chỉnh hàng loạt (tối thiểu 5 ký tự) *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Điều chỉnh theo chi phí vật tư y tế định kỳ",
                    "Cập nhật bảng giá mùa cao điểm / lễ Tết",
                    "Chương trình ưu đãi kích cầu dịch vụ",
                    "Cân đối mặt bằng giá thị trường khu vực",
                    "Đồng bộ cơ cấu giá gói Chăm sóc & Spa",
                  ].map((preset) => {
                    const isSelected = bulkReason.trim() === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setBulkReason(preset);
                          setBulkReasonError("");
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#6B1F2E]/10 border-[#6B1F2E]/40 text-[#6B1F2E] dark:bg-[#FF7F6B]/15 dark:border-[#FF7F6B]/45 dark:text-[#FF7F6B] font-semibold"
                            : "bg-zinc-50 dark:bg-muted/60 border-zinc-200 dark:border-border text-zinc-600 dark:text-muted-foreground hover:border-zinc-300 dark:hover:border-zinc-500 hover:text-foreground"
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={bulkReason}
                  onChange={(e) => {
                    setBulkReason(e.target.value);
                    setBulkReasonError("");
                  }}
                  placeholder="Chọn nhanh lý do phía trên hoặc nhập lý do cụ thể..."
                  className="w-full h-10 rounded-xl bg-zinc-50 dark:bg-muted border border-zinc-200 dark:border-border px-3"
                />
                {bulkReasonError && (
                  <p className="text-rose-600 dark:text-rose-400 font-semibold mt-1">
                    {bulkReasonError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setIsBulkOpen(false)}
                  className="px-4 py-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted font-bold cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={!bulkPreview.valid}
                  className="px-4 py-2 rounded-xl bg-[#6B1F2E] hover:bg-[#8C2B3E] text-white font-bold cursor-pointer disabled:opacity-45"
                >
                  Áp dụng &amp; Ghi Audit Log
                </button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
