import type { MedicineItem } from "@/types/expert.type";

export type MedicinePresetCategory =
  | "eye_ointment"
  | "ear_drop"
  | "topical_tube"
  | "oral_paste_tube"
  | "spot_on_ampoule"
  | "oral_ampoule"
  | "oral_liquid"
  | "vaccine"
  | "tablet";

export interface MedicinePrescriptionPresets {
  category: MedicinePresetCategory;
  dosages: string[];
  defaultDosage: string;
  daysOptions: number[];
  defaultDays: number;
  quantities: number[];
  defaultQuantity: number;
  instructions: string[];
  defaultInstruction: string;
}

interface MedicineDescriptor {
  name?: string;
  unit?: string;
  form?: string;
  activeIngredient?: string;
  stock?: number;
}

const PRESET_MAP: Record<
  MedicinePresetCategory,
  Omit<MedicinePrescriptionPresets, "category" | "defaultQuantity"> & {
    preferredDefaultQuantity: number;
  }
> = {
  eye_ointment: {
    dosages: ["1 dải mỏng (~0.5cm)", "1 lớp mỏng", "1 - 2 giọt"],
    defaultDosage: "1 dải mỏng (~0.5cm)",
    daysOptions: [5, 7, 10, 14],
    defaultDays: 7,
    quantities: [1, 2, 3],
    preferredDefaultQuantity: 1,
    instructions: [
      "Tra vào mi dưới mắt 2 lần/ngày (sáng - tối)",
      "Tra mắt 3 lần/ngày sau khi lau sạch gỉ mắt bằng nước muối sinh lý",
      "Tránh để đầu tuýp chạm trực tiếp vào giác mạc bé",
    ],
    defaultInstruction: "Tra vào mi dưới mắt 2 lần/ngày (sáng - tối)",
  },
  ear_drop: {
    dosages: ["2 giọt", "3 giọt", "5 giọt"],
    defaultDosage: "3 giọt",
    daysOptions: [5, 7, 10, 14],
    defaultDays: 7,
    quantities: [1, 2, 3],
    preferredDefaultQuantity: 1,
    instructions: [
      "Nhỏ vào ống tai 2 lần/ngày sau khi vệ sinh sạch",
      "Nhẹ nhàng xoa gốc tai 30 giây sau khi nhỏ để thuốc thấm đều",
    ],
    defaultInstruction: "Nhỏ vào ống tai 2 lần/ngày sau khi vệ sinh sạch",
  },
  topical_tube: {
    dosages: ["1 lớp mỏng", "1 lượng bằng hạt đậu"],
    defaultDosage: "1 lớp mỏng",
    daysOptions: [5, 7, 10, 14],
    defaultDays: 7,
    quantities: [1, 2, 3],
    preferredDefaultQuantity: 1,
    instructions: [
      "Bôi mỏng vùng da tổn thương 2 lần/ngày (sáng - tối)",
      "Vệ sinh sạch và lau khô vùng da trước khi bôi",
      "Ngăn bé liếm vùng bôi trong 15 phút sau khi thoa thuốc",
    ],
    defaultInstruction: "Bôi mỏng vùng da tổn thương 2 lần/ngày (sáng - tối)",
  },
  oral_paste_tube: {
    dosages: ["1 ml", "2 ml", "3 ml", "5 ml"],
    defaultDosage: "2 ml",
    daysOptions: [3, 5, 7],
    defaultDays: 5,
    quantities: [1, 2, 3],
    preferredDefaultQuantity: 1,
    instructions: [
      "Bơm uống trực tiếp 2 lần/ngày (sáng - tối)",
      "Cho uống trực tiếp hoặc trộn với một ít thức ăn ướt",
      "Duy trì liên tục 3 - 5 ngày đến khi tiêu hóa ổn định",
    ],
    defaultInstruction: "Bơm uống trực tiếp 2 lần/ngày (sáng - tối)",
  },
  spot_on_ampoule: {
    dosages: ["1 ống", "1/2 ống"],
    defaultDosage: "1 ống",
    daysOptions: [1, 3, 5],
    defaultDays: 1,
    quantities: [1, 2, 3],
    preferredDefaultQuantity: 1,
    instructions: [
      "Vạch lông nhỏ trực tiếp lên da vùng gáy (1 liều duy nhất)",
      "Không tắm cho bé trong 48 giờ trước và sau khi nhỏ",
      "Nhỏ nhắc lại định kỳ mỗi 1 tháng theo hướng dẫn",
    ],
    defaultInstruction: "Vạch lông nhỏ trực tiếp lên da vùng gáy (1 liều duy nhất)",
  },
  oral_ampoule: {
    dosages: ["1/2 ống", "1 ống", "2 ống"],
    defaultDosage: "1 ống",
    daysOptions: [3, 5, 7, 10],
    defaultDays: 5,
    quantities: [1, 2, 3, 5],
    preferredDefaultQuantity: 1,
    instructions: [
      "Lắc đều ống, cho uống trực tiếp 1 - 2 lần/ngày sau bữa ăn",
      "Bơm từ từ vào khóe miệng hoặc pha với một ít nước ấm",
    ],
    defaultInstruction:
      "Lắc đều ống, cho uống trực tiếp 1 - 2 lần/ngày sau bữa ăn",
  },
  oral_liquid: {
    dosages: ["0.5 ml", "1 ml", "2 ml", "5 ml"],
    defaultDosage: "1 ml",
    daysOptions: [3, 5, 7, 10],
    defaultDays: 5,
    quantities: [1, 2, 3],
    preferredDefaultQuantity: 1,
    instructions: [
      "Lắc kỹ chai trước khi đong, cho uống 1 lần/ngày sau bữa ăn",
      "Uống 2 lần/ngày (sáng - tối) theo đúng liều cân nặng",
    ],
    defaultInstruction:
      "Lắc kỹ chai trước khi đong, cho uống 1 lần/ngày sau bữa ăn",
  },
  vaccine: {
    dosages: ["1 liều"],
    defaultDosage: "1 liều",
    daysOptions: [1],
    defaultDays: 1,
    quantities: [1, 2],
    preferredDefaultQuantity: 1,
    instructions: [
      "Bác sĩ thú y thực hiện trực tiếp tại phòng khám",
      "Theo dõi phản ứng sau tiêm 30 phút & hẹn lịch mũi nhắc lại",
    ],
    defaultInstruction: "Bác sĩ thú y thực hiện trực tiếp tại phòng khám",
  },
  tablet: {
    dosages: ["1/2 viên", "1 viên", "2 viên"],
    defaultDosage: "1 viên",
    daysOptions: [3, 5, 7, 10, 14],
    defaultDays: 7,
    quantities: [2, 4, 6, 8, 10],
    preferredDefaultQuantity: 2,
    instructions: [
      "Uống 2 lần/ngày (sáng - tối) sau bữa ăn",
      "Uống 1 lần/ngày vào buổi sáng",
      "Cho uống trực tiếp hoặc trộn cùng thức ăn",
    ],
    defaultInstruction: "Uống 2 lần/ngày (sáng - tối) sau bữa ăn",
  },
};

