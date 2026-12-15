import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient, { getUserFriendlyErrorMessage } from '@/api/client';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import {
  CareerApplicationRecord,
  CareerPostingRecord,
  formatCareerStatusLabel,
  getCareerStatusBadgeClass,
} from '@/utils/careers';
import { addMonthsIsoDate, formatJoiningDateDisplay } from '@/utils/employees';
import { Loading, Table } from './AdminCommon';

interface ApplicationsResponse {
  total: number;
  summary: {
    total: number;
    pending_verification: number;
    verified: number;
    shortlisted: number;
    hired: number;
    rejected: number;
  };
  items: CareerApplicationRecord[];
}

interface PostingsResponse {
  items: CareerPostingRecord[];
}

interface AdminCareerApplicationsViewProps {
  initialTab?: 'applications' | 'postings';
}

interface PostingFormState {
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
  application_deadline: string;
  summary: string;
  responsibilitiesText: string;
  requirementsText: string;
  skillsText: string;
}

const createEmptyPostingForm = (): PostingFormState => ({
  job_code: '',
  title: '',
  department: 'Engineering',
  location: 'Hyderabad, India (Hybrid)',
  employment_type: 'Full-Time',
  experience_range: '0-2 Years',
  eligible_colleges: 'B.Tech / B.E. / Degree / B.Com Colleges',
  eligible_degrees: 'B.Tech, Degree, B.Com',
  min_age: 18,
  max_age: 28,
  min_tenth_percentage: 60,
  min_twelfth_percentage: 60,
  min_cgpa: 6.5,
  compensation: '₹6 – ₹12 LPA',
  openings_count: 2,
  application_deadline: '2026-12-31',
  summary: '',
  responsibilitiesText: '',
  requirementsText: '',
  skillsText: '',
});

const splitLines = (raw: string): string[] =>
  raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);

const splitCommaList = (raw: string): string[] =>
  raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

/**
 * Admin Portal Careers & Applicant Verification Workspace (under Employees sidebar folder).
 * Allows Admin to review all 4 steps of applicant data, inspect uploaded Resumes & Valid ID proofs,
 * verify/shortlist/hire/reject candidates, set Valid Until dates, and create/edit department job postings.
 */
