export type EmployeeStatus = 'active' | 'onboarding' | 'inactive';

export type EmployeeVerificationStatus =
  | 'unverified'
  | 'pending_review'
  | 'verified'
  | 'rejected'
  | 'expired';

export interface CompanyEmployeeRecord {
  id: string;
  employee_id: string;
  full_name: string;
  email: string;
  phone: string;
  department: string;
  role_title: string;
  joining_date: string;
  status: EmployeeStatus;
  notes?: string | null;
  created_by?: string | null;
  has_document?: boolean;
  id_document_filename?: string | null;
  id_document_mime_type?: string | null;
  id_document_size?: number;
  verification_status?: EmployeeVerificationStatus;
  raw_verification_status?: string;
  is_valid?: boolean;
  is_expired?: boolean;
  days_until_expiry?: number | null;
  valid_until?: string | null;
  ai_confidence_score?: number;
  detected_keywords?: string[];
  extracted_text?: string | null;
  rejection_reason?: string | null;
  reviewed_by?: string | null;
  validated_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export const EMPLOYEE_DEPARTMENTS = [
  'Engineering',
  'AI Research',
  'Product & Design',
  'Operations',
  'Customer Success',
  'Sales & Growth',
  'HR & Finance',
] as const;

export const MAX_EMPLOYEE_DOC_BYTES = 10 * 1024 * 1024;
const ALLOWED_DOC_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.pdf'];

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayIsoDate(): string {
  return formatLocalIsoDate(new Date());
}

export function addMonthsIsoDate(months: number): string {
  const now = new Date();
  const targetMonthIndex = now.getMonth() + months;
  const result = new Date(now.getFullYear(), targetMonthIndex, 1);
  const lastDayOfTargetMonth = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(now.getDate(), lastDayOfTargetMonth));
  return formatLocalIsoDate(result);
}

export function getEmployeeStatusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'active':
      return 'badge-success';
    case 'onboarding':
      return 'badge-warn';
    default:
      return 'badge-pending';
  }
}

export function getVerificationStatusBadgeClass(status?: string): string {
  switch ((status || 'unverified').toLowerCase()) {
    case 'verified':
      return 'badge-success';
    case 'pending_review':
      return 'badge-warn';
    case 'rejected':
    case 'expired':
      return 'badge-error';
    default:
      return 'badge-pending';
  }
}

export function formatVerificationStatusLabel(status?: string): string {
  switch ((status || 'unverified').toLowerCase()) {
    case 'verified':
      return 'Verified';
    case 'pending_review':
      return 'Pending Review';
    case 'rejected':
      return 'Rejected';
    case 'expired':
      return 'Expired';
    default:
      return 'Unverified';
  }
}

export function formatJoiningDateDisplay(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function validateEmployeeUploadFile(file: File): string | null {
  if (file.size > MAX_EMPLOYEE_DOC_BYTES) {
    return 'Employee ID document exceeds the 10MB limit.';
  }
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_DOC_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const allowedMime =
    file.type.startsWith('image/') || file.type === 'application/pdf';
  if (!hasAllowedExt && !allowedMime) {
    return 'Please upload a PNG, JPG, WebP image or PDF document.';
  }
  return null;
}
