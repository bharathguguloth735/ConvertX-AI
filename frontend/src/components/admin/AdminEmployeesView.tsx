import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BadgeCheck,
  Briefcase,
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  FileCheck2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  SearchCheck,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient, { getUserFriendlyErrorMessage } from '@/api/client';
import { Loading, Table } from './AdminCommon';
import { EmployeeInspectModal } from './EmployeeInspectModal';
import type { AdminEmployeeTabId } from './AdminSidebar';
import {
  addMonthsIsoDate,
  CompanyEmployeeRecord,
  EMPLOYEE_DEPARTMENTS,
  EmployeeStatus,
  EmployeeVerificationStatus,
  formatJoiningDateDisplay,
  formatVerificationStatusLabel,
  getEmployeeStatusBadgeClass,
  getTodayIsoDate,
  getVerificationStatusBadgeClass,
  validateEmployeeUploadFile,
} from '@/utils/employees';

export interface CreateEmployeeFormPayload {
  employee_id: string;
  full_name: string;
  email: string;
  phone: string;
  department: string;
  role_title: string;
  joining_date: string;
  status: EmployeeStatus;
  verification_status: 'unverified' | 'pending_review' | 'verified' | 'rejected';
  valid_until: string;
  notes: string;
}

export type EmployeeViewSection = 'directory' | 'documents';

interface EmployeeListResponse {
  total: number;
  summary: {
    total: number;
    active: number;
    onboarding: number;
    inactive: number;
  };
  verification_summary?: {
    verified: number;
    pending_review: number;
    unverified: number;
    rejected: number;
    expired: number;
    with_documents: number;
  };
  next_employee_id: string;
  items: CompanyEmployeeRecord[];
}

interface AdminValidateLookupResponse {
  found: boolean;
  valid: boolean;
  employee: CompanyEmployeeRecord;
}

interface AdminEmployeesViewProps {
  section?: EmployeeViewSection;
  onNavigateSection?: (tab: AdminEmployeeTabId) => void;
}

const createEmptyForm = (nextId: string): CreateEmployeeFormPayload => ({
  employee_id: nextId || 'CXAI-EMP-001',
  full_name: '',
  email: '',
  phone: '',
  department: EMPLOYEE_DEPARTMENTS[0],
  role_title: 'Software Engineer',
  joining_date: getTodayIsoDate(),
  status: 'active',
  verification_status: 'unverified',
  valid_until: '',
  notes: '',
});

/**
 * Admin-Only Company Employee Workspace inside the Admin Portal sidebar folder:
 * - directory: Employee Directory table, KPI cards, Add/Edit/Delete, quick Validate lookup
 * - documents: ID Documents & Valid Dates compliance tracker
 */
