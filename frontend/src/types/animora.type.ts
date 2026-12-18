export type Language = 'vi' | 'en';

export type PageId =
  | 'home'
  | 'about'
  | 'services'
  | 'booking'
  | 'my-bookings'
  | 'my-orders'
  | 'shop'
  | 'cart'
  | 'checkout'
  | 'pet-profiles'
  | 'login'
  | 'register'
  | 'account';

export type PetSpecies = 'Chó' | 'Mèo' | 'Chuột' | 'Thỏ';
export type Gender = 'Đực' | 'Cái';

export interface CustomerPetNote {
  id: string;
  content: string;
  /** Alias tương thích với AdminPetItem (`text`) */
  text: string;
  createdAt: string;
  confirmedByExpert?: boolean;
  confirmedTarget?: 'allergies' | 'behaviors';
  confirmedAt?: string;
  confirmedByName?: string;
}

export interface Pet {
  id: string;
  name: string;
  species: PetSpecies;
  breed: string;
  gender: Gender;
  age: string;
  weight: string;
  allergies?: string;
  specialBehavior?: string;
  neutered?: boolean;
  note?: string;
  photo: string;
  nextCheckupDate: string;
  owner: string;
  /** Khóa 4 trường y tế sau lần BS khám/cập nhật đầu tiên (v1.5 Module 1) */
  medicalLocked?: boolean;
  medicalLockedAt?: string;
  medicalLockedBy?: string;
  /** Ghi chú bổ sung của KH gửi Bác sĩ (append-only có timestamp) */
  customerNotes?: CustomerPetNote[];
  /** Ẩn thú cưng thay cho xóa cứng (v1.5 Module 1.3) */
  isHidden?: boolean;
  hiddenAt?: string;
  hiddenReason?: string;
}

export type VaccinationStatus = 'vaccinated' | 'due_soon' | 'not_yet';

export interface Vaccination {
  id: string;
  petId: string;
  vaccineName: string;
  status: VaccinationStatus;
  date: string;
}

export type ProductCategory = 'food' | 'toys' | 'accessories' | 'care' | 'medicine';

export type ShopPetGroup = 'dog' | 'cat' | 'rabbit_rodent';

export type ProductBadgeType = 'sale' | 'new' | 'bestseller' | 'out_of_stock';

export interface ProductSpecOption {
  labelVi: string;
  labelEn: string;
  price: number;
  oldPrice?: number;
}

export interface Product {
  id: string;
  slug?: string;
  name: string;
  nameEn?: string;
  price: number;
  oldPrice?: number;
  discountPercent?: number;
  category: ProductCategory;
  petTypes?: ShopPetGroup[];
  brand?: string;
  spec?: string;
  specEn?: string;
  specOptions?: ProductSpecOption[];
  image: string;
  images?: string[];
  badges?: ProductBadgeType[];
  stock?: number;
  description: string;
  descriptionEn?: string;
  ingredientsVi?: string;
  ingredientsEn?: string;
  usageVi?: string;
  usageEn?: string;
  rating: number;
  reviewCount?: number;
  createdAtOrder?: number;
  recommendedAges?: ('baby' | 'adult' | 'senior')[];
  /** Thuốc kê đơn thuộc danh mục Shop — chỉ mua được qua đơn thuốc hợp lệ của Bác sĩ */
  requiresPrescription?: boolean;
  medicineId?: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  author: string;
  petInfoVi: string;
  petInfoEn: string;
  stars: number;
  textVi: string;
  textEn: string;
  date: string;
}

export interface CartItem {
  productId: string;
  product: Product;
  quantity: number;
  selectedSpec?: string;
  unitPriceAtAdd?: number;
  /** Gắn mã đơn thuốc khi khách mua lại thuốc theo đơn của Bác sĩ */
  prescriptionId?: string;
  prescriptionCode?: string;
}

export type BookingPreferredContact = 'phone' | 'zalo' | 'email';

