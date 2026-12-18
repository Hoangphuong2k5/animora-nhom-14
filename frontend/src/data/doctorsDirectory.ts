import type { ReviewStaffRole } from '@/types/animora.type';
import type { ServiceEntity } from './servicesData';

export interface DoctorDirectoryItem {
  id: string;
  canonicalExpertId: string;
  name: string;
  roleTitleVi: string;
  roleTitleEn: string;
  expertType: 'vet' | 'groomer' | 'trainer';
  staffRole: ReviewStaffRole;
  avatar: string;
  specialtyVi: string;
  specialtyEn: string;
  experienceYears: number;
  baseRating: number;
  baseReviewCount: number;
  rating: number;
  reviewCount: number;
  completedCases: number;
  serviceCategories: Array<ServiceEntity['category']>;
  bioVi: string;
  bioEn: string;
}

export interface ResolvedBookingStaffTarget {
  staffId: string;
  canonicalExpertId: string;
  staffName: string;
  staffRole: ReviewStaffRole;
  avatar?: string;
  roleTitleVi: string;
  roleTitleEn: string;
  serviceName?: string;
}

export interface ResolvedBookingStaffInfo {
  primary: ResolvedBookingStaffTarget;
  targets: ResolvedBookingStaffTarget[];
}

export interface StaffPublicReviewItem {
  id: string;
  author: string;
  rating: 1 | 2 | 3 | 4 | 5;
  serviceRating?: 1 | 2 | 3 | 4 | 5;
  serviceName: string;
  petName?: string;
  tags?: string[];
  comment: string;
  date: string;
  verified: boolean;
}