export function AdminEmployeesView({
  section = 'directory',
  onNavigateSection,
}: AdminEmployeesViewProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EmployeeStatus>('all');
  const [verificationFilter, setVerificationFilter] = useState<'all' | EmployeeVerificationStatus>('all');
  const [docsFilter, setDocsFilter] = useState<'attention' | 'with_docs' | 'expired' | 'verified' | 'all'>('attention');

  // Admin Quick ID Validator Panel state
  const [showValidator, setShowValidator] = useState(false);
  const [lookupId, setLookupId] = useState('');
  const [validatingLookup, setValidatingLookup] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<AdminValidateLookupResponse | null>(null);

  // Add / Edit Modal state (+ optional initial ID upload)
  const [modalMode, setModalMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingRecord, setEditingRecord] = useState<CompanyEmployeeRecord | null>(null);
  const [form, setForm] = useState<CreateEmployeeFormPayload>(() => createEmptyForm('CXAI-EMP-001'));
  const [modalDocFile, setModalDocFile] = useState<File | null>(null);
  const modalFileInputRef = useRef<HTMLInputElement>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Validate / Document Preview / Valid Until Date modal state
  const [inspectRecord, setInspectRecord] = useState<CompanyEmployeeRecord | null>(null);
  const [inspectValidUntil, setInspectValidUntil] = useState('');
  const [inspectReason, setInspectReason] = useState('');

  const { data, isLoading } = useQuery<EmployeeListResponse>({
    queryKey: ['admin', 'employees', search, statusFilter, verificationFilter],
    placeholderData: (previousData) => previousData,
    queryFn: async () => {
      const params: Record<string, string | undefined> = {
        search: search.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      };
      if (verificationFilter !== 'all') {
        params.verification_status = verificationFilter;
      }
      const res = await apiClient.get('/admin/employees', { params });
      return res.data;
    },
  });

  const nextAutoId = data?.next_employee_id || 'CXAI-EMP-001';

  useEffect(() => {
    if (modalMode === 'closed' && !inspectRecord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalMode('closed');
        setInspectRecord(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modalMode, inspectRecord]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'logs'] });
  };

  const createMutation = useMutation({
    mutationFn: async ({
      payload,
      docFile,
    }: {
      payload: CreateEmployeeFormPayload;
      docFile: File | null;
    }) => {
      const res = await apiClient.post('/admin/employees', {
        ...payload,
        employee_id: payload.employee_id.trim().toUpperCase() || undefined,
        full_name: payload.full_name.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        valid_until: payload.valid_until.trim() || undefined,
        notes: payload.notes.trim() || undefined,
      });

      let finalEmployee: CompanyEmployeeRecord = res.data?.employee;
      let uploadWarning: string | null = null;
      if (docFile && finalEmployee?.id) {
        const formData = new FormData();
        formData.append('file', docFile);
        if (payload.valid_until.trim()) {
          formData.append('valid_until', payload.valid_until.trim());
        }
        formData.append('auto_verify', payload.verification_status === 'rejected' ? 'false' : 'true');
        try {
          const uploadRes = await apiClient.post(
            `/admin/employees/${finalEmployee.id}/upload-document`,
            formData,
            { headers: { 'Content-Type': 'multipart/form-data' } }
          );
          if (uploadRes.data?.employee) {
            finalEmployee = uploadRes.data.employee;
          }
        } catch (uploadErr) {
          uploadWarning = getUserFriendlyErrorMessage(uploadErr);
        }
      }
      return { message: res.data?.message as string, employee: finalEmployee, uploadWarning };
    },
    onSuccess: (result) => {
      invalidateAll();
      if (result.uploadWarning) {
        toast.error(
          `Employee ${result.employee?.employee_id || ''} added, but ID upload failed: ${result.uploadWarning}. You can upload it from Validate.`
        );
      } else {
        toast.success(result.message || 'Employee added');
      }
      setModalDocFile(null);
      if (modalFileInputRef.current) modalFileInputRef.current.value = '';
      setModalMode('closed');
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<CreateEmployeeFormPayload>;
    }) => apiClient.patch(`/admin/employees/${id}`, payload),
    onSuccess: (res) => {
      invalidateAll();
      if (res.data?.employee) {
        if (inspectRecord?.id === res.data.employee.id) {
          setInspectRecord(res.data.employee);
          setInspectValidUntil(res.data.employee.valid_until || '');
        }
        if (lookupResult?.employee.id === res.data.employee.id) {
          setLookupResult({
            found: true,
            valid: Boolean(res.data.employee.is_valid),
            employee: res.data.employee,
          });
        }
      }
      toast.success(res.data?.message || 'Employee updated');
      setModalMode('closed');
      setEditingRecord(null);
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const validateMutation = useMutation({
    mutationFn: async ({
      id,
      action,
      valid_until,
      reason,
    }: {
      id: string;
      action: 'approve' | 'reject' | 'expire' | 'reset';
      valid_until?: string;
      reason?: string;
    }) =>
      apiClient.post(`/admin/employees/${id}/validate`, {
        action,
        valid_until: valid_until ?? undefined,
        reason: reason?.trim() || undefined,
        activate_employee: true,
      }),
    onSuccess: (res) => {
      invalidateAll();
      if (res.data?.employee) {
        if (lookupResult?.employee.id === res.data.employee.id) {
          setLookupResult({
            found: true,
            valid: Boolean(res.data.employee.is_valid),
            employee: res.data.employee,
          });
        }
      }
      setInspectRecord(null);
      setInspectValidUntil('');
      setInspectReason('');
      toast.success(res.data?.message || 'Employee validation updated');
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const adminUploadMutation = useMutation({
    mutationFn: async ({
      id,
      file,
      valid_until,
    }: {
      id: string;
      file: File;
      valid_until?: string;
    }) => {
      const formData = new FormData();
      formData.append('file', file);
      if (valid_until?.trim()) {
        formData.append('valid_until', valid_until.trim());
      }
      formData.append('auto_verify', 'true');
      return apiClient.post(`/admin/employees/${id}/upload-document`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: (res) => {
      invalidateAll();
      if (res.data?.employee) {
        setInspectRecord(res.data.employee);
        setInspectValidUntil(res.data.employee.valid_until || '');
        if (lookupResult?.employee.id === res.data.employee.id) {
          setLookupResult({
            found: true,
            valid: Boolean(res.data.employee.is_valid),
            employee: res.data.employee,
          });
        }
      }
      toast.success(res.data?.message || 'Employee ID document uploaded');
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => ({
      data: (await apiClient.delete(`/admin/employees/${id}`)).data,
      id,
    }),
    onSuccess: ({ data: resData, id }) => {
      invalidateAll();
      toast.success(resData?.message || 'Employee removed');
      setPendingDeleteId(null);
      if (inspectRecord?.id === id) setInspectRecord(null);
      if (lookupResult?.employee.id === id) setLookupResult(null);
    },
    onError: (err) => toast.error(getUserFriendlyErrorMessage(err)),
  });

  const openCreateModal = () => {
    setEditingRecord(null);
    setModalDocFile(null);
    if (modalFileInputRef.current) modalFileInputRef.current.value = '';
    setForm(createEmptyForm(nextAutoId));
    setModalMode('create');
  };

  const openEditModal = (emp: CompanyEmployeeRecord) => {
    setEditingRecord(emp);
    setModalDocFile(null);
    if (modalFileInputRef.current) modalFileInputRef.current.value = '';
    const editableVer =
      emp.raw_verification_status === 'verified' ||
      emp.raw_verification_status === 'pending_review' ||
      emp.raw_verification_status === 'rejected'
        ? emp.raw_verification_status
        : emp.verification_status === 'verified' || emp.verification_status === 'expired'
          ? 'verified'
          : emp.verification_status === 'pending_review' || emp.verification_status === 'rejected'
            ? emp.verification_status
            : 'unverified';

    setForm({
      employee_id: emp.employee_id,
      full_name: emp.full_name,
      email: emp.email,
      phone: emp.phone,
      department: emp.department || 'Engineering',
      role_title: emp.role_title || 'Team Member',
      joining_date: emp.joining_date || getTodayIsoDate(),
      status: emp.status,
      verification_status: editableVer,
      valid_until: emp.valid_until || '',
      notes: emp.notes || '',
    });
    setModalMode('edit');
  };

  const openInspectModal = (emp: CompanyEmployeeRecord) => {
    const todayIso = getTodayIsoDate();
    const hasActiveValidUntil = Boolean(emp.valid_until && emp.valid_until >= todayIso && !emp.is_expired);
    setInspectRecord(emp);
    setInspectValidUntil(hasActiveValidUntil && emp.valid_until ? emp.valid_until : addMonthsIsoDate(12));
    setInspectReason(emp.rejection_reason || '');
  };

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (modalMode === 'create') {
      createMutation.mutate({ payload: form, docFile: modalDocFile });
    } else if (modalMode === 'edit' && editingRecord) {
      updateMutation.mutate({
        id: editingRecord.id,
        payload: {
          employee_id: form.employee_id.trim().toUpperCase(),
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          department: form.department.trim(),
          role_title: form.role_title.trim(),
          joining_date: form.joining_date,
          status: form.status,
          verification_status: form.verification_status,
          valid_until: form.valid_until,
          notes: form.notes.trim(),
        },
      });
    }
  };

  const handleModalFileSelect = (file: File | null) => {
    if (!file) {
      setModalDocFile(null);
      return;
    }
    const err = validateEmployeeUploadFile(file);
    if (err) {
      toast.error(err);
      if (modalFileInputRef.current) modalFileInputRef.current.value = '';
      return;
    }
    setModalDocFile(file);
  };

  const lookupEmployeeId = async (targetId: string) => {
    const cleanId = targetId.trim().toUpperCase();
    if (!cleanId) {
      setLookupError('Enter an Employee ID to validate (e.g. CXAI-EMP-001).');
      return;
    }

    setLookupId(cleanId);
    setValidatingLookup(true);
    setLookupError(null);
    try {
      const res = await apiClient.get('/admin/employees/validate', {
        params: { employee_id: cleanId },
      });
      setLookupResult(res.data);
    } catch (err) {
      setLookupResult(null);
      setLookupError(getUserFriendlyErrorMessage(err));
    } finally {
      setValidatingLookup(false);
    }
  };

  const handleAdminValidateLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupEmployeeId(lookupId);
  };

  if (isLoading && !data) {
    return <Loading />;
  }

  const summary = data?.summary ?? { total: 0, active: 0, onboarding: 0, inactive: 0 };
  const verSummary = data?.verification_summary ?? {
    verified: 0,
    pending_review: 0,
    unverified: 0,
    rejected: 0,
    expired: 0,
    with_documents: 0,
  };
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const docsFilteredItems = (data?.items ?? []).filter((emp) => {
    if (docsFilter === 'with_docs') return Boolean(emp.has_document);
    if (docsFilter === 'expired') return emp.verification_status === 'expired' || Boolean(emp.is_expired);
    if (docsFilter === 'verified') return emp.verification_status === 'verified' && !emp.is_expired;
    if (docsFilter === 'attention') {
      return (
        emp.verification_status === 'pending_review' ||
        emp.verification_status === 'unverified' ||
        emp.verification_status === 'rejected' ||
        emp.verification_status === 'expired' ||
        Boolean(emp.is_expired)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {section === 'documents' ? (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
                <span>ID Docs &amp; Valid Dates</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Review employee ID uploads, inspect expiration timelines, and approve or renew Valid Until dates.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateSection?.('employees')}
                className="btn-primary text-xs !min-h-[38px] py-1.5 px-3.5"
              >
                Full Directory
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                ID Docs Uploaded
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {verSummary.with_documents}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Verified Valid
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {verSummary.verified}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Pending Review
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {verSummary.pending_review}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Expired Credentials
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {verSummary.expired}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'attention', label: 'Needs Attention' },
                { id: 'with_docs', label: 'With Uploaded Docs' },
                { id: 'verified', label: 'Verified Valid' },
                { id: 'expired', label: 'Expired' },
                { id: 'all', label: 'All Employees' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDocsFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  docsFilter === f.id
                    ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {docsFilteredItems.length ? (
            <Table
              headers={['Employee ID & Name', 'Verification', 'Valid Until Date', 'Document', 'Actions']}
            >
              {docsFilteredItems.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3.5">
                    <span className="inline-block font-mono text-[11px] font-black text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800/70 px-2 py-0.5 rounded-md">
                      {emp.employee_id}
                    </span>
                    <p className="text-slate-900 dark:text-white font-bold text-sm mt-1">{emp.full_name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{emp.email}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`badge text-xs ${getVerificationStatusBadgeClass(emp.verification_status)}`}>
                      {formatVerificationStatusLabel(emp.verification_status)}
                    </span>
                    {emp.has_document && typeof emp.ai_confidence_score === 'number' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Confidence: {Math.round(emp.ai_confidence_score * 100)}%
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {emp.valid_until ? formatJoiningDateDisplay(emp.valid_until) : 'Not Set'}
                    </p>
                    {emp.days_until_expiry != null && (
                      <span className="block text-[10px] font-mono text-slate-400">
                        {emp.is_expired ? `Expired (${emp.valid_until})` : `${emp.days_until_expiry}d left`}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openInspectModal(emp)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {emp.has_document ? <Eye className="w-3.5 h-3.5 shrink-0" /> : <Upload className="w-3.5 h-3.5 shrink-0" />}
                      <span>{emp.has_document ? emp.id_document_filename || 'View Doc' : 'Upload ID'}</span>
                    </button>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap">
                      <button
                        type="button"
                        disabled={validateMutation.isPending}
                        onClick={() =>
                          validateMutation.mutate({
                            id: emp.id,
                            action: 'approve',
                            valid_until: addMonthsIsoDate(12),
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Renew +1Y
                      </button>
                      <button
                        type="button"
                        onClick={() => openInspectModal(emp)}
                        className="btn-secondary text-xs py-1 px-2.5 whitespace-nowrap shrink-0"
                      >
                        Set Date
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-8 text-center">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                No employees match the selected document/validity filter
              </p>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Header & Admin-Only Primary Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <BadgeCheck className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
                <span>Company Employees</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Admin-only workspace to onboard employees, upload ID documents, verify Employee IDs, and manage Valid Until dates.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowValidator((prev) => !prev)}
                aria-expanded={showValidator}
                className="btn-secondary text-xs !min-h-[38px] py-1.5 px-3.5 inline-flex items-center gap-1.5"
              >
                <SearchCheck className="w-3.5 h-3.5" />
                <span>Validate Employee ID</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="btn-primary text-xs !min-h-[38px] py-1.5 px-4 inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Employee</span>
              </button>
            </div>
          </div>

          {/* Admin Quick Employee ID Validation Drawer */}
          {showValidator && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-brand-200 dark:border-brand-800/70 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    <span>Admin Employee ID Validator</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Look up any Employee ID to inspect validation status, attached document, and Valid Until date.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowValidator(false)}
                  aria-label="Close validator panel"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAdminValidateLookup} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  aria-label="Employee ID to validate"
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value.toUpperCase())}
                  placeholder="Enter Employee ID (e.g. CXAI-EMP-001)"
                  className="input font-mono font-bold uppercase text-xs sm:text-sm flex-1"
                />
                <button
                  type="submit"
                  disabled={validatingLookup}
                  className="btn-primary text-xs px-5 py-2 inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{validatingLookup ? 'Checking...' : 'Check ID'}</span>
                </button>
              </form>

              {Boolean(data?.items?.length) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">Quick select:</span>
                  {data?.items.slice(0, 6).map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => void lookupEmployeeId(emp.employee_id)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/50 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {emp.employee_id}
                    </button>
                  ))}
                </div>
              )}

              {lookupError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{lookupError}</span>
                </div>
              )}

              {lookupResult && (
                <div
                  data-testid="admin-employee-validation-result"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black text-brand-700 dark:text-brand-300">
                        {lookupResult.employee.employee_id}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {lookupResult.employee.full_name}
                      </span>
                      <span
                        className={`badge text-[11px] ${getVerificationStatusBadgeClass(
                          lookupResult.employee.verification_status
                        )}`}
                      >
                        {lookupResult.valid
                          ? 'Valid Credential'
                          : formatVerificationStatusLabel(lookupResult.employee.verification_status)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {lookupResult.employee.role_title} • {lookupResult.employee.department} • Valid Until:{' '}
                      <span className="font-bold">
                        {lookupResult.employee.valid_until
                          ? formatJoiningDateDisplay(lookupResult.employee.valid_until)
                          : 'Not Set'}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={validateMutation.isPending}
                      onClick={() =>
                        validateMutation.mutate({
                          id: lookupResult.employee.id,
                          action: 'approve',
                          valid_until: addMonthsIsoDate(12),
                        })
                      }
                      className="btn-primary text-xs !min-h-[36px] py-1.5 px-3 inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve (+1 Year)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openInspectModal(lookupResult.employee)}
                      className="btn-secondary text-xs !min-h-[36px] py-1.5 px-3 shrink-0"
                    >
                      Inspect &amp; Set Valid Date
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Employees
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{summary.total}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Active Team
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{summary.active}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Onboarding
              </p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{summary.onboarding}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Verified / Pending
              </p>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                {verSummary.verified}{' '}
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                  / {verSummary.pending_review} pend
                </span>
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs col-span-2 lg:col-span-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                Next Auto ID
              </p>
              <p className="text-lg sm:text-xl font-black font-mono text-slate-900 dark:text-white mt-1 truncate">
                {nextAutoId}
              </p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search employees"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by ID (CXAI-EMP-...), name, email, phone, or dept..."
                className="input !pl-10 text-xs sm:text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'active', 'onboarding', 'inactive'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize border transition-colors cursor-pointer ${
                      statusFilter === st
                        ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter by verification status"
                value={verificationFilter}
                onChange={(e) => setVerificationFilter(e.target.value as 'all' | EmployeeVerificationStatus)}
                className="input !w-auto text-xs py-1.5 px-3 font-semibold"
              >
                <option value="all">All Validation</option>
                <option value="verified">Verified</option>
                <option value="pending_review">Pending Review</option>
                <option value="expired">Expired</option>
                <option value="rejected">Rejected</option>
                <option value="unverified">Unverified</option>
              </select>
            </div>
          </div>

          {/* Directory Table */}
          {data?.items?.length ? (
            <Table
              headers={[
                'Employee ID & Name',
                'Contact Details',
                'Department & Joining',
                'Valid Date & Status',
                'ID Document',
                'Actions',
              ]}
            >
              {data.items.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 flex-nowrap">
                      <span className="inline-block font-mono text-[11px] font-black text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800/70 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
                        {emp.employee_id}
                      </span>
                      <span className={`badge capitalize text-[10px] whitespace-nowrap shrink-0 ${getEmployeeStatusBadgeClass(emp.status)}`}>
                        {emp.status}
                      </span>
                    </div>
                    <p className="text-slate-900 dark:text-white font-bold text-sm mt-1">{emp.full_name}</p>
                  </td>

                  <td className="px-4 py-3.5">
                    <p className="text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{emp.email}</span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 flex items-center gap-1.5 whitespace-nowrap">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{emp.phone || '—'}</span>
                    </p>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <p className="text-slate-900 dark:text-slate-100 text-xs font-bold">{emp.role_title}</p>
                    <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{emp.department}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Joined {formatJoiningDateDisplay(emp.joining_date)}
                    </p>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className={`badge text-[11px] ${getVerificationStatusBadgeClass(emp.verification_status)}`}>
                        {formatVerificationStatusLabel(emp.verification_status)}
                      </span>
                      {emp.has_document && typeof emp.ai_confidence_score === 'number' && (
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {Math.round(emp.ai_confidence_score * 100)}%
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs font-bold mt-1 ${
                        emp.is_expired
                          ? 'text-rose-600 dark:text-rose-400'
                          : emp.valid_until
                            ? 'text-slate-800 dark:text-slate-100'
                            : 'text-slate-400'
                      }`}
                    >
                      {emp.valid_until ? `Valid: ${formatJoiningDateDisplay(emp.valid_until)}` : 'Valid Date: Not Set'}
                    </p>
                    {emp.days_until_expiry != null && (
                      <span className="block text-[10px] font-mono text-slate-400">
                        {emp.is_expired
                          ? `Expired (${emp.valid_until})`
                          : `${emp.days_until_expiry}d left (${emp.valid_until})`}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {emp.has_document ? (
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => openInspectModal(emp)}
                          aria-label={`View document for ${emp.full_name}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>View Doc</span>
                        </button>
                        <p className="text-[10px] text-slate-400 truncate max-w-[140px]">
                          {emp.id_document_filename}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openInspectModal(emp)}
                        aria-label={`Upload document for ${emp.full_name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Upload ID</span>
                      </button>
                    )}
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap">
                      {emp.status === 'onboarding' && (
                        <button
                          type="button"
                          disabled={updateMutation.isPending}
                          onClick={() => updateMutation.mutate({ id: emp.id, payload: { status: 'active' } })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Activate</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openInspectModal(emp)}
                        aria-label={`Validate ${emp.full_name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Validate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(emp)}
                        aria-label={`Edit ${emp.full_name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Edit3 className="w-3.5 h-3.5 shrink-0" />
                        <span>Edit</span>
                      </button>
                      {pendingDeleteId === emp.id ? (
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(emp.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            aria-label={`Cancel removal of ${emp.full_name}`}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(emp.id)}
                          aria-label={`Remove ${emp.full_name}`}
                          className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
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
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-3 shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800/70 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto">
                <Users className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">No matching employees yet</h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Add employees securely from the Admin Portal with an auto-generated or custom Employee ID, ID card upload, and Valid Until date.
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="btn-primary inline-flex items-center gap-1.5 text-xs px-4 py-2"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add First Employee</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Validate, Inspect ID Document & Set Valid Date Modal */}
      {inspectRecord && (
        <EmployeeInspectModal
          record={inspectRecord}
          validUntil={inspectValidUntil}
          onChangeValidUntil={setInspectValidUntil}
          reason={inspectReason}
          onChangeReason={setInspectReason}
          onClose={() => setInspectRecord(null)}
          onValidateAction={(params) => validateMutation.mutate(params)}
          validating={validateMutation.isPending}
          onUploadDocument={(params) => adminUploadMutation.mutate(params)}
          uploading={adminUploadMutation.isPending}
        />
      )}

      {/* Add / Edit Employee Modal */}
      {modalMode !== 'closed' &&
        createPortal(
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setModalMode('closed')}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={modalMode === 'create' ? 'Add Employee' : 'Edit Employee'}
              className="relative z-10 w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                    <BadgeCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-900 dark:text-white">
                      {modalMode === 'create' ? 'Add Company Employee' : `Edit ${editingRecord?.employee_id}`}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Auto-assign or customize the Employee ID, profile details, ID upload, and Valid Until date.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalMode('closed')}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitModal} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 p-5 space-y-4 overflow-y-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="admin-emp-id" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Employee ID *
                        </label>
                        {modalMode === 'create' && (
                          <button
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, employee_id: nextAutoId }))}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Auto</span>
                          </button>
                        )}
                      </div>
                      <input
                        id="admin-emp-id"
                        type="text"
                        required
                        value={form.employee_id}
                        onChange={(e) => setForm((prev) => ({ ...prev, employee_id: e.target.value.toUpperCase() }))}
                        className="input font-mono font-bold uppercase"
                      />
                    </div>

                    <div>
                      <label htmlFor="admin-emp-name" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Full Name *
                      </label>
                      <input
                        id="admin-emp-name"
                        type="text"
                        required
                        value={form.full_name}
                        onChange={(e) => setForm((prev) => ({ ...prev, full_name: e.target.value }))}
                        placeholder="Employee full name"
                        className="input"
                      />
                    </div>

                    <div>
                      <label htmlFor="admin-emp-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Email *
                      </label>
                      <input
                        id="admin-emp-email"
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                        placeholder="employee@convertxai.com"
                        className="input"
                      />
                    </div>

                    <div>
                      <label htmlFor="admin-emp-phone" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Phone *
                      </label>
                      <input
                        id="admin-emp-phone"
                        type="tel"
                        required
                        value={form.phone}
                        onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                        placeholder="+91 98765 43210"
                        className="input"
                      />
                    </div>

                    <div>
                      <label htmlFor="admin-emp-joining" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Joining Date *
                      </label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="admin-emp-joining"
                          type="date"
                          required
                          value={form.joining_date}
                          onChange={(e) => setForm((prev) => ({ ...prev, joining_date: e.target.value }))}
                          className="input !pl-10"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="admin-emp-status" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Status
                      </label>
                      <select
                        id="admin-emp-status"
                        value={form.status}
                        onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value as EmployeeStatus }))}
                        className="input"
                      >
                        <option value="active">Active</option>
                        <option value="onboarding">Onboarding</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="admin-emp-verification" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Validation Status
                      </label>
                      <select
                        id="admin-emp-verification"
                        value={form.verification_status}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            verification_status: e.target.value as CreateEmployeeFormPayload['verification_status'],
                          }))
                        }
                        className="input"
                      >
                        <option value="unverified">Unverified</option>
                        <option value="pending_review">Pending Review</option>
                        <option value="verified">Verified</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="admin-emp-valid-until" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Valid Until Date
                      </label>
                      <input
                        id="admin-emp-valid-until"
                        type="date"
                        value={form.valid_until}
                        onChange={(e) => setForm((prev) => ({ ...prev, valid_until: e.target.value }))}
                        className="input"
                      />
                    </div>

                    <div>
                      <label htmlFor="admin-emp-dept" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Department
                      </label>
                      <select
                        id="admin-emp-dept"
                        value={form.department}
                        onChange={(e) => setForm((prev) => ({ ...prev, department: e.target.value }))}
                        className="input"
                      >
                        {EMPLOYEE_DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="admin-emp-role" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Role / Designation
                      </label>
                      <div className="relative">
                        <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="admin-emp-role"
                          type="text"
                          value={form.role_title}
                          onChange={(e) => setForm((prev) => ({ ...prev, role_title: e.target.value }))}
                          className="input !pl-10"
                        />
                      </div>
                    </div>

                    {modalMode === 'create' && (
                      <div className="sm:col-span-2">
                        <label htmlFor="admin-emp-doc-upload" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Upload ID Card / Proof Document (Optional)
                        </label>
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 px-3.5 py-2.5">
                          <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                            {modalDocFile ? modalDocFile.name : 'PNG, JPG, WebP, or PDF (max 10MB)'}
                          </span>
                          <input
                            ref={modalFileInputRef}
                            id="admin-emp-doc-upload"
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
                            className="sr-only"
                            onChange={(e) => handleModalFileSelect(e.target.files?.[0] || null)}
                          />
                          <button
                            type="button"
                            onClick={() => modalFileInputRef.current?.click()}
                            className="btn-secondary text-xs !min-h-[34px] py-1 px-3 shrink-0"
                          >
                            {modalDocFile ? 'Change File' : 'Attach File'}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <label htmlFor="admin-emp-notes" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Notes (Optional)
                      </label>
                      <textarea
                        id="admin-emp-notes"
                        rows={2}
                        value={form.notes}
                        onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                        placeholder="Location, reporting manager, or onboarding details..."
                        className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                      />
                    </div>
                  </div>
                </div>

                <div className="shrink-0 flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setModalMode('closed')}
                    className="btn-secondary text-xs !min-h-[38px] py-2 px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="btn-primary text-xs !min-h-[38px] py-2 px-5"
                  >
                    {isSaving
                      ? 'Saving...'
                      : modalMode === 'create'
                        ? 'Save Employee'
                        : 'Update Employee'}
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