export type BookingWeightRangeId = 'under_5' | '5_to_10' | '10_to_20' | 'over_20';

export type BookingPetTypeId = 'Chó' | 'Mèo' | 'Chuột' | 'Thỏ' | 'Thỏ & chuột';

export type BookingStatus =
  | 'Giữ chỗ'
  | 'Hết hạn giữ chỗ'
  | 'Mới'
  | 'Đã xác nhận'
  | 'Đã đến'
  | 'Đang làm'
  | 'Hoàn thành'
  | 'Đã hủy'
  | 'Không đến'
  | 'Cần điều phối';

export type BookingLineItemStatus = 'pending' | 'in_progress' | 'done' | 'cancelled';

export interface BookingServiceLineItem {
  id: string;
  serviceSlug: string;
  serviceName: string;
  category: 'vet' | 'spa';
  durationMinutes: number;
  startTime: string;
  endTime: string;
  doctorId?: string;
  staffName?: string;
  isPreferredStaff?: boolean;
  basePrice: number;
  preferredStaffSurcharge: number;
  weightDelta?: number;
  /** Số tiền giảm bù 15% theo PA1 Nghỉ đột xuất cho dòng dịch vụ này */
  pa1DiscountAmount?: number;
  finalPrice: number;
  status: BookingLineItemStatus;
  weightBased?: boolean;
}

export interface BookingRescheduleEntry {
  fromDate: string;
  fromTimeSlot?: string;
  toDate: string;
  toTimeSlot?: string;
  changedAt: string;
}

export type ReviewStaffRole = 'vet' | 'care_staff';

export interface BookingStaffReviewEntry {
  staffId: string;
  staffName: string;
  staffRole: ReviewStaffRole;
  serviceName?: string;
  rating: 1 | 2 | 3 | 4 | 5;
}

