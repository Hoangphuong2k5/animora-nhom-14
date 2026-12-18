import { Product } from "@/types";
import type { ReturnStockDisposition } from "@/types/order.type";

export type ShopTabId =
  | "products"
  | "orders"
  | "returns"
  | "suppliers"
  | "medicine-box"
  | "ledger";

export interface ExtendedProduct extends Product {
  requiresPrescription?: boolean;
  isHidden?: boolean;
  costPrice?: number;
  minStockThreshold?: number;
  leadTimeDays?: number;
  safetyStockDays?: number;
  defaultSupplierId?: number | null;
  supplierName?: string;
  supplierAvailableStock?: number;
  supplyStatus?: "AVAILABLE" | "LOW_STOCK" | "DISCONTINUED" | "UNASSIGNED";
  defectiveQuantity?: number;
}

export interface ShopOrder {
  id: string;
  orderCode: string;
  customerName: string;
  phone: string;
  shippingAddress: string;
  fulfillmentMethod?: "delivery" | "pickup";
  /** Đánh dấu đơn đã trừ tồn bán (`sale −`) khi chuyển sang `packing` */
  stockDeducted?: boolean;
  couponCode?: string;
  discountAmount?: number;
  items: {
    productId?: string;
    productName: string;
    selectedSpec?: string;
    quantity: number;
    price: number;
    prescriptionCode?: string;
  }[];
  totalAmount: number;
  paymentMethod: "COD" | "Banking";
  paymentStatus?: "UNPAID" | "PAID" | "REFUNDED";
  note?: string;
  status:
    | "pending"
    | "packing"
    | "shipping"
    | "delivered"
    | "received"
    | "returned"
    | "cancelled";
  createdAt: string;
  packingAt?: string;
  shippingAt?: string;
  deliveredAt?: string;
  receivedAt?: string;
  returnedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
}

export interface SupplierItem {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  leadTimeDays?: number;
  specialty?: string;
  importSlipsCount: number;
  totalImportValue: number;
}

export interface ReturnRequestItem {
  id: string;
  requestCode: string;
  orderCode: string;
  customerName: string;
  phone: string;
  productName: string;
  reason: string;
  refundAmount: number;
  status: "pending" | "approved" | "rejected";
  stockDisposition?: ReturnStockDisposition;
  adminNote?: string;
  exceptionReason?: string;
  createdAt: string;
  processedAt?: string;
}

export const SAMPLE_SUPPLIERS: SupplierItem[] = [
  {
    id: "sup-1",
    name: "Công ty TNHH Royal Canin Việt Nam",
    contactPerson: "Lê Minh Tuấn",
    phone: "028.3822.4455",
    email: "b2b.vn@royalcanin.com",
    address: "KCN Tân Bình, Quận Tân Phú, TP.HCM",
    leadTimeDays: 3,
    specialty: "Thức ăn hạt & Dinh dưỡng thú y",
    importSlipsCount: 14,
    totalImportValue: 142000000,
  },
  {
    id: "sup-2",
    name: "Công ty CP Dược Thú Y Vemedim",
    contactPerson: "Nguyễn Thị Phương Mai",
    phone: "028.3910.1122",
    email: "supply@vemedim.vn",
    address: "Tòa nhà Mê Linh Point, Quận 1, TP.HCM",
    leadTimeDays: 2,
    specialty: "Thuốc kê đơn, Vắc-xin & Chăm sóc y tế",
    importSlipsCount: 9,
    totalImportValue: 98000000,
  },
  {
    id: "sup-3",
    name: "Petcare Accessories Co.",
    contactPerson: "Trần Anh Khoa",
    phone: "024.3772.8899",
    email: "orders@petcare-acc.vn",
    address: "Keangnam Landmark 72, Quận Cầu Giấy, Hà Nội",
    leadTimeDays: 4,
    specialty: "Phụ kiện, Đồ chơi & Trang thiết bị",
    importSlipsCount: 6,
    totalImportValue: 65000000,
  },
];

export const SAMPLE_RETURNS: ReturnRequestItem[] = [
  {
    id: "ret-1",
    requestCode: "RET-2026-001",
    orderCode: "ORD-94819",
    customerName: "Hoàng Văn Tuấn",
    phone: "0988776655",
    productName: "Sữa tắm thảo mộc yến mạch và oải hương Botanica Spa (500ml)",
    reason: "Vòi bơm bị nứt nhẹ trong quá trình vận chuyển, muốn đổi chai mới hoặc hoàn tiền.",
    refundAmount: 220000,
    status: "pending",
    createdAt: "2026-11-03 09:15",
  },
  {
    id: "ret-2",
    requestCode: "RET-2026-002",
    orderCode: "ORD-94821",
    customerName: "Phan Thị Đinh Thùy",
    phone: "0337203332",
    productName: "Pate tươi gà và bí đỏ Animora Fresh (400g)",
    reason: "Đặt dư số lượng so với nhu cầu của bé, hàng còn nguyên tem niêm phong.",
    refundAmount: 196000,
    status: "pending",
    createdAt: "2026-11-04 16:30",
  },
];
