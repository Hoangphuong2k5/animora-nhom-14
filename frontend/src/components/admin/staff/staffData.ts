import type { EmploymentType } from "@/types/expert.type";

export type CanonicalStaffRoleGroup = "vet" | "care" | "receptionist";

export interface StaffItem {
  id: string;
  linkedExpertId?: string;
  receptionistStaffId?: string;
  name: string;
  avatar: string;
  roleGroup: CanonicalStaffRoleGroup;
  roleType: "Bác sĩ thú y" | "NV Chăm sóc thú cưng" | "Lễ tân";
  employmentType: EmploymentType;
  specialty: string;
  experience: string;
  licenseNumber?: string;
  rating: number;
  reviewCount: number;
  monthlyCases: number;
  status: "active" | "busy" | "leave";
  phone: string;
  email: string;
  certificates: string[];
  scheduleShifts: string[];
  recentReviews: {
    customerName: string;
    rating: number;
    comment: string;
    date: string;
  }[];
}

/**
 * Danh sách 6 nhân sự chuẩn v1.5 (3 Bác sĩ · 2 NV Chăm sóc · 1 Lễ tân — 100% Full-time T2–T7).
 * Mọi bằng cấp & chứng chỉ hành nghề đã được AD/QL xác minh thủ công ngoài hệ thống trước khi cấp tài khoản.
 */
