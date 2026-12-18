"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  Loader2,
  MessageSquareWarning,
  Search,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateDdMmYyyy } from "@/utils/dateFormat";
import {
  moderateManagerReviewApi,
  type StaffServiceReviewRow,
} from "@/services/animora/managerApi";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { TablePagination, usePagination } from "@/components/ui/table-pagination";

interface ReviewModerationPanelProps {
  reviews: StaffServiceReviewRow[];
  readOnly?: boolean;
  onReload: () => Promise<void>;
}

type ModerationFilter = "reported" | "all" | "hidden";

function mapRoleLabel(role?: string | null): string {
  const code = String(role || "").toUpperCase();
  if (code === "BS") return "Bác sĩ thú y";
  if (code === "NVCS") return "NV Chăm sóc";
  if (code === "LT") return "Lễ tân";
  return "Chuyên viên";
}

export function ReviewModerationPanel({
  reviews,
  readOnly = false,
  onReload,
}: ReviewModerationPanelProps) {
  const [filter, setFilter] = useState<ModerationFilter>("reported");
  const [searchQuery, setSearchQuery] = useState("");
  const [mutatingId, setMutatingId] = useState<number | null>(null);
  const [hideTarget, setHideTarget] = useState<StaffServiceReviewRow | null>(null);
  const [moderationReason, setModerationReason] = useState("");

  const counts = useMemo(() => {
    const reported = reviews.filter((r) => Boolean(r.is_reported)).length;
    const reportedPending = reviews.filter(
      (r) =>
        Boolean(r.is_reported) &&
        String(r.review_status || "PUBLISHED").toUpperCase() !== "HIDDEN"
    ).length;
    const hidden = reviews.filter(
      (r) => String(r.review_status || "").toUpperCase() === "HIDDEN"
    ).length;
    return { total: reviews.length, reported, reportedPending, hidden };
  }, [reviews]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews
      .filter((r) => {
        const statusUpper = String(r.review_status || "PUBLISHED").toUpperCase();
        if (filter === "reported") return Boolean(r.is_reported);
        if (filter === "hidden") return statusUpper === "HIDDEN";
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          String(r.customer_name || "").toLowerCase().includes(q) ||
          String(r.staff_name || "").toLowerCase().includes(q) ||
          String(r.appointment_code || "").toLowerCase().includes(q) ||
          String(r.service_name || "").toLowerCase().includes(q) ||
          String(r.comment || "").toLowerCase().includes(q) ||
          String(r.report_reason || "").toLowerCase().includes(q)
        );
      });
  }, [reviews, filter, searchQuery]);

  const {
    currentPage,
    setCurrentPage,
    totalPages,
    paginatedItems,
  } = usePagination(filtered, 5);

  const handleModerate = async (
    review: StaffServiceReviewRow,
    nextStatus: "PUBLISHED" | "HIDDEN",
    reason?: string
  ) => {
    if (readOnly || mutatingId !== null) return;
    setMutatingId(review.review_id);
    try {
      await moderateManagerReviewApi(review.review_id, {
        reviewStatus: nextStatus,
        reviewType: "service",
        reason:
          reason?.trim() ||
          (nextStatus === "HIDDEN"
            ? "Quản lý ẩn đánh giá vi phạm quy định cộng đồng"
            : "Quản lý xác minh đánh giá hợp lệ và giữ hiển thị"),
      });
      toast.success(
        nextStatus === "HIDDEN"
          ? `Đã ẩn đánh giá #${review.review_id} khỏi trang công khai.`
          : `Đã giữ / khôi phục hiển thị đánh giá #${review.review_id}.`
      );
      setHideTarget(null);
      setModerationReason("");
      await onReload();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái kiểm duyệt."
      );
    } finally {
      setMutatingId(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 rounded-3xl border border-zinc-200/80 dark:border-border bg-white dark:bg-card shadow-sm space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-foreground flex items-center gap-2">
            <MessageSquareWarning className="w-5 h-5 text-[#6B1F2E] dark:text-[#FF7F6B]" />
            <span>
              {readOnly
                ? "Tra Cứu Kiểm Duyệt Đánh Giá Dịch Vụ"
                : "Kiểm Duyệt Đánh Giá Dịch Vụ & Báo Cáo Vi Phạm"}
            </span>
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            {readOnly
              ? "Xem toàn bộ đánh giá khách hàng gửi cho BS/NVCS, các đánh giá bị nhân sự báo cáo và kết quả kiểm duyệt (chỉ đọc)."
              : "Rà soát các đánh giá bị Bác sĩ / NV Chăm sóc báo cáo sai sự thật hoặc ngôn từ không phù hợp. Mọi quyết định Ẩn / Giữ hiển thị được ghi Audit Log."}
          </p>
        </div>

        {readOnly && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-muted text-zinc-600 dark:text-zinc-300 text-xs font-bold self-start lg:self-auto">
            <Eye className="w-3.5 h-3.5" />
            Chế độ chỉ xem (Admin)
          </span>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1 border-t border-zinc-100 dark:border-border/60">
        <div className="inline-flex flex-wrap items-center gap-1 bg-[#FBF6F7] dark:bg-muted/80 p-1 rounded-xl text-xs w-fit">
          {(
            [
              {
                id: "reported",
                label: `Bị báo cáo (${counts.reported})`,
              },
              {
                id: "all",
                label: `Tất cả đánh giá (${counts.total})`,
              },
              {
                id: "hidden",
                label: `Đã ẩn (${counts.hidden})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilter(tab.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                filter === tab.id
                  ? "bg-[#6B1F2E] text-white dark:bg-primary dark:text-primary-foreground shadow-xs"
                  : "text-zinc-600 dark:text-muted-foreground hover:text-zinc-900 dark:hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Tìm mã lịch hẹn, khách hàng, nhân sự..."
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-zinc-200 dark:border-border bg-zinc-50 dark:bg-muted/50 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF7F6B]"
          />
        </div>
      </div>

      {/* Review List */}
      {paginatedItems.length === 0 ? (
        <div className="py-12 px-4 rounded-2xl border border-dashed border-zinc-200 dark:border-border text-center text-xs text-zinc-400">
          {filter === "reported"
            ? "Hiện không có đánh giá dịch vụ nào bị nhân sự báo cáo vi phạm."
            : "Không tìm thấy đánh giá dịch vụ phù hợp bộ lọc hiện tại."}
        </div>
      ) : (
        <div className="space-y-3">
          {paginatedItems.map((rev) => {
            const isHidden =
              String(rev.review_status || "PUBLISHED").toUpperCase() === "HIDDEN";
            const isReported = Boolean(rev.is_reported);
            const isBusy = mutatingId === rev.review_id;

            return (
              <div
                key={rev.review_id}
                className={`p-4 rounded-2xl border text-xs space-y-2.5 transition-colors ${
                  isReported && !isHidden
                    ? "border-amber-300/80 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/15"
                    : "border-zinc-200/80 dark:border-border bg-zinc-50/60 dark:bg-muted/30"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#6B1F2E] dark:text-[#FF7F6B]">
                        {rev.appointment_code || `DL-${rev.appointment_id}`}
                      </span>
                      <span className="font-bold text-zinc-900 dark:text-foreground">
                        {rev.customer_name || "Khách hàng Animora"}
                      </span>
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-extrabold text-[11px]">
                        <Star className="w-3 h-3 fill-amber-500" />
                        {rev.rating}/5
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isHidden
                            ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                            : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
                        }`}
                      >
                        {isHidden ? "Đã ẩn khỏi công khai" : "Đang hiển thị"}
                      </span>
                      {isReported && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                          <Flag className="w-3 h-3" />
                          Nhân sự đã báo cáo
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Nhân sự phụ trách:{" "}
                      <strong className="text-zinc-800 dark:text-foreground">
                        {rev.staff_name || `User #${rev.staff_user_id ?? "—"}`}
                      </strong>{" "}
                      ({mapRoleLabel(rev.staff_role)})
                      {rev.service_name ? ` · Dịch vụ: ${rev.service_name}` : ""}
                      {" · "}
                      Ngày đánh giá: {formatDateDdMmYyyy(String(rev.created_at || "").slice(0, 10))}
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isHidden ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setHideTarget(rev);
                              setModerationReason(
                                rev.report_reason
                                  ? `Xác nhận báo cáo vi phạm: ${rev.report_reason}`
                                  : ""
                              );
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>Ẩn đánh giá</span>
                          </button>
                          {isReported && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleModerate(rev, "PUBLISHED")}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Giữ hiển thị</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleModerate(rev, "PUBLISHED")}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                          <span>Khôi phục hiển thị</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="p-3 rounded-xl bg-white dark:bg-card border border-zinc-200/70 dark:border-border text-zinc-700 dark:text-foreground/90 leading-relaxed">
                  {rev.comment?.trim()
                    ? `“${rev.comment.trim()}”`
                    : "Khách hàng chỉ chấm điểm sao (không để lại bình luận)."}
                </p>

                {isReported && rev.report_reason && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-300 flex items-start gap-2 text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <div>
                      <span className="font-bold">Lý do nhân sự báo cáo: </span>
                      <span>{rev.report_reason}</span>
                    </div>
                  </div>
                )}

                {rev.moderated_at && (
                  <div className="text-[10px] text-zinc-400">
                    Đã kiểm duyệt lúc:{" "}
                    {formatDateDdMmYyyy(String(rev.moderated_at).slice(0, 10))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />

      {/* Confirm Hide Review Dialog */}
      <Dialog
        open={Boolean(hideTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setHideTarget(null);
            setModerationReason("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-popover text-popover-foreground border border-border p-6 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
              <EyeOff className="w-4 h-4" />
              Xác nhận Ẩn đánh giá dịch vụ
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Đánh giá sẽ bị ẩn khỏi trang chủ và hồ sơ nhân sự công khai (vẫn lưu lịch sử kiểm duyệt trong SQL Server).
            </DialogDescription>
          </DialogHeader>

          {hideTarget && (
            <div className="space-y-3 text-xs mt-1">
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-muted/50 border border-border space-y-1">
                <div className="font-bold text-foreground">
                  {hideTarget.customer_name || "Khách hàng"} · {hideTarget.rating}/5 sao
                </div>
                <p className="text-muted-foreground italic">
                  &ldquo;{hideTarget.comment || "(Không có bình luận)"}&rdquo;
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-foreground block">
                  Ghi chú kiểm duyệt (ghi Audit Log)
                </label>
                <Textarea
                  rows={3}
                  value={moderationReason}
                  onChange={(e) => setModerationReason(e.target.value)}
                  placeholder="Nhập lý do ẩn đánh giá (VD: Nội dung công kích cá nhân / sai sự thật đã đối chiếu hồ sơ)..."
                  className="w-full rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setHideTarget(null);
                    setModerationReason("");
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-muted cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={mutatingId !== null}
                  onClick={() =>
                    void handleModerate(hideTarget, "HIDDEN", moderationReason)
                  }
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white cursor-pointer"
                >
                  Xác nhận Ẩn đánh giá
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

