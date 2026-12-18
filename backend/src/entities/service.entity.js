// Author: ToanNgoDev & Animora Team (Group 14)
import { EntitySchema } from 'typeorm';

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.service_categories (Tầng 1 - CSDL Animora v1.5)
 */
export const ServiceCategoryEntity = new EntitySchema({
  name: 'ServiceCategory',
  tableName: 'service_categories',
  columns: {
    service_category_id: { type: 'int', primary: true, generated: 'increment' },
    category_name: { type: 'nvarchar', length: 150, unique: true, nullable: false },
    description: { type: 'nvarchar', length: 500, nullable: true },
    is_active: { type: 'bit', default: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.services (Tầng 2 - CSDL Animora v1.5)
 */
export const ServiceEntity = new EntitySchema({
  name: 'Service',
  tableName: 'services',
  columns: {
    service_id: { type: 'int', primary: true, generated: 'increment' },
    service_category_id: { type: 'int', nullable: false },
    service_code: { type: 'nvarchar', length: 30, unique: true, nullable: false },
    service_name: { type: 'nvarchar', length: 200, nullable: false },
    description: { type: 'nvarchar', length: 2000, nullable: true },
    thumbnail_url: { type: 'nvarchar', length: 500, nullable: true },
    service_kind: { type: 'nvarchar', length: 15, nullable: false }, // MEDICAL | CARE
    is_weight_based: { type: 'bit', default: false },
    duration_minutes: { type: 'int', nullable: false },
    is_active: { type: 'bit', default: true },
    row_version: { type: 'int', default: 1 },
    updated_by_user_id: { type: 'bigint', nullable: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
    updated_at: { type: 'datetime2', precision: 0, updateDate: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.service_prices (Tầng 3 - CSDL Animora v1.5)
 */
export const ServicePriceEntity = new EntitySchema({
  name: 'ServicePrice',
  tableName: 'service_prices',
  columns: {
    service_price_id: { type: 'int', primary: true, generated: 'increment' },
    service_id: { type: 'int', nullable: false },
    species_id: { type: 'int', nullable: false },
    weight_tier_id: { type: 'int', nullable: true },
    price: { type: 'decimal', precision: 15, scale: 2, nullable: false },
    is_active: { type: 'bit', default: true },
    updated_by_user_id: { type: 'bigint', nullable: true },
    updated_at: { type: 'datetime2', precision: 0, updateDate: true },
  },
});

/**
 * 📌 CHỖ NÀY LÀM GÌ: Ánh xạ bảng dbo.weight_tiers (Tầng 2 - CSDL Animora v1.5)
 */
export const WeightTierEntity = new EntitySchema({
  name: 'WeightTier',
  tableName: 'weight_tiers',
  columns: {
    weight_tier_id: { type: 'int', primary: true, generated: 'increment' },
    species_id: { type: 'int', nullable: false },
    tier_name: { type: 'nvarchar', length: 80, nullable: false },
    min_weight_kg: { type: 'decimal', precision: 6, scale: 2, nullable: false },
    max_weight_kg: { type: 'decimal', precision: 6, scale: 2, nullable: true },
    sort_order: { type: 'tinyint', nullable: false },
    is_active: { type: 'bit', default: true },
  },
});

// Alias tương thích ngược
export const ServicePaymentMethodEntity = ServiceEntity;
export const ExpertServiceEntity = ServiceEntity;

export default {
  ServiceCategoryEntity,
  ServiceEntity,
  ServicePriceEntity,
  WeightTierEntity,
  ServicePaymentMethodEntity,
  ExpertServiceEntity,
};
