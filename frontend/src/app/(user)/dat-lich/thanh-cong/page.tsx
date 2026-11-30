import type { Metadata } from "next";
import App from "@/components/AnimoraApp";

export const metadata: Metadata = {
  title: "Đặt lịch thành công | Animora",
  description: "Xác nhận thông tin lịch hẹn và hướng dẫn thanh toán giữ chỗ tại Animora.",
};

export default function BookingSuccessPage() {
  return <App initialPage="booking" />;
}

