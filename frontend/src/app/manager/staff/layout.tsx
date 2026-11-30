import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nhân Sự, Nghỉ Phép & Quản Lý Lương | Animora Manager",
  description: "Quản lý đội ngũ nhân sự, duyệt nghỉ phép, nghỉ đột xuất và mức lương cấp dưới.",
};

export default function SegmentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}