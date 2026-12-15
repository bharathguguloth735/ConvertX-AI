export type CareerApplicationStatus =
  | 'pending_verification'
  | 'shortlisted'
  | 'verified'
  | 'rejected'
  | 'hired';

export interface CareerPostingRecord {
  id: string;
  job_code: string;
  title: string;
  department: string;
  location: string;
  employment_type: string;
  experience_range: string;
  eligible_colleges: string;
  eligible_degrees: string;
  min_age: number;
  max_age: number;
  min_tenth_percentage: number;
  min_twelfth_percentage: number;
  min_cgpa: number;
  compensation: string;
  openings_count: number;
  summary: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  application_deadline?: string | null;
  is_active: boolean;
  created_at?: string | null;
}

export interface StudiedCollegeEntry {
  institution_name: string;
  level: string;
  location: string;
  year_range: string;
}

export interface AdditionalEducationEntry {
  program: string;
  institution_name: string;
  score_or_cgpa: string;
  year: string;
}

export interface CareerApplicationRecord {
  id: string;
  application_code: string;
  posting_id: string;
  job_code: string;
  job_title: string;
  department: string;
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  age_years: number;
  city_location: string;
  tenth_school: string;
  tenth_board: string;
  tenth_year: string;
  tenth_percentage: number;
  twelfth_college: string;
  twelfth_stream: string;
  twelfth_year: string;
  twelfth_percentage: number;
  studied_colleges: StudiedCollegeEntry[];
  current_program: string;
  current_college_name: string;
  specialization: string;
  graduation_year: string;
  current_cgpa: number;
  additional_educations: AdditionalEducationEntry[];
  id_type: string;
  id_number: string;
  portfolio_url?: string | null;
  cover_note?: string | null;
  resume_filename: string;
  resume_mime_type: string;
  resume_size: number;
  resume_extracted_text?: string | null;
  id_doc_filename: string;
  id_doc_mime_type: string;
  id_doc_size: number;
  id_extracted_text?: string | null;
  ai_confidence_score: number;
  detected_keywords: string[];
  eligibility_passed: boolean;
  eligibility_notes?: string | null;
  status: CareerApplicationStatus;
  rejection_reason?: string | null;
  admin_notes?: string | null;
  reviewed_by?: string | null;
  validated_at?: string | null;
  valid_until?: string | null;
  hired_employee_id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface HiringTrackStage {
  step: number;
  key: 'submitted' | 'verified' | 'shortlisted' | 'hired';
  title: string;
  detail: string;
  state: 'completed' | 'current' | 'upcoming' | 'rejected';
}

export interface PublicHiringTrackRecord {
  found: boolean;
  application_code: string;
  job_code: string;
  job_title: string;
  department: string;
  status: CareerApplicationStatus;
  eligibility_passed: boolean;
  eligibility_notes?: string | null;
  valid_until?: string | null;
  rejection_reason?: string | null;
  submitted_at?: string | null;
  validated_at?: string | null;
  updated_at?: string | null;
  stages: HiringTrackStage[];
}

export const CAREER_PROGRAM_OPTIONS = [
  'B.Tech / B.E.',
  'Degree (B.Sc / B.A / BCA)',
  'B.Com',
  'MCA / M.Tech',
  'MBA / BBA',
  'Other',
] as const;

export const CAREER_ID_PROOF_TYPES = [
  'Aadhaar Card',
  'PAN Card',
  'Passport',
  'College Student ID',
  'Driving License',
] as const;

export const MAX_CAREER_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_RESUME_EXTENSIONS = ['.pdf', '.doc', '.docx', '.png', '.jpg', '.jpeg', '.webp'];

export function computeAgeFromDobClient(dobIso: string): number | null {
  if (!dobIso) return null;
  const parsed = new Date(`${dobIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const monthDiff = today.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function validateCareerResumeFile(file: File): string | null {
  if (file.size > MAX_CAREER_FILE_BYTES) {
    return 'Resume file exceeds the 10MB limit.';
  }
  const lower = file.name.toLowerCase();
  const extOk = ALLOWED_RESUME_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const mimeOk =
    file.type === 'application/pdf' ||
    file.type.includes('word') ||
    file.type.startsWith('image/');
  if (!extOk && !mimeOk) {
    return 'Please upload a PDF, DOC/DOCX, PNG, JPG, or WebP resume.';
  }
  return null;
}

export function getCareerStatusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'verified':
    case 'hired':
      return 'badge-success';
    case 'shortlisted':
      return 'badge-info';
    case 'rejected':
      return 'badge-error';
    default:
      return 'badge-warn';
  }
}

export function formatCareerStatusLabel(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
