/**
 * ConvertXAI Shared Types — Authentication & User Contracts
 * Mirror of backend app/models/core.py (User, UserRole, SubscriptionPlan)
 * and app/schemas/auth.py
 */

export type UserRole = 'user' | 'admin';

export type SubscriptionPlan = 'free' | 'student' | 'pro' | 'business' | 'enterprise';

export interface UserDto {
  id: string;
  email: string;
  username: string;
  full_name?: string | null;
  avatar_url?: string | null;
  role: UserRole;
  plan: SubscriptionPlan;
  is_active: boolean;
  is_email_verified: boolean;
  storage_used_bytes: number;
  ai_requests_used: number;
  conversions_used: number;
  created_at?: string;
  updated_at?: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
  full_name?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: UserDto;
}

export interface RefreshTokenRequest {
  refresh_token: string;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetConfirmRequest {
  token: string;
  new_password: string;
}

export interface EmailVerificationRequest {
  token: string;
}
