'use client';

import { useEffect, useState } from 'react';
import {
  SERVICES_DATA,
  ServiceEntity,
  ServiceIconType,
} from '@/data/servicesData';
import {
  readLiveServiceCatalog,
  SERVICE_PRICING_SYNC_EVENT,
  type ServiceCatalogConfigItem,
} from '@/utils/servicePricingSync';

const MANAGER_SYNC_EVENT = 'animora_manager_ops_sync';

const CATEGORY_META: Record<
  'vet' | 'spa',
  { labelVi: string; labelEn: string; icon: ServiceIconType }
> = {
  vet: {
    labelVi: 'Thú y & Nha khoa',
    labelEn: 'Veterinary & Dental',
    icon: 'checkup',
  },
  spa: {
    labelVi: 'Spa & Grooming',
    labelEn: 'Spa & Grooming',
    icon: 'spa',
  },
};

function formatDurationText(minutes: number, isVi: boolean): string {
  if (minutes >= 60 && minutes % 30 === 0) {
    const hrs = minutes / 60;
    return isVi ? `${hrs} giờ` : `${hrs} hrs`;
  }
  return isVi ? `${minutes} phút` : `${minutes} mins`;
}

function buildEntityFromCatalog(item: ServiceCatalogConfigItem): ServiceEntity {
  const base = SERVICES_DATA.find((s) => s.id === item.id || s.slug === item.slug);
  const meta = CATEGORY_META[item.category] || CATEGORY_META.vet;
  const durationVi = formatDurationText(item.durationMinutes || 45, true);
  const durationEn = formatDurationText(item.durationMinutes || 45, false);
  const dogTiers = item.speciesWeightMatrix.Chó;
  const dogFixed = item.speciesFixedPrices.Chó;
  const priceFrom = item.weightBased
    ? Math.min(...Object.values(dogTiers))
    : dogFixed;

  const syncedPriceTable = [
    {
      weightRangeVi: 'Dưới 5kg',
      weightRangeEn: 'Under 5kg',
      price: item.weightBased ? dogTiers.under_5 : dogFixed,
    },
    {
      weightRangeVi: '5 - 10kg',
      weightRangeEn: '5 - 10kg',
      price: item.weightBased ? dogTiers['5_to_10'] : dogFixed,
    },
    {
      weightRangeVi: '10 - 20kg',
      weightRangeEn: '10 - 20kg',
      price: item.weightBased ? dogTiers['10_to_20'] : dogFixed,
    },
    {
      weightRangeVi: 'Trên 20kg',
      weightRangeEn: 'Over 20kg',
      price: item.weightBased ? dogTiers.over_20 : dogFixed,
    },
  ];

  if (base) {
    return {
      ...base,
      name: { ...base.name, vi: item.name || base.name.vi },
      category: item.category,
      durationMinutes: item.durationMinutes || base.durationMinutes,
      duration: { vi: durationVi, en: durationEn },
      priceFrom,
      dependsOnWeight: item.weightBased,
      defaultPaymentTiming: item.paymentPolicy,
      minAdvanceHours: 3,
      priceTable: syncedPriceTable,
    };
  }

  return {
    id: item.id as ServiceEntity['id'],
    slug: item.slug || item.id,
    minAdvanceHours: 3,
    name: { vi: item.name, en: item.name },
    category: item.category,
    categoryLabel: { vi: meta.labelVi, en: meta.labelEn },
    icon: meta.icon,
    shortDescription: {
      vi: `Dịch vụ ${item.name} chuẩn tại Animora (${durationVi}).`,
      en: `Professional ${item.name} service at Animora (${durationEn}).`,
    },
    description: {
      vi: [`Dịch vụ ${item.name} áp dụng cho 4 loài (Chó, Mèo, Thỏ, Chuột).`],
      en: [`${item.name} available for Dogs, Cats, Rabbits & Rodents.`],
    },
    duration: { vi: durationVi, en: durationEn },
    durationMinutes: item.durationMinutes || 45,
    priceFrom,
    dependsOnWeight: item.weightBased,
    defaultPaymentTiming: item.paymentPolicy,
    suitablePets: {
      vi: 'Chó, Mèo, Thỏ, Chuột',
      en: 'Dogs, Cats, Rabbits & Rodents',
    },
    included: {
      vi: ['Kiểm tra tổng thể trước khi thực hiện', 'Theo dõi chăm sóc tận tâm'],
      en: ['Pre-service health check', 'Attentive care throughout'],
    },
    steps: [
      {
        titleVi: 'Tiếp nhận & kiểm tra',
        titleEn: 'Check-in & Assessment',
        textVi: 'Kiểm tra tình trạng bé cưng trước khi thực hiện.',
        textEn: 'Assess pet condition before starting.',
      },
      {
        titleVi: 'Thực hiện dịch vụ',
        titleEn: 'Service Delivery',
        textVi: 'Chuyên viên thực hiện đúng quy trình chuẩn Animora.',
        textEn: 'Specialist delivers care following Animora standards.',
      },
    ],
    priceTable: syncedPriceTable,
    tips: {
      vi: ['Đặt lịch Online trước tối thiểu 3 giờ (T2–T7, 08:00–17:00).'],
      en: ['Book online at least 3 hours ahead (Mon–Sat, 08:00–17:00).'],
    },
    faq: [],
  };
}

export function getSyncedActiveServices(): ServiceEntity[] {
  const catalog = readLiveServiceCatalog();
  const activeItems = catalog.filter(
    (item) => item.active && (item.category === 'vet' || item.category === 'spa')
  );
  if (activeItems.length === 0) {
    return SERVICES_DATA.filter((s) => s.category === 'vet' || s.category === 'spa');
  }
  return activeItems.map(buildEntityFromCatalog);
}

/** Hook đồng bộ realtime bảng giá dịch vụ từ Cài đặt hệ thống (Admin) sang Khách hàng (/dat-lich) & Lễ tân (/receptionist/booking). */
export function useSyncedActiveServices(): ServiceEntity[] {
  const [services, setServices] = useState<ServiceEntity[]>(() =>
    SERVICES_DATA.filter((s) => s.category === 'vet' || s.category === 'spa')
  );

  useEffect(() => {
    const refresh = () => setServices(getSyncedActiveServices());
    queueMicrotask(refresh);

    window.addEventListener('storage', refresh);
    window.addEventListener(MANAGER_SYNC_EVENT, refresh);
    window.addEventListener(SERVICE_PRICING_SYNC_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(MANAGER_SYNC_EVENT, refresh);
      window.removeEventListener(SERVICE_PRICING_SYNC_EVENT, refresh);
    };
  }, []);

  return services;
}
