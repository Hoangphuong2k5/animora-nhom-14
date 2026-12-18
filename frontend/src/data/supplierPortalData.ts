export const SUPPLIER_SYNC_EVENT = "animora_supplier_sync";

export type SupplierSupplyStatus = "available" | "low_stock" | "discontinued";

export interface SupplierOfferingItem {
  id: string;
  name: string;
  category: "food" | "care" | "toys" | "accessories" | "medicine";
  costPrice: number;
  suggestedRetailPrice: number;
  requiresPrescription: boolean;
  supplierName: string;
  supplierStock: number;
  supplyStatus: SupplierSupplyStatus;
}

export interface SupplierProfile {
  id: string;
  name: string;
  taxCode: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  leadTimeDays: number;
  bankAccount: string;
  specialty: string;
  importSlipsCount: number;
  totalImportValue: number;
}

export interface SupplierCatalogMeta {
  supplierName: string;
  supplierStock: number;
  supplyStatus: SupplierSupplyStatus;
}
