import type { Metadata } from "next";
import App from "@/components/AnimoraApp";

export const metadata: Metadata = {
  title: "Chi tiết dịch vụ | Animora",
  description: "Thông tin quy trình, bảng giá theo loài và cân nặng tại Animora.",
};

export default function ServiceDetailRoutePage() {
  return <App initialPage="services" />;
}