export const INITIAL_STAFF: StaffItem[] = [
  {
    id: "exp-vet-01",
    linkedExpertId: "exp-vet-01",
    name: "BS. Lê Huy Hoàng",
    avatar:
      "https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=150&auto=format&fit=crop&q=80",
    roleGroup: "vet",
    roleType: "Bác sĩ thú y",
    employmentType: "full_time",
    specialty: "Khám lâm sàng nội khoa, Phẫu thuật mô mềm & Tiêm chủng",
    experience: "8 năm kinh nghiệm",
    licenseNumber: "CCHN-TY-79-002488",
    rating: 4.95,
    reviewCount: 86,
    monthlyCases: 0,
    status: "active",
    phone: "0912 345 678",
    email: "vet@animora.vn",
    certificates: [
      "Bác sĩ thú y chính quy – ĐH Nông Lâm TP.HCM (2018)",
      "Chứng chỉ phẫu thuật ngoại khoa thú nhỏ – Chi cục Thú y VSP (2021)",
      "Chứng chỉ siêu âm chẩn đoán hình ảnh thú cưng – WSAVA (2024)",
    ],
    scheduleShifts: [
      "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
      "Chủ Nhật nghỉ cố định • Quỹ nghỉ phép 4 ngày/tháng",
    ],
    recentReviews: [
      {
        customerName: "Trần Anh Tuấn",
        rating: 5,
        comment:
          "Bác sĩ Hoàng cực kỳ ân cần, giải thích kỹ nguyên nhân nấm tai của bé Corgi.",
        date: "2026-11-18",
      },
    ],
  },
  {
    id: "exp-vet-02",
    linkedExpertId: "exp-vet-02",
    name: "BS. Ngô Phước Toàn",
    avatar:
      "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=150&auto=format&fit=crop&q=80",
    roleGroup: "vet",
    roleType: "Bác sĩ thú y",
    employmentType: "full_time",
    specialty: "Nội khoa Thú nhỏ, Tiêm chủng Vaccine & Chăm sóc hồi sức",
    experience: "6 năm kinh nghiệm",
    licenseNumber: "CCHN-TY-79-003112",
    rating: 4.91,
    reviewCount: 74,
    monthlyCases: 0,
    status: "active",
    phone: "0977 889 900",
    email: "vet.toan@animora.vn",
    certificates: [
      "Bác sĩ thú y chính quy – ĐH Nông Lâm TP.HCM (2020)",
      "Chứng chỉ kiểm soát dịch bệnh & tiêm chủng thú nhỏ",
    ],
    scheduleShifts: [
      "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
      "Chủ Nhật nghỉ cố định • Quỹ nghỉ phép 4 ngày/tháng",
    ],
    recentReviews: [
      {
        customerName: "Trần Thùy Linh",
        rating: 5,
        comment:
          "Bác sĩ Toàn tiêm vaccine rất nhẹ tay, bé mèo nhà mình hoàn toàn bình tĩnh.",
        date: "2026-11-16",
      },
    ],
  },
  {
    id: "exp-vet-03",
    linkedExpertId: "exp-vet-03",
    name: "BS. Nguyễn Thúc Hoàng Phương",
    avatar:
      "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=150&auto=format&fit=crop&q=80",
    roleGroup: "vet",
    roleType: "Bác sĩ thú y",
    employmentType: "full_time",
    specialty: "Siêu âm ổ bụng, Nha khoa sóng siêu âm & Chẩn đoán hình ảnh",
    experience: "7 năm kinh nghiệm",
    licenseNumber: "CCHN-TY-79-002945",
    rating: 4.93,
    reviewCount: 68,
    monthlyCases: 0,
    status: "active",
    phone: "0905 667 889",
    email: "vet.phuong@animora.vn",
    certificates: [
      "Bác sĩ thú y chính quy – ĐH Cần Thơ (2019)",
      "Chứng nhận nha khoa thú nhỏ bằng sóng siêu âm",
    ],
    scheduleShifts: [
      "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
      "Chủ Nhật nghỉ cố định • Quỹ nghỉ phép 4 ngày/tháng",
    ],
    recentReviews: [
      {
        customerName: "Nguyễn Minh Anh",
        rating: 5,
        comment:
          "Bác sĩ Phương lấy cao răng siêu âm rất sạch, tư vấn kỹ chế độ chăm sóc răng miệng.",
        date: "2026-11-15",
      },
    ],
  },
  {
    id: "exp-spa-01",
    linkedExpertId: "exp-spa-01",
    name: "Phan Thị Đình Thùy",
    avatar:
      "https://images.unsplash.com/photo-1594744803329-e58b31de8bf5?w=150&auto=format&fit=crop&q=80",
    roleGroup: "care",
    roleType: "NV Chăm sóc thú cưng",
    employmentType: "full_time",
    specialty:
      "Thực hiện mọi dịch vụ chăm sóc: Tắm, Spa thảo mộc, Cắt tỉa lông & Vệ sinh cơ bản",
    experience: "6 năm kinh nghiệm",
    rating: 4.94,
    reviewCount: 94,
    monthlyCases: 0,
    status: "active",
    phone: "0938 765 432",
    email: "spa@animora.vn",
    certificates: [
      "Chứng chỉ cắt tỉa thú cưng chuyên nghiệp hạng A (ISCC – 2020)",
      "Chứng nhận chăm sóc da lông thảo dược (KKF Seoul – 2024)",
    ],
    scheduleShifts: [
      "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
      "Chủ Nhật nghỉ cố định • Quỹ nghỉ phép 4 ngày/tháng",
    ],
    recentReviews: [
      {
        customerName: "Lê Hoàng Long",
        rating: 5,
        comment: "Chị Thùy cắt mặt tròn Teddy cho bé Poodle nhà mình siêu xinh!",
        date: "2026-11-14",
      },
    ],
  },
  {
    id: "exp-spa-02",
    linkedExpertId: "exp-spa-02",
    name: "Nguyễn Văn Tuấn Anh",
    avatar:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    roleGroup: "care",
    roleType: "NV Chăm sóc thú cưng",
    employmentType: "full_time",
    specialty:
      "Thực hiện mọi dịch vụ chăm sóc: Tắm, Spa thảo mộc, Cắt tỉa lông & Vệ sinh cơ bản",
    experience: "4 năm kinh nghiệm",
    rating: 4.9,
    reviewCount: 62,
    monthlyCases: 0,
    status: "active",
    phone: "0934 556 778",
    email: "care2@animora.vn",
    certificates: [
      "Chứng chỉ thủy liệu pháp & chăm sóc da lông thú cưng (2022)",
    ],
    scheduleShifts: [
      "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
      "Chủ Nhật nghỉ cố định • Quỹ nghỉ phép 4 ngày/tháng",
    ],
    recentReviews: [
      {
        customerName: "Phạm Hải Đăng",
        rating: 5,
        comment:
          "Anh Tuấn Anh tắm thảo mộc cho bé Golden rất chu đáo, cập nhật 4 bước rõ ràng.",
        date: "2026-11-12",
      },
    ],
  },
  {
    id: "rec-01",
    receptionistStaffId: "rec-01",
    name: "LT. Trần Ngọc Bảo Trâm",
    avatar:
      "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80",
    roleGroup: "receptionist",
    roleType: "Lễ tân",
    employmentType: "full_time",
    specialty:
      "Tiếp nhận khách vãng lai, POS đặt lịch, Check-in/Dời 30p, Cân đo thực tế & Thu ngân ca",
    experience: "3 năm kinh nghiệm",
    rating: 4.92,
    reviewCount: 51,
    monthlyCases: 0,
    status: "active",
    phone: "0909 112 334",
    email: "receptionist@animora.vn",
    certificates: [
      "Chứng nhận nghiệp vụ Lễ tân & Chăm sóc khách hàng Phòng khám Thú y",
    ],
    scheduleShifts: [
      "Full-time Thứ 2 – Thứ 7 (08:00 – 17:00 • Nghỉ trưa cố định 12:00 – 13:00)",
      "Chủ Nhật nghỉ cố định • Nghỉ phép không khóa slot khách (bố trí trực thay)",
    ],
    recentReviews: [
      {
        customerName: "Cô Nguyễn Thị Bạch Tuyết",
        rating: 5,
        comment:
          "Bé Trâm đón tiếp rất chu đáo, hỗ trợ tạo hồ sơ và cân đo rõ ràng tại quầy.",
        date: "2026-11-20",
      },
    ],
  },
];
