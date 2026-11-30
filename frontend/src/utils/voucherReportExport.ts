import {
  type ShopVoucher,
  type VoucherUsageRecord,
  VOUCHER_SCOPE_LABELS,
  getEffectiveVoucherStatus,
  getLocalDateIso,
} from '@/utils/voucherSync';
import { formatDateDdMmYyyy } from '@/utils/dateFormat';

const STATUS_LABEL_VI: Record<string, string> = {
  active: 'Đang chạy',
  paused: 'Tạm dừng',
  upcoming: 'Sắp diễn ra',
  exhausted: 'Đã hết lượt',
  expired: 'Hết hạn',
};

function escapeCsvCell(val: string | number | undefined | null): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * BR-VCH-10: Xuất danh sách Voucher + ngân sách giảm thực tế ra file CSV UTF-8 BOM chuẩn Excel.
 */
export function downloadVouchersCsv(
  vouchers: ShopVoucher[],
  usageHistory: VoucherUsageRecord[],
  todayIso: string = getLocalDateIso(0)
): boolean {
  if (typeof window === 'undefined' || vouchers.length === 0) return false;

  const realizedBudgetByCode = new Map<string, number>();
  for (const row of usageHistory) {
    if (row.usageStatus !== 'Used') continue;
    const key = row.voucherCode.toUpperCase();
    realizedBudgetByCode.set(
      key,
      (realizedBudgetByCode.get(key) || 0) + (row.discountAmount || 0)
    );
  }

  const headers = [
    'Mã Voucher',
    'Phạm vi áp dụng',
    'Nguồn phát hành',
    'Loại giảm',
    'Mức giảm',
    'Giảm tối đa (VNĐ)',
    'Đơn tối thiểu (VNĐ)',
    'Đã dùng',
    'Giới hạn lượt',
    'Ngân sách đã giảm thực (VNĐ)',
    'Ngày bắt đầu',
    'Ngày kết thúc',
    'Trạng thái',
    'SĐT khách đích danh (PA2)',
    'Lịch gốc (PA2)',
    'Mô tả điều kiện',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...vouchers.map((v) => {
      const effective = getEffectiveVoucherStatus(v, todayIso);
      const budget = realizedBudgetByCode.get(v.code.toUpperCase()) || 0;
      return [
        v.code,
        VOUCHER_SCOPE_LABELS[v.applicableScope] || v.applicableScope,
        v.isEmergencyComp ? 'Đền bù Nghỉ đột xuất (PA2)' : 'Khuyến mãi thường',
        v.discountType === 'percent' ? 'Phần trăm (%)' : 'Số tiền cố định (VNĐ)',
        v.discountType === 'percent' ? `${v.discountValue}%` : v.discountValue,
        v.maxDiscount ?? 'Không giới hạn',
        v.minOrderValue,
        v.usedCount,
        v.maxUsage,
        budget,
        formatDateDdMmYyyy(v.startDate),
        formatDateDdMmYyyy(v.endDate),
        STATUS_LABEL_VI[effective] || effective,
        v.targetCustomerPhone || '',
        v.sourceBookingCode || '',
        v.applicableTo,
      ]
        .map(escapeCsvCell)
        .join(',');
    }),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `animora_vouchers_${todayIso}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}