export interface BookingReview {
  rating: 1 | 2 | 3 | 4 | 5;
  serviceRating?: 1 | 2 | 3 | 4 | 5;
  staffId?: string;
  staffName?: string;
  staffRole?: ReviewStaffRole;
  tags?: string[];
  serviceTags?: string[];
  staffReviews?: BookingStaffReviewEntry[];
  comment: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  code?: string;
  userId?: string | null;
  serviceSlug?: string;
  service: string;
  doctorId?: string;
  doctorName?: string;
  petId?: string;
  petType: string;
  petName?: string;
  petBreed?: string;
  petAge?: string;
  petWeight?: string;
  petAllergies?: string;
  weightRange?: BookingWeightRangeId | string;
  date: string;
  timeSlot?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  fullName: string;
  phone: string;
  email?: string;
  preferredContact?: BookingPreferredContact;
  note?: string;
  vaccinatedConfirmed?: boolean;
  paymentTiming?: 'prepaid' | 'postpaid';
  paymentState?: 'paid' | 'unpaid' | 'refunded' | 'partial_fee';
  paymentMethod?: 'bank' | 'vnpay' | 'counter' | 'online';
  estimatedPrice?: number;
  /** Số tiền dịch vụ khách đã thanh toán (từ SQL appointments.paid_amount) */
  paidAmount?: number;
  /** Số tiền dịch vụ còn thiếu cần thu bổ sung (final_total_amount - paid_amount) */
  serviceBalanceDue?: number;
  /** Số tiền thu thừa cần hoàn cho khách (cân thực tế nhẹ hơn hạng cân đặt trả trước) */
  serviceRefundDue?: number;
  /** Mã voucher khuyến mãi / đền bù áp dụng cho lịch hẹn (v1.5 BR-VCH-06) */
  voucherCode?: string;
  voucherDiscountAmount?: number;
  subtotalBeforeVoucher?: number;
  cancellationFee?: number;
  refundAmount?: number;
  review?: BookingReview;
  status?: BookingStatus;
  confirmedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  rescheduledFrom?: BookingRescheduleEntry[];
  internalNote?: string;
  careStage?: 'checked_in' | 'performing' | 'finishing' | 'ready_handover';
  careProgressLog?: Array<{
    stage: 'checked_in' | 'performing' | 'finishing' | 'ready_handover';
    updatedAt: string;
    note?: string;
    updatedBy: string;
  }>;
  managerConfirmedAt?: string;
  managerConfirmedBy?: string;
  managerConfirmNote?: string;
  addedToPetRecordId?: string;
  /** Kênh đặt lịch (Mục 4 & 6 v1.4): online hoặc tại quầy (counter) */
  bookingChannel?: 'online' | 'counter';
  /** Hình thức đặt tại quầy: hẹn giờ (scheduled) hoặc làm ngay (walk_in_now) */
  bookingMode?: 'scheduled' | 'walk_in_now';
  /** Vai trò và tên người thao tác đặt lịch (KH hoặc LT) */
  createdByRole?: 'owner' | 'receptionist';
  createdByUserId?: string;
  createdByName?: string;
  /** Thông tin Check-in & Không đến tại quầy Lễ tân (Mục 5 & 6 v1.4) */
  checkedInAt?: string;
  checkedInBy?: string;
  noShowMarkedAt?: string;
  noShowUndoneAt?: string;
  noShowUndoReason?: string;
  noShowUndoneBy?: string;
  /** Cờ miễn phạt và miễn đếm violation (ví dụ: khách từ chối giá mới sau khi cân lại) */
  cancelWithoutPenalty?: boolean;
  /** Điều chỉnh giá theo cân nặng thực tế (Mục 6 v1.4) */
  declaredWeightKg?: number;
  actualWeightKg?: number;
  weightUpdatedBy?: string;
  weightSource?: 'customer_declared' | 'vet_measured' | 'counter_measured';
  originalEstimatedPrice?: number;
  adjustedPrice?: number;
  weightAdjustmentStatus?: 'none' | 'pending_confirm' | 'accepted' | 'declined_returned';
  differenceAmount?: number;
  differenceSettled?: boolean;
  /** Thông tin thu tiền & xuất hóa đơn tại quầy */
  invoiceCode?: string;
  invoiceIssuedAt?: string;
  collectedByName?: string;
  /** Multi-service line items nối tiếp trong 1 buổi (v1.5 Module 2.3) */
  items?: BookingServiceLineItem[];
  /** Chọn đích danh nhân sự (+10% giá dòng dịch vụ) */
  isPreferredStaff?: boolean;
  preferredStaffSurcharge?: number;
  /** Thông tin tách giá đối chiếu sau điều phối Nghỉ đột xuất PA1 (v1.5 Mục 5.2) */
  pa1OriginalBasePrice?: number;
  pa1OriginalTotalPrice?: number;
  pa1RefundedPreferredSurcharge?: number;
  pa1CompensationDiscount15?: number;
  /** Số lần dời 30 phút tại quầy (tối đa 1 lần/đơn) */
  delayed30mCount?: number;
  /** Hạn giữ chỗ 10 phút cho đơn trả trước Online */
  holdExpiresAt?: string;
  /** Hạn phản hồi 24h cho điều phối Nghỉ đột xuất */
  emergencyDeadlineAt?: string;
  /** Mã voucher 15% tự động cấp khi áp dụng PA2 / dời đột xuất */
  voucherCodeIssued?: string;
  /** Trạng thái thu đơn thuốc gắn lịch hẹn */
  prescriptionPaidAtCounter?: boolean;
  createdAt: string;
}

export type AuthMode = 'login' | 'register' | 'forgot-password' | 'account';

export interface ShippingAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  ward?: string;
  district?: string;
  city?: string;
  isDefault: boolean;
}

export interface UserAccount {
  id: string;
  userCode?: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: 'owner' | 'vet' | 'admin' | 'manager' | 'care_staff' | 'supplier' | 'receptionist';
  isOAuth?: boolean;
  hasPassword?: boolean;
  avatar?: string;
  createdAt: string;
  addresses: ShippingAddress[];
}

