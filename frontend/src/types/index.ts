// ConvertXAI — TypeScript Type Definitions
export * from '@convertxai/shared-types';

export interface User {
  id: string;
  email: string;
  username: string;
  full_name?: string;
  avatar_url?: string;
  role: 'user' | 'admin';
  plan: 'free' | 'student' | 'pro' | 'business' | 'enterprise';
  is_active: boolean;
  is_email_verified: boolean;
  storage_used_bytes?: number;
  ai_requests_used?: number;
  ai_credits_limit?: number;
  ai_credits_remaining?: number;
  conversions_used?: number;
  session_unlimited?: boolean;
  session_timeout_seconds?: number | null;
  session_timeout_label?: string;
  session_expires_at?: string | null;
  dpdp_consent_given?: boolean;
  dpdp_consent_version?: string | null;
  analytics_consent?: boolean;
  marketing_consent?: boolean;
  ai_processing_consent?: boolean;
  age_confirmed_18_plus?: boolean;
  is_minor_account?: boolean;
  guardian_consent_verified?: boolean;
  created_at?: string;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  sessionExpiresAt?: string | null;
}

export interface FileRecord {
  id: string;
  filename: string;
  mime_type: string;
  size: number;
  status: 'uploaded' | 'processing' | 'completed' | 'failed' | 'deleted';
  category?: string;
  tool_type?: string;
  is_output: boolean;
  download_url?: string;
  created_at: string;
  metadata?: Record<string, unknown>;
}

export interface Job {
  id: string;
  job_type: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  result?: Record<string, unknown>;
  error_message?: string;
  processing_time_ms?: number;
  created_at: string;
  completed_at?: string;
  output_file_id?: string;
}

export interface ToolCard {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: ToolCategory;
  acceptedFormats: string[];
  route: string;
  isPremium?: boolean;
  isNew?: boolean;
  translatedCategory?: string;
}

export type ToolCategory = 'pdf' | 'document' | 'image' | 'audio' | 'video' | 'ai' | 'text' | 'social';

export interface SocialMediaOption {
  id: string;
  label: string;
  format: string;
  quality: string;
  media_type: 'image' | 'video' | 'audio';
  file_size_approx?: number;
  downloadable: boolean;
}

export interface SocialMediaMetadata {
  id: string;
  platform: string;
  source_url: string;
  media_type: string;
  status: string;
  title?: string;
  author?: string;
  thumbnail_url?: string;
  video_preview_url?: string;
  duration?: number;
  is_public: boolean;
  options: SocialMediaOption[];
  message?: string;
}

export interface SocialMediaDownloadRecord {
  id: string;
  platform: string;
  source_url: string;
  media_type: string;
  status: string;
  title?: string;
  author?: string;
  filename?: string;
  file_size?: number;
  download_url?: string;
  created_at: string;
  expires_at?: string;
}

export interface PaginatedResponse<T> {
  total: number;
  page: number;
  per_page: number;
  items: T[];
}

