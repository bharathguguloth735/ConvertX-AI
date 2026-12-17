// ConvertXAI — Student Program & Instant ID Verification Modal
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  GraduationCap,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  Loader2,
  Clock,
  ShieldCheck,
  CreditCard,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { SUBSCRIPTION_PLANS } from '@/utils/tools';
import toast from 'react-hot-toast';

interface StudentProgramModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerificationApproved: () => void;
  onProceedToPayment: (studentPlan: any) => void;
  onVerificationSubmitted?: () => void;
  studentStatus?: any;
}

export const StudentProgramModal: React.FC<StudentProgramModalProps> = ({
  isOpen,
  onClose,
  onVerificationApproved,
  onProceedToPayment,
  onVerificationSubmitted,
  studentStatus,
}) => {
  const { user } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stepIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Form fields
  const [studentName, setStudentName] = useState(user?.full_name || user?.username || '');
  const [collegeName, setCollegeName] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');
  const [graduationYear, setGraduationYear] = useState<number>(new Date().getFullYear() + 2);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);

  // Consent & compliance state (must remain above early return so hook count never changes)
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [isUnder18, setIsUnder18] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');

  // Scanning & processing state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scanStepIndex, setScanStepIndex] = useState(0);
  const [verificationResult, setVerificationResult] = useState<any>(null);
  const [showResubmitForm, setShowResubmitForm] = useState(false);

  const scanSteps = [
    'Encrypting and uploading student ID document...',
    'Preparing uploaded student ID preview...',
    'Reading student details & institution fields...',
    'Running duplicate Student ID verification checks...',
    'Sending Student ID application to Admin for review...',
  ];

  // Sync full name when user signs in after initial mount
  useEffect(() => {
    if (user && !studentName.trim()) {
      setStudentName(user.full_name || user.username || '');
    }
  }, [user, isOpen]);

  // Clean up timer and stale verification result when modal closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      if (stepIntervalRef.current) {
        clearInterval(stepIntervalRef.current);
        stepIntervalRef.current = null;
      }
      setIsSubmitting(false);
      setVerificationResult(null);
      setShowResubmitForm(false);
    }
    return () => {
      if (stepIntervalRef.current) {
        clearInterval(stepIntervalRef.current);
        stepIntervalRef.current = null;
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File size exceeds 10MB limit.');
        return;
      }
      setSelectedFile(file);
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setFilePreview(url);
      } else {
        setFilePreview(null);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File size exceeds 10MB limit.');
        return;
      }
      setSelectedFile(file);
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setFilePreview(url);
      } else {
        setFilePreview(null);
      }
    }
  };

  const stopScanProgress = () => {
    if (stepIntervalRef.current) {
      clearInterval(stepIntervalRef.current);
      stepIntervalRef.current = null;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in or create an account first to verify your student status.');
      return;
    }
    if (!selectedFile) {
      toast.error('Please upload your Student ID card.');
      return;
    }
    if (!studentName.trim() || !collegeName.trim() || !studentIdNumber.trim()) {
      toast.error('Please complete all student verification fields.');
      return;
    }
    if (!dpdpConsent) {
      toast.error('Please accept the Data Protection Act Student ID processing consent before continuing.');
      return;
    }
    const trimmedGuardianEmail = guardianEmail.trim();
    const emailDomain = trimmedGuardianEmail.split('@')[1] || '';
    if (isUnder18 && (guardianName.trim().length < 2 || !trimmedGuardianEmail.includes('@') || !emailDomain.includes('.'))) {
      toast.error('Under Data Protection Act Sec. 9, students under 18 require parent/guardian name and email consent.');
      return;
    }

    stopScanProgress();
    setIsSubmitting(true);
    setScanStepIndex(0);

    // Simulate progressive scanning steps only after client-side validation passes
    stepIntervalRef.current = setInterval(() => {
      setScanStepIndex((prev) => (prev < scanSteps.length - 1 ? prev + 1 : prev));
    }, 700);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('student_name', studentName.trim());
    formData.append('college_name', collegeName.trim());
    formData.append('student_id_number', studentIdNumber.trim());
    formData.append('dpdp_consent', 'true');
    if (isUnder18) {
      formData.append('is_under_18', 'true');
      formData.append('guardian_name', guardianName.trim());
      formData.append('guardian_email', trimmedGuardianEmail);
    }
    if (graduationYear) {
      formData.append('graduation_year', graduationYear.toString());
    }

    try {
      const { data } = await apiClient.post('/student/verify-id', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      stopScanProgress();
      setScanStepIndex(scanSteps.length - 1);
      setVerificationResult(data);
      onVerificationSubmitted?.();

      if (data.status === 'approved') {
        toast.success('Student ID verified! ₹99 Student Plan unlocked.');
        onVerificationApproved();
      } else if (data.status === 'pending_review') {
        setShowResubmitForm(false);
        toast('Application sent to Admin. Wait 2 to 4 hours & continue on your Free plan.', { icon: '⏳' });
      } else {
        toast.error(data.message || 'Verification could not be approved.');
      }
    } catch (err: any) {
      stopScanProgress();
      const msg = err.response?.data?.detail || 'Failed to submit student ID. Please try again.';
      toast.error(msg);
      setVerificationResult({
        status: 'rejected',
        message: msg,
      });
    } finally {
      stopScanProgress();
      setIsSubmitting(false);
    }
  };

  const handleClaimOffer = () => {
    const canonicalStudentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'student');
    onClose();
    onProceedToPayment({
      ...(canonicalStudentPlan || {}),
      id: 'student',
      name: 'Student Plan',
      price: 99,
      currency: 'INR',
      period: 'monthly' as const,
      features: canonicalStudentPlan?.features || [
        { label: '100 conversions / month', included: true },
        { label: '5GB cloud storage', included: true },
        { label: '50MB max file size', included: true },
        { label: '100 AI Credits / month', included: true },
        { label: 'Batch Zip processing', included: true },
        { label: 'REST API access', included: false },
      ],
    });
  };

  const resetForm = () => {
    setVerificationResult(null);
    setSelectedFile(null);
    setFilePreview(null);
  };

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto text-slate-800"
      >
        {/* Top Header — Clean seamless surface without horizontal divider */}
        <div className="relative px-4 pt-4 pb-2 sm:px-6 sm:pt-5 sm:pb-2 bg-gradient-to-b from-slate-50/70 to-white flex-shrink-0">
          <button
            onClick={onClose}
            className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 p-2 text-slate-400 hover:text-slate-700 rounded-xl bg-slate-100 hover:bg-slate-200 transition-colors z-10"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-2.5 pr-11">
            <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300/80 shadow-sm whitespace-nowrap shrink-0">
              <GraduationCap className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>SPECIAL STUDENT PROGRAM</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-brand-50 text-brand-700 border border-brand-200 shadow-sm whitespace-nowrap shrink-0">
              ₹99 / month
            </span>
          </div>

          <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight pr-10 leading-snug">
            Verify Student ID & Get Pro for <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-600 via-indigo-600 to-amber-600">₹99</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
            Submit your student ID card for Admin verification (2 to 4 hours). You can continue using your Free plan until Admin approves it and unlocks the ₹99 Student Plan.
          </p>
        </div>

        {/* Content Body — Clean white scrollable body */}
        <div className="px-4 pb-4 pt-2 sm:px-6 sm:pb-6 sm:pt-2.5 space-y-4 sm:space-y-5 overflow-y-auto flex-1 bg-white">
          {/* Result or Existing Pending Review view */}
          {verificationResult || (!showResubmitForm && user && studentStatus?.status === 'pending_review') ? (
            <div className="space-y-6 text-center py-4">
              {verificationResult?.status === 'approved' && (
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-emerald-100 border border-emerald-300 rounded-full flex items-center justify-center mx-auto text-emerald-600 shadow-sm">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">Student ID Verified! 🎉</h3>
                    <p className="text-slate-600 text-sm max-w-md mx-auto mt-1">
                      {verificationResult.message}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 max-w-md mx-auto text-left space-y-2 text-xs text-slate-700">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Student Name:</span>
                      <span className="font-semibold text-slate-900">{verificationResult.student_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">College / University:</span>
                      <span className="font-semibold text-slate-900">{verificationResult.college_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Student Plan Price:</span>
                      <span className="font-bold text-emerald-600">₹99 / month</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Verification Validity:</span>
                      <span className="text-slate-700 font-medium">1 Full Year</span>
                    </div>
                  </div>

                  <button
                    onClick={handleClaimOffer}
                    className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-brand-600 via-indigo-600 to-amber-600 hover:opacity-95 text-white font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 mx-auto"
                  >
                    <CreditCard className="w-5 h-5" />
                    <span>Proceed to ₹99 Checkout</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {(verificationResult?.status === 'pending_review' ||
                (!verificationResult && studentStatus?.status === 'pending_review')) && (
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-amber-100 border border-amber-300 rounded-full flex items-center justify-center mx-auto text-amber-600">
                    <Clock className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">Application Pending Admin Verification</h3>
                    <p className="text-slate-600 text-sm max-w-md mx-auto mt-1">
                      {verificationResult?.message ||
                        'Your Student ID application is pending Admin review. Please wait 2 to 4 hours for verification — Student Plan subscription stays locked until Admin accepts or rejects it. Continue using your Free plan until then.'}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 max-w-md mx-auto text-left space-y-2 text-xs text-slate-700">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Status:</span>
                      <span className="font-bold text-amber-800">Pending Admin Review (2–4 hrs)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Active Access:</span>
                      <span className="font-semibold text-slate-900">Continue Free Plan</span>
                    </div>
                    {(verificationResult?.student_name || studentStatus?.verification_details?.student_name) && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Applicant:</span>
                        <span className="font-semibold text-slate-900">
                          {verificationResult?.student_name || studentStatus?.verification_details?.student_name}
                        </span>
                      </div>
                    )}
                    {(verificationResult?.college_name || studentStatus?.verification_details?.college_name) && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Institution:</span>
                        <span className="font-semibold text-slate-900">
                          {verificationResult?.college_name || studentStatus?.verification_details?.college_name}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-6 py-2.5 rounded-xl text-sm bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-colors shadow-sm cursor-pointer"
                    >
                      Continue Free Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVerificationResult(null);
                        setShowResubmitForm(true);
                      }}
                      className="px-5 py-2.5 rounded-xl text-sm bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Update Submitted ID</span>
                    </button>
                  </div>
                </div>
              )}

              {verificationResult?.status === 'rejected' && (
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-rose-100 border border-rose-300 rounded-full flex items-center justify-center mx-auto text-rose-600">
                    <AlertCircle className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">Verification Incomplete</h3>
                    <p className="text-rose-600 text-sm max-w-md mx-auto mt-1">
                      {verificationResult.message}
                    </p>
                  </div>
                  <button
                    onClick={resetForm}
                    className="px-6 py-2.5 rounded-xl text-sm bg-brand-600 hover:bg-brand-700 text-white font-semibold flex items-center gap-2 mx-auto transition-colors shadow-sm"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Try Again with Clearer Photo</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Upload & Verification Form */
            <form onSubmit={handleSubmit} className="space-y-4">
              {!user && (
                <div className="p-3 sm:px-3.5 sm:py-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-3 shadow-sm">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-medium leading-snug">
                      Sign in or register to link your student discount to your account.
                    </span>
                  </div>
                  <a
                    href={`/login?redirect=${encodeURIComponent(
                      typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard/subscription')
                        ? '/dashboard/subscription?openStudent=true'
                        : '/pricing?tier=student&openStudent=true'
                    )}`}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs whitespace-nowrap transition-all shadow-sm self-end sm:self-auto shrink-0"
                  >
                    Sign In / Register →
                  </a>
                </div>
              )}

              {user && !verificationResult && studentStatus?.status === 'pending_review' && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Your previous ID submission is currently <strong>under review</strong>. You can upload a clearer front photo or text-readable PDF below for instant AI approval.
                  </span>
                </div>
              )}

              {user && !verificationResult && studentStatus?.status === 'rejected' && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    Previous verification was not approved{studentStatus?.verification_details?.rejection_reason ? `: ${studentStatus.verification_details.rejection_reason}` : '.'} Upload a clearer Student ID photo or PDF below.
                  </span>
                </div>
              )}

              {/* File Dropzone */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Upload Student ID Card (Front Photo or PDF)
                </label>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                    selectedFile
                      ? 'border-brand-500 bg-brand-50/40'
                      : 'border-slate-300 hover:border-brand-500 bg-slate-50/70 hover:bg-slate-100/70'
                  }`}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/*,application/pdf"
                    className="hidden"
                  />

                  {filePreview ? (
                    <div className="space-y-3">
                      <div className="relative max-h-40 max-w-xs mx-auto rounded-xl overflow-hidden border border-slate-200 shadow-sm">
                        <img
                          src={filePreview}
                          alt="Student ID Preview"
                          className="w-full h-full object-cover"
                        />
                        {isSubmitting && (
                          <div className="absolute inset-0 bg-brand-900/40 flex items-center justify-center">
                            <div className="w-full h-1 bg-brand-400 animate-pulse shadow-glow absolute top-1/2" />
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-slate-700 font-semibold">{selectedFile?.name}</p>
                    </div>
                  ) : selectedFile ? (
                    <div className="flex items-center justify-center gap-3 text-brand-700">
                      <FileText className="w-8 h-8 text-brand-600" />
                      <div className="text-left">
                        <p className="text-sm font-semibold text-slate-900">{selectedFile.name}</p>
                        <p className="text-xs text-slate-500">
                          {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="w-12 h-12 rounded-xl bg-brand-100 text-brand-600 flex items-center justify-center mx-auto">
                        <Upload className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-medium text-slate-700">
                        Drag and drop your Student ID card, or <span className="text-brand-600 underline font-semibold">browse</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Supports JPEG, PNG, WebP, PDF (Max 10MB)
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Student Details Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Full Name (As printed on ID card)
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-400 text-sm focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    College / University Name
                  </label>
                  <input
                    type="text"
                    required
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="e.g. IIT Delhi, Osmania University"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-400 text-sm focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Roll Number / Student ID
                  </label>
                  <input
                    type="text"
                    required
                    value={studentIdNumber}
                    onChange={(e) => setStudentIdNumber(e.target.value)}
                    placeholder="e.g. 21BCE0412"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-400 text-sm focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Expected Graduation Year
                  </label>
                  <input
                    type="number"
                    min={2023}
                    max={2035}
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(parseInt(e.target.value) || 2026)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-400 text-sm focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Scanning Progress Bar & Text when submitting */}
              {isSubmitting && (
                <div className="p-4 rounded-2xl bg-brand-50 border border-brand-200 space-y-2">
                  <div className="flex items-center gap-2 text-brand-700 text-sm font-semibold">
                    <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
                    <span>{scanSteps[scanStepIndex]}</span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-brand-600 to-indigo-600 transition-all duration-300"
                      style={{ width: `${((scanStepIndex + 1) / scanSteps.length) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Itemized Privacy Notice, Minor Safeguard & Affirmative Consent */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs text-slate-700">
                <p className="font-bold text-slate-900">
                  Data Protection Act Privacy Notice — Student Verification
                </p>
                <p className="leading-relaxed text-slate-600">
                  Your Student ID card, name, roll number, and college are used solely to verify eligibility for the ₹99 Student Plan (valid up to 1 year) and are permanently erased upon account deletion.{' '}
                  <a href="/privacy" className="text-brand-600 font-semibold hover:underline">
                    Privacy Policy
                  </a>
                </p>

                <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                  <input
                    id="student-under-18"
                    type="checkbox"
                    checked={isUnder18}
                    onChange={(e) => setIsUnder18(e.target.checked)}
                    className="mt-0.5 w-6 h-6 min-w-[24px] min-h-[24px] shrink-0 rounded-md border-slate-300 text-brand-600 focus:ring-brand-500 accent-brand-600 cursor-pointer"
                  />
                  <span>
                    I am <strong>under 18 years of age</strong> (Data Protection Act Sec. 9 parent/guardian consent required; analytics &amp; tracking disabled).
                  </span>
                </label>

                {isUnder18 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 pl-6">
                    <input
                      type="text"
                      required={isUnder18}
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      placeholder="Parent / Guardian Full Name *"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900 outline-none focus:border-brand-500"
                    />
                    <input
                      type="email"
                      required={isUnder18}
                      value={guardianEmail}
                      onChange={(e) => setGuardianEmail(e.target.value)}
                      placeholder="Parent / Guardian Email *"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900 outline-none focus:border-brand-500"
                    />
                  </div>
                )}

                <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                  <input
                    id="student-dpdp-consent"
                    type="checkbox"
                    checked={dpdpConsent}
                    onChange={(e) => setDpdpConsent(e.target.checked)}
                    className="mt-0.5 w-6 h-6 min-w-[24px] min-h-[24px] shrink-0 rounded-md border-slate-300 text-brand-600 focus:ring-brand-500 accent-brand-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-800">
                    I give explicit affirmative consent under the <strong>Data Protection Act, 2023</strong> to verify my Student ID for the ₹99 Student Plan, and acknowledge I can withdraw consent or delete my data anytime in Dashboard Settings.
                  </span>
                </label>
              </div>

              {/* Submit CTA */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedFile}
                  className="w-full py-3.5 bg-gradient-to-r from-brand-600 via-indigo-600 to-amber-600 hover:opacity-95 text-white font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Submitting to Admin...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-5 h-5 text-amber-200" />
                      <span>Submit Student ID for Admin Review</span>
                    </>
                  )}
                </button>
              </div>

              {/* Security notice */}
              <div className="flex items-center justify-center gap-2 text-xs text-slate-500 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                <span>Your student ID is securely encrypted and used solely for academic verification.</span>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>,
    document.body
  );
};