export function AdminCareerApplicationsView({
  initialTab = 'applications',
}: AdminCareerApplicationsViewProps = {}) {
  const queryClient = useQueryClient();
  const isPostingsSection = initialTab === 'postings';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');

  const [inspectApp, setInspectApp] = useState<CareerApplicationRecord | null>(null);
  const [previewDocTab, setPreviewDocTab] = useState<'resume' | 'id_document'>('id_document');
  const [validUntil, setValidUntil] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [autoOnboardEmployee, setAutoOnboardEmployee] = useState(true);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Create / Edit Recruitment Posting modal state
  const [showPostingModal, setShowPostingModal] = useState(false);
  const [editingPostingId, setEditingPostingId] = useState<string | null>(null);
  const [pendingDeletePostingId, setPendingDeletePostingId] = useState<string | null>(null);
  const [newPosting, setNewPosting] = useState<PostingFormState>(createEmptyPostingForm);

  const { data: appsData, isLoading: appsLoading } = useQuery<ApplicationsResponse>({
    queryKey: ['admin', 'careers', 'applications', search, statusFilter, departmentFilter],
    enabled: !isPostingsSection,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const params: Record<string, string | undefined> = {
        search: search.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        department: departmentFilter !== 'all' ? departmentFilter : undefined,
      };
      const res = await apiClient.get('/admin/careers/applications', { params });
      return res.data;
    },
  });

  const { data: postingsData, isLoading: postingsLoading } = useQuery<PostingsResponse>({
    queryKey: ['admin', 'careers', 'postings'],
    queryFn: async () => (await apiClient.get('/admin/careers/postings')).data,
  });

  useEffect(() => {
    if (!inspectApp && !showPostingModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectApp(null);
        setShowPostingModal(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [inspectApp, showPostingModal]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'careers'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'logs'] });
    queryClient.invalidateQueries({ queryKey: ['careers'] });
  };

  const verifyMutation = useMutation({
    mutationFn: async ({
      id,
      action,
      valid_until,
      reason,
      admin_notes,
      onboard_employee,
    }: {
      id: string;
      action: 'verify' | 'shortlist' | 'hire' | 'reject' | 'reset';
      valid_until?: string;
      reason?: string;
      admin_notes?: string;
      onboard_employee?: boolean;
    }) => {
      const requestBody: Record<string, unknown> = {
        action,
        valid_until: valid_until?.trim() || undefined,
        reason: reason?.trim() || undefined,
        admin_notes: admin_notes?.trim() || undefined,
      };
      if (action === 'hire') {
        requestBody.onboard_employee = onboard_employee ?? true;
      }
      return apiClient.post(`/admin/careers/applications/${id}/verify`, requestBody);
    },
    onSuccess: (res) => {
      invalidateAll();
      if (res.data?.application) {
        setInspectApp(res.data.application);
        setValidUntil(res.data.application.valid_until || '');
      }
      toast.success(res.data?.message || 'Application verification updated');
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/admin/careers/applications/${id}`),
    onSuccess: (res) => {
      invalidateAll();
      toast.success(res.data?.message || 'Application deleted');
      setPendingDeleteId(null);
      if (inspectApp?.id === res.data?.id) setInspectApp(null);
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const openCreatePostingModal = () => {
    setEditingPostingId(null);
    setNewPosting(createEmptyPostingForm());
    setShowPostingModal(true);
  };

  const openEditPostingModal = (posting: CareerPostingRecord) => {
    setEditingPostingId(posting.id);
    setNewPosting({
      job_code: posting.job_code,
      title: posting.title,
      department: posting.department,
      location: posting.location,
      employment_type: posting.employment_type,
      experience_range: posting.experience_range,
      eligible_colleges: posting.eligible_colleges,
      eligible_degrees: posting.eligible_degrees,
      min_age: posting.min_age,
      max_age: posting.max_age,
      min_tenth_percentage: posting.min_tenth_percentage,
      min_twelfth_percentage: posting.min_twelfth_percentage,
      min_cgpa: posting.min_cgpa,
      compensation: posting.compensation,
      openings_count: posting.openings_count,
      application_deadline: posting.application_deadline || '2026-12-31',
      summary: posting.summary,
      responsibilitiesText: (posting.responsibilities || []).join('\n'),
      requirementsText: (posting.requirements || []).join('\n'),
      skillsText: (posting.skills || []).join(', '),
    });
    setShowPostingModal(true);
  };

  const savePostingMutation = useMutation({
    mutationFn: async () => {
      const basePayload = {
        title: newPosting.title,
        department: newPosting.department,
        location: newPosting.location,
        employment_type: newPosting.employment_type,
        experience_range: newPosting.experience_range,
        eligible_colleges: newPosting.eligible_colleges,
        eligible_degrees: newPosting.eligible_degrees,
        min_age: Number(newPosting.min_age),
        max_age: Number(newPosting.max_age),
        min_tenth_percentage: Number(newPosting.min_tenth_percentage),
        min_twelfth_percentage: Number(newPosting.min_twelfth_percentage),
        min_cgpa: Number(newPosting.min_cgpa),
        compensation: newPosting.compensation,
        openings_count: Number(newPosting.openings_count),
        application_deadline: newPosting.application_deadline || undefined,
        summary: newPosting.summary,
        responsibilities: splitLines(newPosting.responsibilitiesText),
        requirements: splitLines(newPosting.requirementsText),
        skills: splitCommaList(newPosting.skillsText),
      };
      if (editingPostingId) {
        return apiClient.patch(`/admin/careers/postings/${editingPostingId}`, basePayload);
      }
      return apiClient.post('/admin/careers/postings', {
        ...basePayload,
        job_code: newPosting.job_code.trim() || undefined,
      });
    },
    onSuccess: (res) => {
      invalidateAll();
      toast.success(
        res.data?.message || (editingPostingId ? 'Recruitment updated' : 'Career recruitment published')
      );
      setShowPostingModal(false);
      setEditingPostingId(null);
      setNewPosting(createEmptyPostingForm());
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const togglePostingMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) =>
      apiClient.patch(`/admin/careers/postings/${id}`, { is_active }),
    onSuccess: (res) => {
      invalidateAll();
      toast.success(res.data?.message || 'Career posting updated');
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const deletePostingMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/admin/careers/postings/${id}`),
    onSuccess: (res) => {
      invalidateAll();
      setPendingDeletePostingId(null);
      toast.success(res.data?.message || 'Recruitment deleted');
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const openInspectModal = (app: CareerApplicationRecord, docTab: 'resume' | 'id_document' = 'id_document') => {
    setInspectApp(app);
    setPreviewDocTab(docTab);
    setValidUntil(app.valid_until || addMonthsIsoDate(3));
    setAdminNotes(app.admin_notes || '');
    setRejectionReason(app.rejection_reason || '');
  };

  if (!isPostingsSection ? appsLoading && !appsData : postingsLoading && !postingsData) {
    return <Loading />;
  }

  const summary = appsData?.summary ?? {
    total: 0,
    pending_verification: 0,
    verified: 0,
    shortlisted: 0,
    hired: 0,
    rejected: 0,
  };

  const departments = Array.from(
    new Set((postingsData?.items ?? []).map((p) => p.department))
  ).sort();

  const inspectResumeUrl = inspectApp
    ? getDownloadUrlWithToken(
        `${apiClient.defaults.baseURL || '/api'}/admin/careers/applications/${inspectApp.id}/resume`,
        inspectApp.resume_filename
      )
    : null;
  const inspectIdUrl = inspectApp
    ? getDownloadUrlWithToken(
        `${apiClient.defaults.baseURL || '/api'}/admin/careers/applications/${inspectApp.id}/id-document`,
        inspectApp.id_doc_filename
      )
    : null;

  const activeDocUrl = previewDocTab === 'resume' ? inspectResumeUrl : inspectIdUrl;
  const activeDocMime =
    previewDocTab === 'resume' ? inspectApp?.resume_mime_type : inspectApp?.id_doc_mime_type;
  const activeDocName =
    previewDocTab === 'resume' ? inspectApp?.resume_filename : inspectApp?.id_doc_filename;
  const isPdfPreview =
    Boolean(activeDocMime?.includes('pdf')) ||
    Boolean(activeDocName?.toLowerCase().endsWith('.pdf'));
  const isImagePreview =
    Boolean(activeDocMime?.startsWith('image/')) ||
    Boolean(activeDocName?.toLowerCase().match(/\.(png|jpe?g|webp)$/));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <span>{isPostingsSection ? 'Create Recruitment' : 'Career Applications & Hiring Verification'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
            {isPostingsSection
              ? 'Manage open recruitments and publish roles directly to the public Company Careers portal (/careers).'
              : 'Verify candidate applications submitted via Company Careers: review Personal DOB/Age, 10th/12th %, B.Tech/Degree/B.Com CGPA, Resumes, and Valid ID proofs.'}
          </p>
        </div>

        {isPostingsSection && (
          <button
            type="button"
            onClick={openCreatePostingModal}
            className="btn-primary text-xs !min-h-[36px] py-1.5 px-3.5 inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Recruitment</span>
          </button>
        )}
      </div>

      {!isPostingsSection ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Applicants
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{summary.total}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Pending Verify
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {summary.pending_verification}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Verified &amp; Valid
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {summary.verified + summary.hired}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Shortlisted
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {summary.shortlisted}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs col-span-2 lg:col-span-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Rejected
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {summary.rejected}
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search career applicants"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by App ID (CXAI-APP-...), name, college, email, or role..."
                className="input !pl-10 text-xs sm:text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter applicants by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input !w-auto text-xs py-1.5 px-3 font-semibold"
              >
                <option value="all">All Statuses</option>
                <option value="pending_verification">Pending Verification</option>
                <option value="verified">Verified</option>
                <option value="shortlisted">Shortlisted</option>
                <option value="hired">Hired</option>
                <option value="rejected">Rejected</option>
              </select>

              <select
                aria-label="Filter applicants by department"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="input !w-auto text-xs py-1.5 px-3 font-semibold"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Applicants Table */}
          {appsData?.items?.length ? (
            <Table
              headers={[
                'Applicant ID & Personal',
                'Role & Department',
                'Academics (10th / 12th / College)',
                'Uploaded Docs',
                'Verification & Valid Date',
                'Actions',
              ]}
            >
              {appsData.items.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3.5">
                    <span className="inline-block font-mono text-[11px] font-black text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800/70 px-2 py-0.5 rounded-md">
                      {app.application_code}
                    </span>
                    <p className="text-slate-900 dark:text-white font-bold text-sm mt-1">
                      {app.full_name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Age {app.age_years} yrs • {app.city_location}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{app.email}</p>
                  </td>

                  <td className="px-4 py-3.5">
                    <p className="text-slate-900 dark:text-white font-bold text-xs">{app.job_title}</p>
                    <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5">
                      {app.department}
                    </p>
                    <p className="text-[10px] font-mono text-slate-400 mt-0.5">{app.job_code}</p>
                  </td>

                  <td className="px-4 py-3.5">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {app.current_program} • {app.current_cgpa} CGPA
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                      {app.current_college_name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      10th: {app.tenth_percentage}% • 12th: {app.twelfth_percentage}%
                    </p>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                        app.eligibility_passed
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {app.eligibility_passed ? 'Meets Criteria' : 'Check Criteria'}
                    </span>
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="flex flex-col items-start gap-1">
                      <button
                        type="button"
                        onClick={() => openInspectModal(app, 'resume')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>View Resume</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openInspectModal(app, 'id_document')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>View ID ({Math.round((app.ai_confidence_score || 0) * 100)}%)</span>
                      </button>
                    </div>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className={`badge text-xs ${getCareerStatusBadgeClass(app.status)}`}>
                      {formatCareerStatusLabel(app.status)}
                    </span>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-1">
                      {app.valid_until
                        ? `Valid: ${formatJoiningDateDisplay(app.valid_until)}`
                        : 'Valid Date: Not Set'}
                    </p>
                    {app.hired_employee_id && (
                      <p className="font-mono text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded mt-1 inline-block">
                        Emp ID: {app.hired_employee_id}
                      </p>
                    )}
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openInspectModal(app, 'id_document')}
                        aria-label={`Verify application ${app.application_code}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>{app.status === 'verified' || app.status === 'shortlisted' ? 'Process Hire' : 'Review / Verify'}</span>
                      </button>
                      {pendingDeleteId === app.id ? (
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(app.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(app.id)}
                          aria-label={`Remove application ${app.full_name}`}
                          className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-2 shadow-xs">
              <Briefcase className="w-8 h-8 text-slate-400 mx-auto" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                No career applications yet
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Applications submitted through the public Careers page (/careers) appear here for Resume, ID proof, and academic verification.
              </p>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <Table headers={['Code & Role', 'Department & Location', 'Eligible Colleges & Age', 'Vacancies & CTC', 'Status', 'Action']}>
            {(postingsData?.items ?? []).map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3.5">
                  <span className="font-mono text-[11px] font-black text-brand-700 dark:text-brand-300">
                    {p.job_code}
                  </span>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{p.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{p.employment_type} • {p.experience_range}</p>
                </td>
                <td className="px-4 py-3.5 text-xs">
                  <p className="font-bold text-slate-800 dark:text-slate-100">{p.department}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.location}</p>
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{p.eligible_colleges}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Age: {p.min_age}–{p.max_age} yrs • 10th/12th ≥ {p.min_tenth_percentage}%/{p.min_twelfth_percentage}% • CGPA ≥ {p.min_cgpa}
                  </p>
                </td>
                <td className="px-4 py-3.5 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">{p.openings_count} {p.openings_count === 1 ? 'opening' : 'openings'}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{p.compensation}</p>
                </td>
                <td className="px-4 py-3.5">
                  <span className={`badge text-xs ${p.is_active ? 'badge-success' : 'badge-pending'}`}>
                    {p.is_active ? 'Active' : 'Paused'}
                  </span>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditPostingModal(p)}
                      aria-label={`Edit recruitment ${p.job_code}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={togglePostingMutation.isPending}
                      onClick={() => togglePostingMutation.mutate({ id: p.id, is_active: !p.is_active })}
                      className="btn-secondary text-xs py-1 px-2.5"
                    >
                      {p.is_active ? 'Pause' : 'Activate'}
                    </button>
                    {pendingDeletePostingId === p.id ? (
                      <button
                        type="button"
                        disabled={deletePostingMutation.isPending}
                        onClick={() => deletePostingMutation.mutate(p.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeletePostingId(p.id)}
                        aria-label={`Delete recruitment ${p.job_code}`}
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {/* Full Applicant Details, Resume + ID Document Preview & Verification Modal */}
      {inspectApp &&
        createPortal(
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6">
            <div
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
              onClick={() => setInspectApp(null)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Verify Applicant ${inspectApp.application_code}`}
              className="relative z-10 w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
            >
            <div className="flex-shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-black text-brand-700 dark:text-brand-300">
                    {inspectApp.application_code}
                  </span>
                  <span className={`badge text-xs ${getCareerStatusBadgeClass(inspectApp.status)}`}>
                    {formatCareerStatusLabel(inspectApp.status)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      inspectApp.eligibility_passed
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {inspectApp.eligibility_notes}
                  </span>
                </div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1">
                  {inspectApp.full_name} — {inspectApp.job_title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectApp(null)}
                aria-label="Close applicant modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-5 space-y-5 overflow-y-auto">
              {/* Interactive Hiring Process Stage Strip */}
              <div
                data-testid="admin-hiring-pipeline"
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Hiring Process Pipeline
                  </span>
                  {inspectApp.hired_employee_id && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 font-mono text-[11px] font-black">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      Assigned Employee ID: {inspectApp.hired_employee_id}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {[
                    { step: 1, key: 'pending_verification', label: '1. Submitted' },
                    { step: 2, key: 'verified', label: '2. Verified' },
                    { step: 3, key: 'shortlisted', label: '3. Shortlisted' },
                    { step: 4, key: 'hired', label: '4. Hired & ID Issued' },
                  ].map((stage) => {
                    const rankMap: Record<string, number> = {
                      pending_verification: 1,
                      verified: 2,
                      shortlisted: 3,
                      hired: 4,
                      rejected: 0,
                    };
                    const currentRank = rankMap[inspectApp.status] ?? 1;
                    const isRejected = inspectApp.status === 'rejected';
                    const isCurrent = inspectApp.status === stage.key;
                    const isDone = !isRejected && currentRank > stage.step;
                    return (
                      <div
                        key={stage.key}
                        className={`px-2.5 py-2 rounded-xl border font-bold text-center whitespace-nowrap ${
                          isRejected && stage.step === 2
                            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                            : isCurrent
                              ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-300 dark:border-brand-700 text-brand-700 dark:text-brand-300'
                              : isDone || (isCurrent && stage.step === 4)
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        {isRejected && stage.step === 2 ? 'Rejected at Review' : stage.label}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Steps 1-3 Structured Academic & Personal Profile */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-1.5 text-xs">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <BadgeCheck className="w-3.5 h-3.5 text-brand-600" />
                    <span>Step 1: Personal Details</span>
                  </p>
                  <p className="font-bold text-slate-900 dark:text-white">{inspectApp.full_name}</p>
                  <p className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{inspectApp.email}</span>
                  </p>
                  <p className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{inspectApp.phone}</span>
                  </p>
                  <p className="text-slate-700 dark:text-slate-200 font-semibold">
                    DOB: {inspectApp.date_of_birth} (Age {inspectApp.age_years} yrs)
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">{inspectApp.city_location}</p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-1.5 text-xs">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Step 2: 10th, 12th &amp; Colleges</span>
                  </p>
                  <p className="text-slate-800 dark:text-slate-100 font-bold">
                    10th: {inspectApp.tenth_percentage}% ({inspectApp.tenth_year})
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {inspectApp.tenth_school} • {inspectApp.tenth_board}
                  </p>
                  <p className="text-slate-800 dark:text-slate-100 font-bold pt-1">
                    12th: {inspectApp.twelfth_percentage}% ({inspectApp.twelfth_year})
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {inspectApp.twelfth_college} • {inspectApp.twelfth_stream}
                  </p>
                  {inspectApp.studied_colleges.length > 0 && (
                    <div className="pt-1 border-t border-slate-200/70 dark:border-slate-700">
                      <p className="font-bold text-slate-700 dark:text-slate-200">Studied Institutions:</p>
                      {inspectApp.studied_colleges.map((c, idx) => (
                        <p key={`sc-${idx}`} className="text-[11px] text-slate-500 dark:text-slate-400">
                          • {c.institution_name} ({c.level} {c.year_range})
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-1.5 text-xs">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Step 3: Present College &amp; ID</span>
                  </p>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {inspectApp.current_program} — {inspectApp.current_cgpa} CGPA
                  </p>
                  <p className="text-slate-700 dark:text-slate-200">{inspectApp.current_college_name}</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {inspectApp.specialization} • Class of {inspectApp.graduation_year}
                  </p>
                  {inspectApp.additional_educations.length > 0 && (
                    <div className="pt-1 border-t border-slate-200/70 dark:border-slate-700">
                      <p className="font-bold text-slate-700 dark:text-slate-200">Other Education:</p>
                      {inspectApp.additional_educations.map((ed, idx) => (
                        <p key={`ae-${idx}`} className="text-[11px] text-slate-500 dark:text-slate-400">
                          • {ed.program} ({ed.institution_name}, {ed.score_or_cgpa})
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="pt-1 border-t border-slate-200/70 dark:border-slate-700">
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      {inspectApp.id_type}: <span className="font-mono">{inspectApp.id_number}</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 4: Uploaded Resume & Valid ID Proof Preview */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewDocTab('id_document')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        previewDocTab === 'id_document'
                          ? 'bg-brand-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Valid ID Proof ({inspectApp.id_doc_filename})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDocTab('resume')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        previewDocTab === 'resume'
                          ? 'bg-brand-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Uploaded Resume ({inspectApp.resume_filename})
                    </button>
                  </div>

                  {activeDocUrl && (
                    <a
                      href={activeDocUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      <span>Open / Download File</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                {activeDocUrl && isPdfPreview ? (
                  <iframe
                    title={`Applicant ${previewDocTab} preview`}
                    src={activeDocUrl}
                    className="w-full h-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
                  />
                ) : activeDocUrl && isImagePreview ? (
                  <img
                    src={activeDocUrl}
                    alt={`Applicant ${previewDocTab} for ${inspectApp.full_name}`}
                    className="w-full max-h-56 object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Document attached ({activeDocName}). Use “Open / Download File” to inspect it.
                  </p>
                )}
              </div>

              {/* Admin Verification & Valid Date Controls */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="admin-career-valid-until" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Verification Valid Until Date
                      </label>
                      <div className="flex items-center gap-1">
                        {[
                          { label: '+3M', months: 3 },
                          { label: '+1Y', months: 12 },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => setValidUntil(addMonthsIsoDate(p.months))}
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="admin-career-valid-until"
                        type="date"
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
                        className="input !pl-10"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="admin-career-reason" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Rejection Reason (if rejecting)
                    </label>
                    <input
                      id="admin-career-reason"
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Mismatch in ID document / below academic eligibility..."
                      className="input text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-career-notes" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Admin Verification Notes
                  </label>
                  <input
                    id="admin-career-notes"
                    type="text"
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Verified marksheet/resume, interview slot notes..."
                    className="input text-xs sm:text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoOnboardEmployee}
                    onChange={(e) => setAutoOnboardEmployee(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Automatically generate Employee ID &amp; add to Employees Directory when Hiring</span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={verifyMutation.isPending}
                    onClick={() =>
                      verifyMutation.mutate({
                        id: inspectApp.id,
                        action: 'reject',
                        reason: rejectionReason,
                        admin_notes: adminNotes,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject Application</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={verifyMutation.isPending}
                      onClick={() =>
                        verifyMutation.mutate({
                          id: inspectApp.id,
                          action: 'shortlist',
                          valid_until: validUntil,
                          admin_notes: adminNotes,
                        })
                      }
                      className="btn-secondary text-xs py-2 px-4"
                    >
                      Shortlist Candidate
                    </button>
                    <button
                      type="button"
                      disabled={verifyMutation.isPending}
                      onClick={() =>
                        verifyMutation.mutate({
                          id: inspectApp.id,
                          action: 'verify',
                          valid_until: validUntil,
                          admin_notes: adminNotes,
                        })
                      }
                      className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{verifyMutation.isPending ? 'Saving...' : 'Verify & Approve Applicant'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={verifyMutation.isPending}
                      onClick={() =>
                        verifyMutation.mutate({
                          id: inspectApp.id,
                          action: 'hire',
                          valid_until: validUntil,
                          admin_notes: adminNotes,
                          onboard_employee: autoOnboardEmployee,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <BadgeCheck className="w-4 h-4" />
                      <span>{verifyMutation.isPending ? 'Processing...' : 'Hire & Issue Employee ID'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Create / Edit Recruitment Posting Modal */}
      {showPostingModal &&
        createPortal(
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6">
            <div
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
              onClick={() => setShowPostingModal(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingPostingId ? 'Edit Career Posting' : 'Create Career Posting'}
              className="relative z-10 w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
            >
            <div className="flex-shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {editingPostingId ? 'Edit Career Recruitment' : 'Publish New Career Recruitment'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Configure department role, location, college stream &amp; age rules, academic cutoffs, and responsibilities.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPostingModal(false)}
                aria-label="Close posting modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                savePostingMutation.mutate();
              }}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="post-job-code" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Job Code (blank = auto CXAI-JOB-...)
                    </label>
                    <input
                      id="post-job-code"
                      type="text"
                      disabled={Boolean(editingPostingId)}
                      placeholder="CXAI-JOB-SEC-07"
                      value={newPosting.job_code}
                      onChange={(e) => setNewPosting((p) => ({ ...p, job_code: e.target.value.toUpperCase() }))}
                      className="input text-xs font-mono uppercase disabled:opacity-60"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="post-title" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Role Title *
                    </label>
                    <input
                      id="post-title"
                      type="text"
                      required
                      placeholder="e.g. Cloud Security & Compliance Engineer"
                      value={newPosting.title}
                      onChange={(e) => setNewPosting((p) => ({ ...p, title: e.target.value }))}
                      className="input text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-department" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Department *
                    </label>
                    <input
                      id="post-department"
                      type="text"
                      required
                      placeholder="e.g. Engineering"
                      value={newPosting.department}
                      onChange={(e) => setNewPosting((p) => ({ ...p, department: e.target.value }))}
                      className="input text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-location" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Work Location *
                    </label>
                    <input
                      id="post-location"
                      type="text"
                      required
                      placeholder="Hyderabad, India (Hybrid)"
                      value={newPosting.location}
                      onChange={(e) => setNewPosting((p) => ({ ...p, location: e.target.value }))}
                      className="input text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-employment-type" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Employment Type
                    </label>
                    <select
                      id="post-employment-type"
                      value={newPosting.employment_type}
                      onChange={(e) => setNewPosting((p) => ({ ...p, employment_type: e.target.value }))}
                      className="input text-xs font-semibold"
                    >
                      <option value="Full-Time">Full-Time</option>
                      <option value="Graduate Trainee">Graduate Trainee</option>
                      <option value="Internship">Internship</option>
                      <option value="Contract">Contract</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="post-experience" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Experience Range
                    </label>
                    <input
                      id="post-experience"
                      type="text"
                      placeholder="0-2 Years"
                      value={newPosting.experience_range}
                      onChange={(e) => setNewPosting((p) => ({ ...p, experience_range: e.target.value }))}
                      className="input text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-compensation" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Compensation / CTC
                    </label>
                    <input
                      id="post-compensation"
                      type="text"
                      placeholder="₹6 – ₹12 LPA"
                      value={newPosting.compensation}
                      onChange={(e) => setNewPosting((p) => ({ ...p, compensation: e.target.value }))}
                      className="input text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-openings" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Vacancies (Openings) *
                    </label>
                    <input
                      id="post-openings"
                      type="number"
                      min="1"
                      max="500"
                      required
                      value={newPosting.openings_count}
                      onChange={(e) => setNewPosting((p) => ({ ...p, openings_count: Number(e.target.value) }))}
                      className="input text-xs"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-3">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    College, Age &amp; Academic Eligibility Criteria
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="post-colleges" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Eligible Colleges *
                      </label>
                      <input
                        id="post-colleges"
                        type="text"
                        required
                        placeholder="B.Tech / B.E. / Degree / B.Com Colleges"
                        value={newPosting.eligible_colleges}
                        onChange={(e) => setNewPosting((p) => ({ ...p, eligible_colleges: e.target.value }))}
                        className="input text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="post-degrees" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Eligible Degrees / Streams
                      </label>
                      <input
                        id="post-degrees"
                        type="text"
                        placeholder="B.Tech, Degree, B.Com"
                        value={newPosting.eligible_degrees}
                        onChange={(e) => setNewPosting((p) => ({ ...p, eligible_degrees: e.target.value }))}
                        className="input text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    <div>
                      <label htmlFor="post-min-age" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Min Age
                      </label>
                      <input
                        id="post-min-age"
                        type="number"
                        min="16"
                        max="60"
                        value={newPosting.min_age}
                        onChange={(e) => setNewPosting((p) => ({ ...p, min_age: Number(e.target.value) }))}
                        className="input text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="post-max-age" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Max Age
                      </label>
                      <input
                        id="post-max-age"
                        type="number"
                        min="18"
                        max="70"
                        value={newPosting.max_age}
                        onChange={(e) => setNewPosting((p) => ({ ...p, max_age: Number(e.target.value) }))}
                        className="input text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="post-min-10th" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Min 10th %
                      </label>
                      <input
                        id="post-min-10th"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={newPosting.min_tenth_percentage}
                        onChange={(e) => setNewPosting((p) => ({ ...p, min_tenth_percentage: Number(e.target.value) }))}
                        className="input text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="post-min-12th" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Min 12th %
                      </label>
                      <input
                        id="post-min-12th"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={newPosting.min_twelfth_percentage}
                        onChange={(e) => setNewPosting((p) => ({ ...p, min_twelfth_percentage: Number(e.target.value) }))}
                        className="input text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="post-min-cgpa" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Min CGPA
                      </label>
                      <input
                        id="post-min-cgpa"
                        type="number"
                        min="0"
                        max="10"
                        step="0.1"
                        value={newPosting.min_cgpa}
                        onChange={(e) => setNewPosting((p) => ({ ...p, min_cgpa: Number(e.target.value) }))}
                        className="input text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="post-deadline" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Deadline
                      </label>
                      <input
                        id="post-deadline"
                        type="date"
                        value={newPosting.application_deadline}
                        onChange={(e) => setNewPosting((p) => ({ ...p, application_deadline: e.target.value }))}
                        className="input text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="post-summary" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Role Overview / Summary *
                  </label>
                  <textarea
                    id="post-summary"
                    rows={2}
                    required
                    minLength={10}
                    placeholder="Describe the team impact and scope of the recruitment role..."
                    value={newPosting.summary}
                    onChange={(e) => setNewPosting((p) => ({ ...p, summary: e.target.value }))}
                    className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="post-responsibilities" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Key Responsibilities (one per line)
                    </label>
                    <textarea
                      id="post-responsibilities"
                      rows={3}
                      placeholder="Build FastAPI document services&#10;Write React + TypeScript components"
                      value={newPosting.responsibilitiesText}
                      onChange={(e) => setNewPosting((p) => ({ ...p, responsibilitiesText: e.target.value }))}
                      className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="post-requirements" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Required Qualifications (one per line)
                    </label>
                    <textarea
                      id="post-requirements"
                      rows={3}
                      placeholder="Recognized B.Tech / Degree / B.Com student&#10;Strong fundamentals & problem solving"
                      value={newPosting.requirementsText}
                      onChange={(e) => setNewPosting((p) => ({ ...p, requirementsText: e.target.value }))}
                      className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="post-skills" className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Skills (comma-separated)
                  </label>
                  <input
                    id="post-skills"
                    type="text"
                    placeholder="Python, FastAPI, React, TypeScript, SQL"
                    value={newPosting.skillsText}
                    onChange={(e) => setNewPosting((p) => ({ ...p, skillsText: e.target.value }))}
                    className="input text-xs"
                  />
                </div>
              </div>

              <div className="flex-shrink-0 flex justify-end gap-2 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setShowPostingModal(false)}
                  className="btn-secondary text-xs py-2 px-4"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savePostingMutation.isPending}
                  className="btn-primary text-xs py-2 px-5"
                >
                  {savePostingMutation.isPending
                    ? editingPostingId
                      ? 'Saving Changes...'
                      : 'Publishing...'
                    : editingPostingId
                      ? 'Save Changes'
                      : 'Publish Recruitment'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