export interface ApiError {
  detail: string;
  status?: number;
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export interface ProcessingResult {
  status: 'completed' | 'processing';
  job_id?: string;
  output_file_id?: string;
  download_url?: string;
  filename?: string;
  size?: number;
  [key: string]: unknown;
}

// Invoice types
export interface InvoiceData {
  invoice_id: string;
  file_id: string;
  extracted: {
    invoice_number?: string;
    vendor_name?: string;
    vendor_address?: string;
    vendor_gstin?: string;
    customer_name?: string;
    customer_address?: string;
    invoice_date?: string;
    due_date?: string;
    currency?: string;
    subtotal?: number;
    tax_amount?: number;
    discount_amount?: number;
    total_amount?: number;
    payment_terms?: string;
    line_items?: LineItem[];
  };
  validation: {
    flags: ValidationFlag[];
    flag_count: number;
  };
}

export interface LineItem {
  description: string;
  quantity: number;
  unit_price: number;
  discount?: number;
  tax?: number;
  amount: number;
}

export interface ValidationFlag {
  type: string;
  field?: string;
  message: string;
}

// Resume types
export interface ResumeData {
  candidate_name?: string;
  email?: string;
  phone?: string;
  skills?: string[];
  experience?: ExperienceEntry[];
  education?: EducationEntry[];
  projects?: ProjectEntry[];
  ai_summary?: string;
  job_match_score?: number;
  missing_skills?: string[];
}

export interface ExperienceEntry {
  company: string;
  role: string;
  duration: string;
  description?: string;
}

export interface EducationEntry {
  institution: string;
  degree: string;
  year: string;
}

export interface ProjectEntry {
  name: string;
  description?: string;
  technologies?: string[];
}

// AI types
export interface AISummary {
  summary: string;
  style: string;
  ai_request_id: string;
}

export interface AskDocumentResponse {
  answer: string;
  sources: { page?: number }[];
  question: string;
}

// Analytics (Admin)
export interface UserDailyTrend {
  date: string;
  label: string;
  new_users: number;
  active_users: number;
  cumulative_users: number;
  revenue: number;
  orders: number;
  student_verifications: number;
}

export interface UserMonthlyTrend {
  month: string;
  label: string;
  new_users: number;
  cumulative_users: number;
  revenue: number;
  orders: number;
}

export interface SubscriptionPlanBreakdown {
  plan: string;
  name: string;
  count: number;
  share_pct: number;
  price: number;
  mrr: number;
}

export interface StudentAnalytics {
  total: number;
  active_verified: number;
  pending_review: number;
  rejected: number;
  verification_rate_pct: number;
  active_student_plans: number;
  savings_provided_inr: number;
  top_colleges: { college: string; count: number }[];
  daily_trend: { date: string; label: string; verifications: number }[];
}

export interface RevenueAnalytics {
  total_revenue: number;
  gross_revenue: number;
  refunded_amount: number;
  mrr: number;
  arr: number;
  revenue_today: number;
  revenue_this_month: number;
  successful_orders: number;
  refunded_orders: number;
  growth_rate_pct: number;
  arpu: number;
  currency: string;
  daily_trend: { date: string; label: string; revenue: number; orders: number }[];
  monthly_trend: UserMonthlyTrend[];
}

export interface SubscriptionsAnalytics {
  total: number;
  total_paid: number;
  free_count: number;
  conversion_rate_pct: number;
  churn_rate_pct: number;
  by_plan: SubscriptionPlanBreakdown[];
}

export interface RealtimeEventItem {
  id: string;
  type: 'payment' | 'student' | 'signup' | 'conversion' | 'system';
  title: string;
  description: string;
  status?: string;
  timestamp: string;
}

export interface RealtimeTelemetry {
  live_visitors: number;
  active_conversions: number;
  system_load_pct: number;
  last_updated: string;
  recent_events: RealtimeEventItem[];
}

export interface AnalyticsData {
  users: {
    total: number;
    active: number;
    disabled?: number;
    new_today?: number;
    new_this_week?: number;
    new_this_month?: number;
    dau?: number;
    mau?: number;
    stickiness_ratio?: number;
    growth_rate_pct?: number;
    retention_rate_pct?: number;
    daily_trend?: UserDailyTrend[];
    monthly_trend?: UserMonthlyTrend[];
    plan_distribution?: Record<string, number>;
  };
  files: { total: number; total_storage_bytes: number };
  jobs: {
    total: number;
    completed: number;
    failed: number;
    in_progress?: number;
    success_rate_pct?: number;
  };
  students?: StudentAnalytics;
  revenue?: RevenueAnalytics;
  subscriptions?: SubscriptionsAnalytics;
  realtime?: RealtimeTelemetry;
  top_tools: { tool: string; count: number }[];
  files_by_category: { category: string; count: number }[];
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  currency: string;
  period: 'monthly' | 'yearly';
  features: PlanFeature[];
  limits: PlanLimits;
}

export interface PlanFeature {
  label: string;
  included: boolean;
}

export interface PlanLimits {
  conversions_per_month: number;
  storage_gb: number;
  ai_requests_per_month: number;
  max_file_size_mb: number;
  batch_processing: boolean;
  api_access: boolean;
}

export interface StudentVerificationRecord {
  id: string;
  user_id: string;
  student_name: string;
  college_name: string;
  student_id_number: string;
  graduation_year?: number;
  status: 'pending_review' | 'approved' | 'rejected' | 'expired';
  ai_confidence_score: number;
  rejection_reason?: string;
  reviewed_by?: string;
  extracted_text?: string;
  id_card_filename?: string;
  valid_until?: string;
  created_at: string;
}
