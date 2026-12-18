export const MEDICINE_BOX_SYNC_EVENT = "animora_medicine_box_sync";

export interface DoctorShelfOverviewRow {
  shopProductId: string;
  medicineName: string;
  unit: string;
  warehouseStock: number;
  isHidden: boolean;
  /** Tổng số lượng các bác sĩ đã xuất dùng từ kho chung (theo v1.4) */
  totalAllocatedOnShelves: number;
  byDoctor: { expertId: string; expertName: string; shelfStock: number }[];
}