export function inferMedicineFormLabel(params: {
  name?: string | null;
  unit?: string | null;
  description?: string | null;
  isVaccine?: boolean;
}): string {
  const name = (params.name || "").toLowerCase();
  const unit = (params.unit || "").toLowerCase();
  const desc = (params.description || "").toLowerCase();
  const combined = `${name} ${desc}`;

  if (params.isVaccine || combined.includes("vắc-xin") || combined.includes("vaccine")) {
    return combined.includes("nhỏ mũi") ? "Vắc-xin nhỏ mũi" : "Vắc-xin tiêm";
  }
  if (combined.includes("tra mắt") || combined.includes("nhỏ mắt")) {
    return unit.includes("tuýp") ? "Thuốc mỡ tra mắt" : "Dung dịch tra mắt";
  }
  if (combined.includes("nhỏ tai")) {
    return "Dung dịch nhỏ tai";
  }
  if (unit.includes("tuýp")) {
    if (
      combined.includes("men vi sinh") ||
      combined.includes("pro-kolin") ||
      combined.includes("tiêu hóa") ||
      combined.includes("đường ruột") ||
      combined.includes("uống")
    ) {
      return "Tuýp paste uống";
    }
    return "Tuýp bôi ngoài da";
  }
  if (unit.includes("ống")) {
    if (
      combined.includes("broadline") ||
      combined.includes("nhỏ gáy") ||
      combined.includes("ngoài da") ||
      combined.includes("bọ chét") ||
      combined.includes("ký sinh")
    ) {
      return "Ống nhỏ ngoài da";
    }
    return "Ống uống";
  }
  if (unit.includes("lọ")) {
    return "Dung dịch uống";
  }
  if (unit.includes("viên")) {
    return "Viên uống";
  }
  return "Dược phẩm thú y";
}

export function classifyMedicineCategory(
  med?: MedicineDescriptor
): MedicinePresetCategory {
  if (!med) return "tablet";
  const unit = (med.unit || "").toLowerCase();
  const text = `${med.name || ""} ${med.form || ""} ${med.activeIngredient || ""}`.toLowerCase();

  if (
    unit.includes("liều") ||
    text.includes("vắc-xin") ||
    text.includes("vaccine")
  ) {
    return "vaccine";
  }
  if (
    text.includes("tra mắt") ||
    text.includes("nhỏ mắt") ||
    text.includes("ophthalmic")
  ) {
    return "eye_ointment";
  }
  if (text.includes("nhỏ tai")) {
    return "ear_drop";
  }
  if (unit.includes("tuýp") || text.includes("thuốc mỡ") || text.includes("kem bôi")) {
    if (
      text.includes("men vi sinh") ||
      text.includes("pro-kolin") ||
      text.includes("tiêu hóa") ||
      text.includes("paste uống") ||
      text.includes("đường ruột")
    ) {
      return "oral_paste_tube";
    }
    return "topical_tube";
  }
  if (unit.includes("ống")) {
    if (
      text.includes("ngoài da") ||
      text.includes("nhỏ gáy") ||
      text.includes("broadline") ||
      text.includes("bọ chét") ||
      text.includes("ký sinh") ||
      text.includes("spot-on")
    ) {
      return "spot_on_ampoule";
    }
    return "oral_ampoule";
  }
  if (unit.includes("lọ")) {
    return "oral_liquid";
  }
  return "tablet";
}

export function getMedicinePrescriptionPresets(
  med?: Pick<MedicineItem, "name" | "unit" | "form" | "activeIngredient" | "stock"> | MedicineDescriptor
): MedicinePrescriptionPresets {
  const category = classifyMedicineCategory(med);
  const spec = PRESET_MAP[category];
  const stock = typeof med?.stock === "number" ? med.stock : undefined;
  const defaultQuantity =
    stock !== undefined && stock > 0
      ? Math.min(spec.preferredDefaultQuantity, stock)
      : spec.preferredDefaultQuantity;

  return {
    category,
    dosages: spec.dosages,
    defaultDosage: spec.defaultDosage,
    daysOptions: spec.daysOptions,
    defaultDays: spec.defaultDays,
    quantities: spec.quantities,
    defaultQuantity,
    instructions: spec.instructions,
    defaultInstruction: spec.defaultInstruction,
  };
}
