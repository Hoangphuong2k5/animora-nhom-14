"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  createPayosPaymentLinkApi,
  getPayosPaymentStatusApi,
  type PayosPaymentStatusResponse,
} from "@/services/animora/paymentApi";

export default function PaymentResultPage() {
  const [status, setStatus] = useState<
    "loading" | "success" | "pending" | "failed"
  >("loading");
  const [message, setMessage] = useState(
    "Đang đối soát trạng thái thanh toán VietQR từ PayOS..."
  );
  const [orderCodeDisplay, setOrderCodeDisplay] = useState<string>("");
  const [shopOrderCodeDisplay, setShopOrderCodeDisplay] = useState<string>("");
  const [shopOrderIdParam, setShopOrderIdParam] = useState<number | null>(null);
  const [bookingIdParam, setBookingIdParam] = useState<number | null>(null);
  const [bookingCodeParam, setBookingCodeParam] = useState<string>("");
  const [isRetryingPayos, setIsRetryingPayos] = useState<boolean>(false);
  const [isShopPayment, setIsShopPayment] = useState<boolean>(false);
  const [isPosPayment, setIsPosPayment] = useState<boolean>(false);
  const [payosInfo, setPayosInfo] = useState<PayosPaymentStatusResponse | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams();

    const orderCode = params.get("orderCode")?.trim() || "";
    const rawOrderId = Number(params.get("orderId") || "");
    const rawBookingId = Number(params.get("bookingId") || params.get("apt") || "");
    const paymentType = (params.get("type") || "").toLowerCase();
    const isShop =
      paymentType === "shop" || (Number.isInteger(rawOrderId) && rawOrderId > 0);
    const isPos = paymentType === "pos";
    const shopCode = params.get("shopCode")?.trim() || "";
    const bookingCode = params.get("bookingCode")?.trim() || "";
    const isCancelParam = params.get("cancel") === "true";
    const rawStatus = (params.get("status") || "").toUpperCase();

    queueMicrotask(() => {
      if (cancelled) return;
      setIsShopPayment(isShop);
      setIsPosPayment(isPos);
      if (orderCode) setOrderCodeDisplay(orderCode);
      if (shopCode) setShopOrderCodeDisplay(shopCode);
      if (Number.isInteger(rawOrderId) && rawOrderId > 0) setShopOrderIdParam(rawOrderId);
      if (Number.isInteger(rawBookingId) && rawBookingId > 0) setBookingIdParam(rawBookingId);
      if (bookingCode) setBookingCodeParam(bookingCode);
    });

    if (!orderCode) {
      queueMicrotask(() => {
        if (cancelled) return;
        if (isCancelParam || rawStatus === "CANCELLED") {
          setStatus("failed");
          setMessage(
            isShop
              ? "Bạn đã hủy phiên thanh toán PayOS VietQR cho đơn hàng."
              : "Bạn đã hủy phiên thanh toán PayOS VietQR."
          );
        } else {
          setStatus("failed");
          setMessage("Thiếu mã giao dịch PayOS (orderCode) để đối soát.");
        }
      });
      return () => {
        cancelled = true;
      };
    }

    getPayosPaymentStatusApi(orderCode)
      .then((info) => {
        if (cancelled) return;
        setPayosInfo(info);
        const normalized = String(info?.status || "").toUpperCase();
        if (normalized === "PAID") {
          setStatus("success");
          setMessage(
            isShop
              ? "Thanh toán PayOS VietQR thành công và đã cập nhật trạng thái đơn hàng."
              : "Thanh toán PayOS VietQR thành công và đã đồng bộ trạng thái lịch hẹn."
          );
        } else if (normalized === "PENDING" || normalized === "PROCESSING") {
          setStatus("pending");
          setMessage(
            "Giao dịch PayOS đang chờ xác nhận biến động số dư. Vui lòng kiểm tra lại sau giây lát."
          );
        } else {
          setStatus("failed");
          setMessage(
            isShop
              ? "Giao dịch thanh toán PayOS cho đơn hàng đã bị hủy hoặc chưa hoàn tất."
              : "Giao dịch thanh toán PayOS đã bị hủy hoặc hết thời gian giữ chỗ."
          );
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (isCancelParam || rawStatus === "CANCELLED") {
          setStatus("failed");
          setMessage("Giao dịch thanh toán PayOS đã bị hủy.");
        } else {
          setStatus("pending");
          setMessage(
            isShop
              ? "Chưa thể kết nối máy chủ đối soát PayOS ngay lúc này. Vui lòng kiểm tra lại trong Đơn hàng của tôi."
              : "Chưa thể kết nối máy chủ đối soát PayOS ngay lúc này. Vui lòng kiểm tra lại trong Lịch hẹn của tôi."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const canRetryPayos =
    status === "failed" &&
    ((isShopPayment && Boolean(shopOrderIdParam)) ||
      (!isShopPayment && Boolean(bookingIdParam)));

  const handleRetryPayos = async () => {
    if (isRetryingPayos || !canRetryPayos) return;
    setIsRetryingPayos(true);
    try {
      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : "http://localhost:3000";
      const res =
        isShopPayment && shopOrderIdParam
          ? await createPayosPaymentLinkApi({
              shop_order_id: shopOrderIdParam,
              return_url: `${origin}/payment-result?provider=payos&type=shop&orderId=${shopOrderIdParam}&shopCode=${encodeURIComponent(shopOrderCodeDisplay)}`,
              cancel_url: `${origin}/payment-result?provider=payos&type=shop&cancel=true&orderId=${shopOrderIdParam}&shopCode=${encodeURIComponent(shopOrderCodeDisplay)}`,
            })
          : await createPayosPaymentLinkApi({
              appointment_id: bookingIdParam!,
              return_url: `${origin}/payment-result?provider=payos&type=booking&bookingId=${bookingIdParam}&bookingCode=${encodeURIComponent(bookingCodeParam)}`,
              cancel_url: `${origin}/payment-result?provider=payos&type=booking&cancel=true&bookingId=${bookingIdParam}&bookingCode=${encodeURIComponent(bookingCodeParam)}`,
            });
      const url = res?.checkoutUrl || res?.checkout_url;
      if (url && typeof window !== "undefined") {
        window.location.assign(url);
        return;
      }
      toast.error("Chưa nhận được liên kết thanh toán PayOS. Vui lòng thử lại.");
      setIsRetryingPayos(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể mở lại cổng thanh toán PayOS lúc này."
      );
      setIsRetryingPayos(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-(--bg) text-(--text)">
      <div
        className="w-full max-w-md rounded-3xl border p-8 text-center space-y-5"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow)",
        }}
      >
        <div className="flex justify-center">
          {status === "loading" && (
            <Loader2 className="w-12 h-12 animate-spin text-[#FF7F6B]" />
          )}
          {status === "success" && (
            <CheckCircle2 className="w-12 h-12 text-emerald-600" />
          )}
          {status === "pending" && (
            <AlertTriangle className="w-12 h-12 text-amber-500" />
          )}
          {status === "failed" && <XCircle className="w-12 h-12 text-rose-600" />}
        </div>

        <h1
          className="font-heading text-2xl font-extrabold"
          style={{ color: "var(--primary)" }}
        >
          {status === "loading"
            ? "Đang kiểm tra thanh toán PayOS"
            : status === "success"
            ? "Thanh toán PayOS thành công"
            : status === "pending"
            ? "Đang chờ xác nhận PayOS"
            : "Thanh toán chưa hoàn tất"}
        </h1>

        <p
          className="text-sm font-medium"
          style={{ color: "var(--text-muted)" }}
        >
          {message}
        </p>

        {(payosInfo || orderCodeDisplay) && (
          <div
            className="rounded-2xl border p-4 text-left text-xs space-y-1.5"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--border)",
            }}
          >
            {shopOrderCodeDisplay && (
              <div className="flex justify-between">
                <span style={{ color: "var(--text-muted)" }}>Mã đơn hàng:</span>
                <span className="font-bold font-mono">{shopOrderCodeDisplay}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span style={{ color: "var(--text-muted)" }}>Mã giao dịch PayOS:</span>
              <span className="font-bold font-mono">
                {payosInfo?.orderCode || orderCodeDisplay}
              </span>
            </div>
            {typeof payosInfo?.amount === "number" && (
              <div className="flex justify-between">
                <span style={{ color: "var(--text-muted)" }}>Số tiền:</span>
                <span className="font-bold tabular-nums">
                  {Number(payosInfo.amount || 0).toLocaleString("vi-VN")}đ
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span style={{ color: "var(--text-muted)" }}>Trạng thái:</span>
              <span className="font-bold">
                {payosInfo?.status ||
                  (status === "success"
                    ? "PAID"
                    : status === "pending"
                    ? "PENDING"
                    : "CANCELLED")}
              </span>
            </div>
          </div>
        )}

        {canRetryPayos && (
          <button
            type="button"
            disabled={isRetryingPayos}
            onClick={handleRetryPayos}
            className="btn-primary w-full min-h-[46px] inline-flex items-center justify-center gap-2 text-sm font-extrabold cursor-pointer disabled:opacity-60"
          >
            {isRetryingPayos ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ExternalLink className="w-4 h-4" />
            )}
            <span>
              {isRetryingPayos
                ? "Đang chuyển sang PayOS..."
                : "Thanh toán lại qua PayOS"}
            </span>
          </button>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          {isShopPayment ? (
            <>
              <Link
                href="/don-hang"
                prefetch={false}
                className={`${canRetryPayos ? "btn-secondary" : "btn-primary"} flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-bold`}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Xem đơn hàng</span>
              </Link>
              <Link
                href="/cua-hang"
                prefetch={false}
                className="btn-secondary flex-1 min-h-[44px] inline-flex items-center justify-center text-sm font-bold"
              >
                Tiếp tục mua sắm
              </Link>
            </>
          ) : isPosPayment ? (
            <Link
              href="/receptionist"
              prefetch={false}
              className={`${canRetryPayos ? "btn-secondary" : "btn-primary"} flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-bold`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại quầy Lễ tân</span>
            </Link>
          ) : (
            <Link
              href="/lich-hen"
              prefetch={false}
              className={`${canRetryPayos ? "btn-secondary" : "btn-primary"} flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-bold`}
            >
              <span>Xem lịch hẹn</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
