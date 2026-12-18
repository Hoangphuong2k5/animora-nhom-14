'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ServiceEntity } from '@/data/servicesData';
import {
  SERVICE_PRICING_SYNC_EVENT,
  syncLiveServiceCatalogFromEntities,
} from '@/sync/servicePricingSync';
import {
  fetchPublicServices,
  fetchWeightTiers,
  type LiveServiceEntity,
  type WeightTierDTO,
} from '@/services/animora/serviceApi';
import {
  API_MUTATION_SYNC_EVENT,
  AUTH_CACHE_CLEAR_EVENT,
} from '@/services/animora/apiClient';

const MANAGER_SYNC_EVENT = 'animora_manager_ops_sync';
const SERVICE_CATALOG_CACHE_TTL_MS = 30_000;

let cachedServices: LiveServiceEntity[] | null = null;
let cachedWeightTiers: WeightTierDTO[] | null = null;
let cachedServicesAt = 0;
let inflightCatalogPromise: Promise<{
  services: LiveServiceEntity[];
  weightTiers: WeightTierDTO[];
}> | null = null;
let globalServiceInvalidationBound = false;

function isServiceMutationPath(path: string): boolean {
  const lower = String(path || '').toLowerCase();
  return (
    lower.includes('/services') ||
    lower.includes('/weight-tiers') ||
    lower.includes('/settings')
  );
}

function clearServiceCatalogCache(): void {
  cachedServices = null;
  cachedWeightTiers = null;
  cachedServicesAt = 0;
}

export function invalidateSyncedServicesCache(): void {
  clearServiceCatalogCache();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SERVICE_PRICING_SYNC_EVENT));
  }
}

function bindGlobalServiceCacheInvalidation(): void {
  if (typeof window === 'undefined' || globalServiceInvalidationBound) return;
  globalServiceInvalidationBound = true;
  const resetCache = () => {
    cachedServicesAt = 0;
  };
  window.addEventListener(SERVICE_PRICING_SYNC_EVENT, resetCache);
  window.addEventListener(MANAGER_SYNC_EVENT, resetCache);
  window.addEventListener(AUTH_CACHE_CLEAR_EVENT, clearServiceCatalogCache);
  window.addEventListener(API_MUTATION_SYNC_EVENT, (evt: Event) => {
    const detail = (evt as CustomEvent<{ path?: string }>).detail;
    if (detail?.path && isServiceMutationPath(detail.path)) {
      cachedServicesAt = 0;
    }
  });
}

bindGlobalServiceCacheInvalidation();

async function loadPublicServiceCatalog(forceRefresh = false): Promise<{
  services: LiveServiceEntity[];
  weightTiers: WeightTierDTO[];
}> {
  const isFresh =
    cachedServices !== null &&
    cachedWeightTiers !== null &&
    Date.now() - cachedServicesAt < SERVICE_CATALOG_CACHE_TTL_MS;

  if (!forceRefresh && isFresh) {
    return { services: cachedServices!, weightTiers: cachedWeightTiers! };
  }
  if (!forceRefresh && inflightCatalogPromise) {
    return inflightCatalogPromise;
  }

  inflightCatalogPromise = (async () => {
    const [services, weightTiers] = await Promise.all([
      fetchPublicServices({ is_active: true }),
      fetchWeightTiers(),
    ]);
    cachedServices = services;
    cachedWeightTiers = weightTiers;
    cachedServicesAt = Date.now();
    syncLiveServiceCatalogFromEntities(services);
    return { services, weightTiers };
  })().finally(() => {
    inflightCatalogPromise = null;
  });

  return inflightCatalogPromise;
}

export interface PublicServicesCatalogState {
  services: LiveServiceEntity[];
  weightTiers: WeightTierDTO[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Hook tải danh mục dịch vụ công khai & 13 hạng cân sinh học từ Backend SQL Server
 * (`/api/v1/services` & `/api/v1/weight-tiers`) với đầy đủ 4 trạng thái Loading/Empty/Error/Success.
 */
export function usePublicServicesCatalog(): PublicServicesCatalogState {
  const [services, setServices] = useState<LiveServiceEntity[]>(
    () => cachedServices ?? []
  );
  const [weightTiers, setWeightTiers] = useState<WeightTierDTO[]>(
    () => cachedWeightTiers ?? []
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !cachedServices);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await loadPublicServiceCatalog(true);
      setServices(data.services);
      setWeightTiers(data.weightTiers);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách dịch vụ từ máy chủ.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async (force = false) => {
      if (!cachedServices || force) {
        setIsLoading(true);
      }
      setError(null);
      try {
        const data = await loadPublicServiceCatalog(force);
        if (!cancelled) {
          setServices(data.services);
          setWeightTiers(data.weightTiers);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Không thể tải danh sách dịch vụ từ máy chủ.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void load(false);

    const handleSync = () => {
      void load(true);
    };
    const handleApiMutation = (evt: Event) => {
      const detail = (evt as CustomEvent<{ path?: string }>).detail;
      if (detail?.path && isServiceMutationPath(detail.path)) {
        void load(true);
      }
    };
    window.addEventListener(MANAGER_SYNC_EVENT, handleSync);
    window.addEventListener(SERVICE_PRICING_SYNC_EVENT, handleSync);
    window.addEventListener(API_MUTATION_SYNC_EVENT, handleApiMutation);
    return () => {
      cancelled = true;
      window.removeEventListener(MANAGER_SYNC_EVENT, handleSync);
      window.removeEventListener(SERVICE_PRICING_SYNC_EVENT, handleSync);
      window.removeEventListener(API_MUTATION_SYNC_EVENT, handleApiMutation);
    };
  }, []);

  return {
    services,
    weightTiers,
    isLoading,
    error,
    refetch,
  };
}

/** Synchronous snapshot accessor returning currently cached live SQL Server services. */
export function getSyncedActiveServices(): ServiceEntity[] {
  return cachedServices ?? [];
}

/**
 * Hook tương thích ngược trả danh sách ServiceEntity[] đang hoạt động từ SQL Server
 * cho các màn hình Đặt lịch (/dat-lich) & Lễ tân (/receptionist/booking).
 */
export function useSyncedActiveServices(): ServiceEntity[] {
  const { services } = usePublicServicesCatalog();
  return services;
}
