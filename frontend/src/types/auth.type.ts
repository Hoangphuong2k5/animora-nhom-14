import type { ExpertType, Role } from "@/constants/roles.constant";
import type { EmploymentType } from "./expert.type";

export interface User {
  id: string | number;
  user_id?: string | number;
  user_code?: string;
  email: string;
  fullName: string;
  full_name?: string;
  phone?: string;
  phone_number?: string;
  avatar?: string;
  role?: Role | string;
  role_code?: string;
  role_name?: string;
  staff_role?: string;
  specialization?: string;
  customer_id?: number | string | null;
  is_postpaid_locked?: boolean;
  is_oauth?: boolean;
  has_password?: boolean;
  /** Chỉ có khi role === "expert" (tương ứng cột staff_role / expert_type phía backend) */
  expertType?: ExpertType;
  /** Loại hình nhân sự: theo v1.4 toàn bộ nhân sự đều là full_time */
  employmentType?: EmploymentType;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginPayload {
  identifier?: string;
  email?: string;
  phone?: string;
  password: string;
}

export interface ActionState<T = unknown> {
  success?: boolean;
  message?: string;
  redirectTo?: string;
  errors?: Record<string, string>;
  data?: T;
}
