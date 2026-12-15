import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileText,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import {
  addMonthsIsoDate,
  CompanyEmployeeRecord,
  formatJoiningDateDisplay,
  formatVerificationStatusLabel,
  getTodayIsoDate,
  getVerificationStatusBadgeClass,
  validateEmployeeUploadFile,
} from '@/utils/employees';

interface EmployeeInspectModalProps {
  record: CompanyEmployeeRecord;
  validUntil: string;
  onChangeValidUntil: (value: string) => void;
  reason: string;
  onChangeReason: (value: string) => void;
  onClose: () => void;
  onValidateAction: (params: {
    id: string;
    action: 'approve' | 'reject' | 'expire' | 'reset';
    valid_until?: string;
    reason?: string;
  }) => void;
  validating: boolean;
  onUploadDocument: (params: { id: string; file: File; valid_until?: string }) => void;
  uploading: boolean;
}

/**
 * Admin modal to inspect an employee's uploaded ID document, set Valid Until dates,
 * and approve, expire, or reject employee verification credentials.
 */
export const EmployeeInspectModal: React.FC<EmployeeInspectModalProps> = ({
  record,
  validUntil,
  onChangeValidUntil,
  reason,
  onChangeReason,
  onClose,
  onValidateAction,
  validating,
  onUploadDocument,
  uploading,
}) => {
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const baseInspectDocUrl = record.has_document
    ? getDownloadUrlWithToken(
        `${apiClient.defaults.baseURL || '/api'}/admin/employees/${record.id}/document`,
        record.id_document_filename || undefined
      )
    : null;

  const docCacheVersion = record.updated_at || (record.id_document_size ? String(record.id_document_size) : '');
  const inspectDocUrl = baseInspectDocUrl
    ? docCacheVersion
      ? `${baseInspectDocUrl}${baseInspectDocUrl.includes('?') ? '&' : '?'}v=${encodeURIComponent(docCacheVersion)}`
      : baseInspectDocUrl
    : null;

  const isDocPdf =
    Boolean(record.id_document_mime_type?.includes('pdf')) ||
    Boolean(record.id_document_filename?.toLowerCase().endsWith('.pdf'));

  const handleFileSelect = (file: File | null) => {
    if (!file) {
      setUploadFile(null);
      return;
    }
    const err = validateEmployeeUploadFile(file);
    if (err) {
      toast.error(err);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setUploadFile(file);
  };

  const todayIso = getTodayIsoDate();

  const modalMarkup = (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Validate Employee ${record.employee_id}`}
        className="relative z-10 w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black text-slate-900 dark:text-white truncate">
                Validate {record.employee_id} • {record.full_name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {record.role_title} ({record.department}) • Joined {formatJoiningDateDisplay(record.joining_date)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close validation modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Validation Status
              </p>
              <span
                className={`badge mt-1 text-xs ${getVerificationStatusBadgeClass(record.verification_status)}`}
              >
                {formatVerificationStatusLabel(record.verification_status)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Current Valid Date
              </p>
              <p className="text-sm font-black text-slate-900 dark:text-white mt-1">
                {record.valid_until ? formatJoiningDateDisplay(record.valid_until) : 'Not Set'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                AI Confidence Score
              </p>
              <p className="text-sm font-black text-slate-900 dark:text-white mt-1">
                {record.has_document ? `${Math.round((record.ai_confidence_score || 0) * 100)}%` : 'No Document'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {record.has_document
                    ? record.id_document_filename
                    : 'No Employee ID Document Uploaded Yet'}
                </span>
              </div>
              {inspectDocUrl && (
                <a
                  href={inspectDocUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline shrink-0"
                >
                  <span>Open Document</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {inspectDocUrl ? (
              isDocPdf ? (
                <iframe
                  title={`Employee ID Document for ${record.full_name}`}
                  src={inspectDocUrl}
                  className="w-full h-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
                />
              ) : (
                <img
                  src={inspectDocUrl}
                  alt={`Employee ID Document for ${record.full_name}`}
                  className="w-full max-h-48 object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              )
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload an Employee ID card image or PDF below to inspect and verify on-file credentials.
              </p>
            )}

            {record.extracted_text && (
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-slate-200/80 dark:border-slate-700 max-h-20 overflow-y-auto">
                {record.extracted_text}
              </p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700">
              <div className="flex items-center gap-2 min-w-0">
                <input
                  ref={fileInputRef}
                  id="admin-inspect-upload"
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
                  className="sr-only"
                  onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary text-xs py-1.5 px-3 shrink-0"
                >
                  {record.has_document ? 'Replace File' : 'Choose File'}
                </button>
                <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {uploadFile ? uploadFile.name : 'PNG, JPG, WebP, PDF (max 10MB)'}
                </span>
              </div>
              <button
                type="button"
                disabled={!uploadFile || uploading}
                onClick={() => {
                  if (!uploadFile) return;
                  const targetValidUntil = validUntil && validUntil >= todayIso ? validUntil : addMonthsIsoDate(12);
                  onUploadDocument({
                    id: record.id,
                    file: uploadFile,
                    valid_until: targetValidUntil,
                  });
                  setUploadFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="btn-primary text-xs py-1.5 px-3.5 inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload & Auto-Verify'}</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex-1">
                <label
                  htmlFor="admin-validate-valid-until"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                >
                  Valid Until Date *
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-validate-valid-until"
                    type="date"
                    value={validUntil}
                    onChange={(e) => onChangeValidUntil(e.target.value)}
                    className="input !pl-10"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '+6 Months', months: 6 },
                  { label: '+1 Year', months: 12 },
                  { label: '+2 Years', months: 24 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onChangeValidUntil(addMonthsIsoDate(preset.months))}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {validUntil && validUntil < todayIso && (
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
                Selected date is in the past. Choose today or a future Valid Until date (or click +1 Year) before approving.
              </p>
            )}

            <div>
              <label
                htmlFor="admin-validate-reason"
                className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
              >
                Admin Review / Rejection Note (Optional)
              </label>
              <input
                id="admin-validate-reason"
                type="text"
                value={reason}
                onChange={(e) => onChangeReason(e.target.value)}
                placeholder="Reason if rejecting or note about ID validity..."
                className="input text-xs sm:text-sm"
              />
            </div>
          </div>
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={validating || uploading}
              onClick={() =>
                onValidateAction({
                  id: record.id,
                  action: 'reject',
                  reason,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Reject ID</span>
            </button>
            <button
              type="button"
              disabled={validating || uploading}
              onClick={() =>
                onValidateAction({
                  id: record.id,
                  action: 'expire',
                })
              }
              className="btn-secondary text-xs !min-h-[38px] py-1.5 px-3"
            >
              Mark Expired
            </button>
          </div>
          <button
            type="button"
            disabled={validating || uploading}
            onClick={() => {
              if (validUntil && validUntil < todayIso) {
                toast.error('Please select today or a future Valid Until date before approving.');
                return;
              }
              onValidateAction({
                id: record.id,
                action: 'approve',
                valid_until: validUntil || addMonthsIsoDate(12),
              });
            }}
            className="btn-primary text-xs !min-h-[40px] py-2 px-5 inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{validating ? 'Saving...' : 'Approve & Save Valid Date'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalMarkup, document.body) : modalMarkup;
};
