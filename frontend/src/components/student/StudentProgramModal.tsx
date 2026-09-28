// ConvertX AI — Student Program & Instant ID Verification Modal
import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  GraduationCap,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  Sparkles,
  Loader2,
  ShieldCheck,
  CreditCard,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';

interface StudentProgramModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerificationApproved: () => void;
  onProceedToPayment: (studentPlan: any) => void;
}

export const StudentProgramModal: React.FC<StudentProgramModalProps> = ({
  isOpen,
  onClose,
  onVerificationApproved,
  onProceedToPayment,
}) => {
  const { user } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form fields
  const [studentName, setStudentName] = useState(user?.full_name || user?.username || '');
  const [collegeName, setCollegeName] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');
  const [graduationYear, setGraduationYear] = useState<number>(new Date().getFullYear() + 2);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);

  // Scanning & processing state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scanStepIndex, setScanStepIndex] = useState(0);
  const [verificationResult, setVerificationResult] = useState<any>(null);

  const scanSteps = [
    'Encrypting and uploading student ID document...',
    'Enhancing resolution & contrast for character clarity...',
    'Running multi-engine AI OCR text extraction...',
    'Verifying institution credentials & roll number...',
    'Finalizing student discount verification...',
  ];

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

    setIsSubmitting(true);
    setScanStepIndex(0);

    // Simulate progressive scanning steps
    const stepInterval = setInterval(() => {
      setScanStepIndex((prev) => (prev < scanSteps.length - 1 ? prev + 1 : prev));
    }, 700);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('student_name', studentName.trim());
    formData.append('college_name', collegeName.trim());
    formData.append('student_id_number', studentIdNumber.trim());
    if (graduationYear) {
      formData.append('graduation_year', graduationYear.toString());
    }

    try {
      const { data } = await apiClient.post('/student/verify-id', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      clearInterval(stepInterval);
      setScanStepIndex(scanSteps.length - 1);
      setVerificationResult(data);

      if (data.status === 'approved') {
        toast.success('Student ID verified! ₹9 Student Plan unlocked.');
        onVerificationApproved();
      } else if (data.status === 'pending_review') {
        toast('Your ID has been submitted for quick verification.', { icon: '⏳' });
      } else {
        toast.error(data.message || 'Verification could not be approved.');
      }
    } catch (err: any) {
      clearInterval(stepInterval);
      const msg = err.response?.data?.detail || 'Failed to submit student ID. Please try again.';
      toast.error(msg);
      setVerificationResult({
        status: 'rejected',
        message: msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClaimOffer = () => {
    onClose();
    onProceedToPayment({
      id: 'student',
      name: 'Student Plan',
      price: 9,
      currency: 'INR',
      period: 'monthly',
      features: [
        { label: '100 conversions / month', included: true },
        { label: '5GB secure storage', included: true },
        { label: 'All PDF, Image, Video tools', included: true },
        { label: '50 AI requests / month', included: true },
        { label: 'Verified Student Pricing (₹9/mo)', included: true },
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
      className="fixed inset-0 z-[999] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-2xl bg-slate-900 border border-brand-500/30 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto"
      >
        {/* Top Glow & Header — Fixed at modal top, never clipped */}
        <div className="relative p-5 sm:p-6 bg-gradient-to-br from-brand-900/50 via-slate-900 to-slate-900 border-b border-white/10 flex-shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 sm:top-5 sm:right-5 p-2 text-slate-400 hover:text-white rounded-xl bg-white/5 hover:bg-white/10 transition-colors z-10"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 mb-2 pr-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-400/20 text-amber-300 border border-amber-400/30">
              <GraduationCap className="w-3.5 h-3.5" />
              SPECIAL STUDENT PROGRAM
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-brand-500/20 text-brand-300 border border-brand-500/30">
              <Sparkles className="w-3.5 h-3.5" />
              ₹9 / month
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight pr-10">
            Verify Student ID & Get Pro for <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-brand-300 to-accent-300">₹9</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Instant AI OCR verification for college & university students. Upload your student card to unlock all premium tools at ₹9 (regularly ₹99).
          </p>
        </div>

        {/* Content Body — Scrollable inside modal */}
        <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
          {/* Result view */}
          {verificationResult ? (
            <div className="space-y-6 text-center py-4">
              {verificationResult.status === 'approved' && (
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-emerald-500/20 border border-emerald-500/40 rounded-full flex items-center justify-center mx-auto text-emerald-400 shadow-glow">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">Student ID Verified! 🎉</h3>
                    <p className="text-slate-300 text-sm max-w-md mx-auto mt-1">
                      {verificationResult.message}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/5 border border-white/10 max-w-md mx-auto text-left space-y-2 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Student Name:</span>
                      <span className="font-semibold text-white">{verificationResult.student_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">College / University:</span>
                      <span className="font-semibold text-white">{verificationResult.college_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Student Plan Price:</span>
                      <span className="font-bold text-emerald-400">₹9 / month</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Verification Validity:</span>
                      <span className="text-slate-300">1 Full Year</span>
                    </div>
                  </div>

                  <button
                    onClick={handleClaimOffer}
                    className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-brand-500 via-accent-500 to-amber-500 hover:opacity-90 text-white font-bold rounded-2xl shadow-glow transition-all flex items-center justify-center gap-2 mx-auto"
                  >
                    <CreditCard className="w-5 h-5" />
                    <span>Proceed to ₹9 Checkout</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {verificationResult.status === 'pending_review' && (
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-amber-500/20 border border-amber-500/40 rounded-full flex items-center justify-center mx-auto text-amber-400">
                    <Loader2 className="w-8 h-8 animate-spin" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">Application Under Review</h3>
                    <p className="text-slate-300 text-sm max-w-md mx-auto mt-1">
                      {verificationResult.message}
                    </p>
                  </div>
                  <button
                    onClick={onClose}
                    className="btn-secondary px-6 py-2.5 rounded-xl text-sm"
                  >
                    Close & Check Status Later
                  </button>
                </div>
              )}

              {verificationResult.status === 'rejected' && (
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-rose-500/20 border border-rose-500/40 rounded-full flex items-center justify-center mx-auto text-rose-400">
                    <AlertCircle className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">Verification Incomplete</h3>
                    <p className="text-rose-300 text-sm max-w-md mx-auto mt-1">
                      {verificationResult.message}
                    </p>
                  </div>
                  <button
                    onClick={resetForm}
                    className="btn-primary px-6 py-2.5 rounded-xl text-sm flex items-center gap-2 mx-auto"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Try Again with Clearer Photo</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Upload & Verification Form */
            <form onSubmit={handleSubmit} className="space-y-5">
              {!user && (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Please log in or register so your student discount is linked to your account.</span>
                  </div>
                  <a
                    href="/login"
                    className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl text-xs whitespace-nowrap transition-all shadow-md self-end sm:self-auto"
                  >
                    Sign In / Register →
                  </a>
                </div>
              )}

              {/* File Dropzone */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                  Upload Student ID Card (Front Photo or PDF)
                </label>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                    selectedFile
                      ? 'border-brand-400/50 bg-brand-500/10'
                      : 'border-white/10 hover:border-brand-500/40 bg-slate-800/40 hover:bg-slate-800/60'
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
                      <div className="relative max-h-40 max-w-xs mx-auto rounded-xl overflow-hidden border border-white/20 shadow-md">
                        <img
                          src={filePreview}
                          alt="Student ID Preview"
                          className="w-full h-full object-cover"
                        />
                        {isSubmitting && (
                          <div className="absolute inset-0 bg-brand-900/60 flex items-center justify-center">
                            <div className="w-full h-1 bg-brand-400 animate-pulse shadow-glow absolute top-1/2" />
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-brand-300 font-medium">{selectedFile?.name}</p>
                    </div>
                  ) : selectedFile ? (
                    <div className="flex items-center justify-center gap-3 text-brand-300">
                      <FileText className="w-8 h-8" />
                      <div className="text-left">
                        <p className="text-sm font-semibold">{selectedFile.name}</p>
                        <p className="text-xs text-slate-400">
                          {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="w-12 h-12 rounded-xl bg-brand-500/20 text-brand-300 flex items-center justify-center mx-auto">
                        <Upload className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-medium text-slate-200">
                        Drag and drop your Student ID card, or <span className="text-brand-400 underline">browse</span>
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
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Full Name (As printed on ID card)
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    College / University Name
                  </label>
                  <input
                    type="text"
                    required
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="e.g. IIT Delhi, Osmania University"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Roll Number / Student ID
                  </label>
                  <input
                    type="text"
                    required
                    value={studentIdNumber}
                    onChange={(e) => setStudentIdNumber(e.target.value)}
                    placeholder="e.g. 21BCE0412"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Expected Graduation Year
                  </label>
                  <input
                    type="number"
                    min={2023}
                    max={2035}
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(parseInt(e.target.value) || 2026)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none"
                  />
                </div>
              </div>

              {/* Scanning Progress Bar & Text when submitting */}
              {isSubmitting && (
                <div className="p-4 rounded-2xl bg-brand-500/10 border border-brand-500/30 space-y-2">
                  <div className="flex items-center gap-2 text-brand-300 text-sm font-semibold">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{scanSteps[scanStepIndex]}</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-brand-500 to-accent-500 transition-all duration-300"
                      style={{ width: `${((scanStepIndex + 1) / scanSteps.length) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Submit CTA */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedFile}
                  className="w-full py-3.5 bg-gradient-to-r from-brand-500 via-accent-500 to-amber-500 hover:opacity-95 text-white font-bold rounded-2xl shadow-glow transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Scanning ID with AI OCR...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-5 h-5 text-amber-300" />
                      <span>Verify Student ID & Unlock ₹9 Plan</span>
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
