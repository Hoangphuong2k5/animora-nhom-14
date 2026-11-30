import type { Metadata } from "next";
import App from "@/components/AnimoraApp";

export const metadata: Metadata = {
  title: "Chi tiết sản phẩm | Animora Shop",
  description: "Sản phẩm chăm sóc, dinh dưỡng và phụ kiện chính hãng cho chó, mèo, chuột, thỏ tại Animora.",
};

export default function ShopProductDetailRoutePage() {
  return <App initialPage="shop" />;
}

