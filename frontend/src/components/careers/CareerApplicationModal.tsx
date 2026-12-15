import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  GraduationCap,
  MapPin,
  Plus,
  School,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient, { getUserFriendlyErrorMessage } from '@/api/client';
import {
  AdditionalEducationEntry,
  CAREER_ID_PROOF_TYPES,
  CAREER_PROGRAM_OPTIONS,
  CareerApplicationRecord,
  CareerPostingRecord,
  computeAgeFromDobClient,
  StudiedCollegeEntry,
  validateCareerResumeFile,
} from '@/utils/careers';
import { validateEmployeeUploadFile } from '@/utils/employees';

interface CareerApplicationModalProps {
  posting: CareerPostingRecord;
  onClose: () => void;
}

const STEP_LABELS = [
  { step: 1, title: 'Personal Details', icon: User },
  { step: 2, title: '10th & 12th Marks', icon: School },
  { step: 3, title: 'College & CGPA', icon: GraduationCap },
  { step: 4, title: 'Resume & Valid ID', icon: ShieldCheck },
] as const;

/**
 * 4-Step Enterprise Job Application Modal:
 * Step 1: Personal details & DOB/Age check
 * Step 2: 10th % + 12th % + Studied Colleges list
 * Step 3: Present College (B.Tech / Degree / B.Com), CGPA & Other Education
 * Step 4: Resume upload, Valid ID proof upload & Candidate Summary Review
 */
export const CareerApplicationModal: React.FC<CareerApplicationModalProps> = ({
  posting,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<CareerApplicationRecord | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  // Step 1: Personal Details
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [cityLocation, setCityLocation] = useState('');

  // Step 2: 10th, 12th & Studied Colleges
  const [tenthSchool, setTenthSchool] = useState('');
  const [tenthBoard, setTenthBoard] = useState('CBSE / State Board');
  const [tenthYear, setTenthYear] = useState('2020');
  const [tenthPercentage, setTenthPercentage] = useState('');

  const [twelfthCollege, setTwelfthCollege] = useState('');
  const [twelfthStream, setTwelfthStream] = useState('MPC / Science');
  const [twelfthYear, setTwelfthYear] = useState('2022');
  const [twelfthPercentage, setTwelfthPercentage] = useState('');

  const [studiedColleges, setStudiedColleges] = useState<StudiedCollegeEntry[]>([
    { institution_name: '', level: '12th / Junior College', location: '', year_range: '2020-2022' },
  ]);

  // Step 3: Present College & Other Educational Details
  const [currentProgram, setCurrentProgram] = useState<string>(CAREER_PROGRAM_OPTIONS[0]);
  const [currentCollegeName, setCurrentCollegeName] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [graduationYear, setGraduationYear] = useState('2026');
  const [currentCgpa, setCurrentCgpa] = useState('');
  const [additionalEducations, setAdditionalEducations] = useState<AdditionalEducationEntry[]>([]);

  // Step 4: Resume, Valid ID & Details
  const [idType, setIdType] = useState<string>(CAREER_ID_PROOF_TYPES[0]);
  const [idNumber, setIdNumber] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [coverNote, setCoverNote] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [idDocFile, setIdDocFile] = useState<File | null>(null);
  const [guardianName, setGuardianName] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [dpdpConsent, setDpdpConsent] = useState(false);

  const resumeInputRef = useRef<HTMLInputElement>(null);
  const idDocInputRef = useRef<HTMLInputElement>(null);

  const computedAge = computeAgeFromDobClient(dateOfBirth);
  const isUnder18 = computedAge != null && computedAge < 18;
  const ageMatchesCriteria =
    computedAge != null && computedAge >= posting.min_age && computedAge <= posting.max_age;

  const handleAddStudiedCollege = () => {
    setStudiedColleges((prev) => [
      ...prev,
      { institution_name: '', level: 'Undergraduate / Prior College', location: '', year_range: '' },
    ]);
  };

  const handleAddOtherEducation = () => {
    setAdditionalEducations((prev) => [
      ...prev,
      { program: '', institution_name: '', score_or_cgpa: '', year: '' },
    ]);
  };

  const validateCurrentStep = (): boolean => {
    setStepError(null);
    if (step === 1) {
      if (fullName.trim().length < 2) {
        setStepError('Please enter your full name (at least 2 characters).');
        return false;
      }
      if (!email.includes('@') || email.trim().length < 5) {
        setStepError('Please enter a valid email address.');
        return false;
      }
      if (phone.replace(/\D/g, '').length < 7) {
        setStepError('Please enter a valid phone number.');
        return false;
      }
      if (!dateOfBirth || computedAge == null || computedAge < 16 || computedAge > 75) {
        setStepError('Please enter a valid Date of Birth (applicant must be 16-75 years old).');
        return false;
      }
      if (isUnder18 && (guardianName.trim().length < 2 || !guardianEmail.includes('@'))) {
        setStepError('Under DPDP Act Section 9, applicants under 18 years require parent or legal guardian name and email.');
        return false;
      }
      if (cityLocation.trim().length < 2) {
        setStepError('Please enter your current city / location.');
        return false;
      }
      return true;
    }

    if (step === 2) {
      const p10 = Number(tenthPercentage);
      const p12 = Number(twelfthPercentage);
      if (!tenthSchool.trim() || !tenthYear.trim() || Number.isNaN(p10) || p10 < 0 || p10 > 100) {
        setStepError('Please complete 10th school name, passing year, and valid 10th percentage (0-100).');
        return false;
      }
      if (!twelfthCollege.trim() || !twelfthYear.trim() || Number.isNaN(p12) || p12 < 0 || p12 > 100) {
        setStepError('Please complete 12th/Inter college name, year, and valid 12th percentage (0-100).');
        return false;
      }
      return true;
    }

    if (step === 3) {
      const cgpaNum = Number(currentCgpa);
      if (!currentProgram.trim() || currentCollegeName.trim().length < 2 || !graduationYear.trim()) {
        setStepError('Please complete your Present Program (B.Tech/Degree/B.Com), College Name, and Graduation Year.');
        return false;
      }
      if (!currentCgpa.trim() || Number.isNaN(cgpaNum) || cgpaNum < 0 || cgpaNum > 10) {
        setStepError('Please enter a valid CGPA on a 0.0 to 10.0 scale.');
        return false;
      }
      return true;
    }

    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev));
  };

  const handleBack = () => {
    setStepError(null);
    setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev));
  };

  const handleResumeSelect = (file: File | null) => {
    if (!file) {
      setResumeFile(null);
      return;
    }
    const err = validateCareerResumeFile(file);
    if (err) {
      setStepError(err);
      toast.error(err);
      return;
    }
    setStepError(null);
    setResumeFile(file);
  };

  const handleIdDocSelect = (file: File | null) => {
    if (!file) {
      setIdDocFile(null);
      return;
    }
    const err = validateEmployeeUploadFile(file);
    if (err) {
      setStepError(err);
      toast.error(err);
      return;
    }
    setStepError(null);
    setIdDocFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    if (!resumeFile) {
      setStepError('Please upload your Resume / CV (PDF, DOCX, or Image).');
      return;
    }
    if (idNumber.trim().length < 3) {
      setStepError('Please enter your Valid Identity ID Number.');
      return;
    }
    if (!idDocFile) {
      setStepError('Please upload your Valid ID Proof document (PNG, JPG, WebP, or PDF).');
      return;
    }
    if (!dpdpConsent) {
      setStepError('Please provide affirmative consent under the DPDP Act 2023 before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('posting_id', posting.id);
      formData.append('full_name', fullName.trim());
      formData.append('email', email.trim());
      formData.append('phone', phone.trim());
      formData.append('date_of_birth', dateOfBirth);
      formData.append('city_location', cityLocation.trim());

      formData.append('tenth_school', tenthSchool.trim());
      formData.append('tenth_board', tenthBoard.trim());
      formData.append('tenth_year', tenthYear.trim());
      formData.append('tenth_percentage', tenthPercentage.trim());

      formData.append('twelfth_college', twelfthCollege.trim());
      formData.append('twelfth_stream', twelfthStream.trim());
      formData.append('twelfth_year', twelfthYear.trim());
      formData.append('twelfth_percentage', twelfthPercentage.trim());

      const cleanedColleges = studiedColleges.filter((c) => c.institution_name.trim().length > 0);
      formData.append('studied_colleges_json', JSON.stringify(cleanedColleges));

      formData.append('current_program', currentProgram);
      formData.append('current_college_name', currentCollegeName.trim());
      formData.append('specialization', specialization.trim() || 'General');
      formData.append('graduation_year', graduationYear.trim());
      formData.append('current_cgpa', currentCgpa.trim());

      const cleanedExtra = additionalEducations.filter((a) => a.program.trim().length > 0);
      formData.append('additional_educations_json', JSON.stringify(cleanedExtra));

      formData.append('id_type', idType);
      formData.append('id_number', idNumber.trim().toUpperCase());
      if (portfolioUrl.trim()) formData.append('portfolio_url', portfolioUrl.trim());
      if (coverNote.trim()) formData.append('cover_note', coverNote.trim());

      formData.append('resume', resumeFile);
      formData.append('id_document', idDocFile);
      formData.append('dpdp_consent', 'true');
      if (isUnder18) {
        formData.append('guardian_name', guardianName.trim());
        formData.append('guardian_email', guardianEmail.trim());
      }

      const { data } = await apiClient.post('/careers/apply', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSubmittedApp(data.application);
      toast.success(`Application ${data.application.application_code} submitted for verification!`);
    } catch (err) {
      const msg = getUserFriendlyErrorMessage(err);
      setStepError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6">
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Apply for ${posting.title}`}
        className="relative z-10 w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
      >
        {/* Top Role Banner */}
        <div className="flex-shrink-0 flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-black text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 px-2 py-0.5 rounded-md">
                {posting.job_code}
              </span>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {posting.department}
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                <span>{posting.location}</span>
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1.5 leading-snug">
              {posting.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              Eligibility: <span className="font-bold">{posting.eligible_colleges}</span> • Age:{' '}
              <span className="font-bold">
                {posting.min_age}–{posting.max_age} yrs
              </span>{' '}
              • Min CGPA: <span className="font-bold">{posting.min_cgpa}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close application modal"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedApp ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6">
            <div
              data-testid="career-application-confirmation"
              className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-emerald-200/70 dark:border-emerald-800/60">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white">
                      Application Submitted for Verification!
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      Your documents and academic profile are queued in the Admin Panel for review. Save your Application Code (<span className="font-mono font-bold">{submittedApp.application_code}</span>) to track your hiring stages on this page anytime.
                    </p>
                  </div>
                </div>
                <span className="px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-mono text-sm font-black self-start sm:self-auto">
                  {submittedApp.application_code}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Applicant &amp; Age
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                    {submittedApp.full_name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Age {submittedApp.age_years} yrs • {submittedApp.email}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Academic Summary
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                    {submittedApp.current_program} ({submittedApp.current_cgpa} CGPA)
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    10th: {submittedApp.tenth_percentage}% • 12th: {submittedApp.twelfth_percentage}%
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Uploaded Documents
                  </p>
                  <p className="text-xs font-bold text-slate-900 dark:text-white mt-1 truncate">
                    Resume: {submittedApp.resume_filename}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    ID ({submittedApp.id_type}): {submittedApp.id_doc_filename}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={onClose} className="btn-primary text-xs sm:text-sm px-6 py-2.5">
                  Done &amp; Return to Careers
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Pinned Stepper Bar */}
            <div className="flex-shrink-0 px-4 sm:px-6 pt-3.5 pb-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 sm:gap-2">
                {STEP_LABELS.map((item) => {
                  const Icon = item.icon;
                  const active = step === item.step;
                  const done = step > item.step;
                  return (
                    <div
                      key={item.step}
                      className={`flex items-center justify-center sm:justify-start gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-2 rounded-xl border text-[10.5px] sm:text-xs font-bold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-300 dark:border-brand-700 text-brand-700 dark:text-brand-300 shadow-2xs'
                          : done
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {item.step}. {item.title}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Step Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 space-y-5">
              {stepError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{stepError}</span>
                </div>
              )}

                {/* STEP 1: PERSONAL DETAILS */}
                {step === 1 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <User className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      <span>Step 1: Personal Details</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="career-full-name" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Full Name *
                        </label>
                        <input
                          id="career-full-name"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Guguloth Bharath"
                          className="input"
                        />
                      </div>
                      <div>
                        <label htmlFor="career-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Email Address *
                        </label>
                        <input
                          id="career-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="applicant@example.com"
                          className="input"
                        />
                      </div>
                      <div>
                        <label htmlFor="career-phone" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Phone Number *
                        </label>
                        <input
                          id="career-phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          className="input"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="career-dob" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            Date of Birth *
                          </label>
                          {computedAge != null && (
                            <span
                              className={`text-[11px] font-bold ${
                                ageMatchesCriteria
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              Age: {computedAge} yrs ({ageMatchesCriteria ? 'Eligible' : `Req ${posting.min_age}-${posting.max_age}`})
                            </span>
                          )}
                        </div>
                        <div className="relative">
                          <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="career-dob"
                            type="date"
                            required
                            value={dateOfBirth}
                            onChange={(e) => setDateOfBirth(e.target.value)}
                            className="input !pl-10"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="career-city" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Current City / Location *
                        </label>
                        <input
                          id="career-city"
                          type="text"
                          required
                          value={cityLocation}
                          onChange={(e) => setCityLocation(e.target.value)}
                          placeholder="e.g. Hyderabad, Telangana"
                          className="input"
                        />
                      </div>
                      {isUnder18 && (
                        <div className="sm:col-span-2 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2.5">
                          <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                            DPDP Act Sec. 9 — Parent / Legal Guardian Consent (Under 18)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="career-guardian-name" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                                Parent / Guardian Full Name *
                              </label>
                              <input
                                id="career-guardian-name"
                                type="text"
                                required
                                value={guardianName}
                                onChange={(e) => setGuardianName(e.target.value)}
                                placeholder="Legal guardian full name"
                                className="input"
                              />
                            </div>
                            <div>
                              <label htmlFor="career-guardian-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                                Parent / Guardian Email *
                              </label>
                              <input
                                id="career-guardian-email"
                                type="email"
                                required
                                value={guardianEmail}
                                onChange={(e) => setGuardianEmail(e.target.value)}
                                placeholder="guardian@example.com"
                                className="input"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 2: 10TH, 12TH & LIST OF STUDIED COLLEGES */}
                {step === 2 && (
                  <div className="space-y-5">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <School className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      <span>Step 2: 10th &amp; 12th Marks + Studied Colleges</span>
                    </h3>

                    {/* 10th Class */}
                    <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700 space-y-3">
                      <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        10th Class / SSC Academic Details
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="sm:col-span-2">
                          <label htmlFor="career-10th-school" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                            10th School Name *
                          </label>
                          <input
                            id="career-10th-school"
                            type="text"
                            required
                            value={tenthSchool}
                            onChange={(e) => setTenthSchool(e.target.value)}
                            placeholder="School name"
                            className="input text-xs sm:text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="career-10th-board" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Board
                          </label>
                          <input
                            id="career-10th-board"
                            type="text"
                            value={tenthBoard}
                            onChange={(e) => setTenthBoard(e.target.value)}
                            className="input text-xs sm:text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="career-10th-year" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                              Year *
                            </label>
                            <input
                              id="career-10th-year"
                              type="text"
                              required
                              value={tenthYear}
                              onChange={(e) => setTenthYear(e.target.value)}
                              className="input text-xs sm:text-sm"
                            />
                          </div>
                          <div>
                            <label htmlFor="career-10th-pct" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                              10th Marks % *
                            </label>
                            <input
                              id="career-10th-pct"
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              required
                              value={tenthPercentage}
                              onChange={(e) => setTenthPercentage(e.target.value)}
                              placeholder="88.5"
                              className="input text-xs sm:text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 12th Class */}
                    <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700 space-y-3">
                      <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        12th / Intermediate / Diploma Details
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="sm:col-span-2">
                          <label htmlFor="career-12th-college" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                            12th / Junior College Name *
                          </label>
                          <input
                            id="career-12th-college"
                            type="text"
                            required
                            value={twelfthCollege}
                            onChange={(e) => setTwelfthCollege(e.target.value)}
                            placeholder="Junior college / school name"
                            className="input text-xs sm:text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="career-12th-stream" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Stream
                          </label>
                          <input
                            id="career-12th-stream"
                            type="text"
                            value={twelfthStream}
                            onChange={(e) => setTwelfthStream(e.target.value)}
                            className="input text-xs sm:text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="career-12th-year" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                              Year *
                            </label>
                            <input
                              id="career-12th-year"
                              type="text"
                              required
                              value={twelfthYear}
                              onChange={(e) => setTwelfthYear(e.target.value)}
                              className="input text-xs sm:text-sm"
                            />
                          </div>
                          <div>
                            <label htmlFor="career-12th-pct" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                              12th Marks % *
                            </label>
                            <input
                              id="career-12th-pct"
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              required
                              value={twelfthPercentage}
                              onChange={(e) => setTwelfthPercentage(e.target.value)}
                              placeholder="91.2"
                              className="input text-xs sm:text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* List of Studied Colleges */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          List of Studied Colleges / Institutions
                        </span>
                        <button
                          type="button"
                          onClick={handleAddStudiedCollege}
                          className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Studied College</span>
                        </button>
                      </div>
                      {studiedColleges.map((entry, idx) => (
                        <div
                          key={`studied-college-${idx}`}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <input
                            type="text"
                            aria-label={`Studied college ${idx + 1} name`}
                            value={entry.institution_name}
                            onChange={(e) =>
                              setStudiedColleges((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, institution_name: e.target.value } : row
                                )
                              )
                            }
                            placeholder="College / Institution name"
                            className="input text-xs sm:col-span-5"
                          />
                          <input
                            type="text"
                            aria-label={`Studied college ${idx + 1} level`}
                            value={entry.level}
                            onChange={(e) =>
                              setStudiedColleges((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, level: e.target.value } : row))
                              )
                            }
                            placeholder="Level (e.g. 12th / Diploma)"
                            className="input text-xs sm:col-span-3"
                          />
                          <input
                            type="text"
                            aria-label={`Studied college ${idx + 1} years`}
                            value={entry.year_range}
                            onChange={(e) =>
                              setStudiedColleges((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, year_range: e.target.value } : row
                                )
                              )
                            }
                            placeholder="Years (2020-2022)"
                            className="input text-xs sm:col-span-3"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setStudiedColleges((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove studied college ${idx + 1}`}
                            className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 sm:col-span-1 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* STEP 3: PRESENT COLLEGE (B.TECH / DEGREE / B.COM) & OTHER EDUCATION */}
                {step === 3 && (
                  <div className="space-y-5">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      <span>Step 3: Present College (B.Tech / Degree / B.Com) &amp; CGPA</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="career-program" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Present Degree / Program *
                        </label>
                        <select
                          id="career-program"
                          value={currentProgram}
                          onChange={(e) => setCurrentProgram(e.target.value)}
                          className="input"
                        >
                          {CAREER_PROGRAM_OPTIONS.map((prog) => (
                            <option key={prog} value={prog}>
                              {prog}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="career-college-name" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Present College / University Name *
                        </label>
                        <div className="relative">
                          <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="career-college-name"
                            type="text"
                            required
                            value={currentCollegeName}
                            onChange={(e) => setCurrentCollegeName(e.target.value)}
                            placeholder="e.g. JNTU Hyderabad / NIT / Osmania University"
                            className="input !pl-10"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="career-spec" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Specialization / Branch
                        </label>
                        <input
                          id="career-spec"
                          type="text"
                          value={specialization}
                          onChange={(e) => setSpecialization(e.target.value)}
                          placeholder="e.g. Computer Science / B.Com Computers"
                          className="input"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="career-grad-year" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Graduation Year *
                          </label>
                          <input
                            id="career-grad-year"
                            type="text"
                            required
                            value={graduationYear}
                            onChange={(e) => setGraduationYear(e.target.value)}
                            className="input"
                          />
                        </div>
                        <div>
                          <label htmlFor="career-cgpa" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                            Present CGPA (0-10) *
                          </label>
                          <input
                            id="career-cgpa"
                            type="number"
                            step="0.01"
                            min="0"
                            max="10"
                            required
                            value={currentCgpa}
                            onChange={(e) => setCurrentCgpa(e.target.value)}
                            placeholder="8.45"
                            className="input"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Add Other Educational Details */}
                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                          <span>Other Educational Details / Certifications (Optional)</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleAddOtherEducation}
                          className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Other Education</span>
                        </button>
                      </div>

                      {additionalEducations.map((ed, idx) => (
                        <div
                          key={`extra-ed-${idx}`}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40"
                        >
                          <input
                            type="text"
                            aria-label={`Additional education ${idx + 1} course`}
                            value={ed.program}
                            onChange={(e) =>
                              setAdditionalEducations((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, program: e.target.value } : row))
                              )
                            }
                            placeholder="Degree / Certification name"
                            className="input text-xs sm:col-span-4"
                          />
                          <input
                            type="text"
                            aria-label={`Additional education ${idx + 1} college`}
                            value={ed.institution_name}
                            onChange={(e) =>
                              setAdditionalEducations((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, institution_name: e.target.value } : row
                                )
                              )
                            }
                            placeholder="College / Institute name"
                            className="input text-xs sm:col-span-4"
                          />
                          <input
                            type="text"
                            aria-label={`Additional education ${idx + 1} score`}
                            value={ed.score_or_cgpa}
                            onChange={(e) =>
                              setAdditionalEducations((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, score_or_cgpa: e.target.value } : row
                                )
                              )
                            }
                            placeholder="CGPA / %"
                            className="input text-xs sm:col-span-2"
                          />
                          <input
                            type="text"
                            aria-label={`Additional education ${idx + 1} year`}
                            value={ed.year}
                            onChange={(e) =>
                              setAdditionalEducations((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, year: e.target.value } : row))
                              )
                            }
                            placeholder="Year"
                            className="input text-xs sm:col-span-1"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setAdditionalEducations((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove additional education ${idx + 1}`}
                            className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 sm:col-span-1 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* STEP 4: RESUME UPLOAD, VALID ID & DETAILS REVIEW */}
                {step === 4 && (
                  <div className="space-y-5">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      <span>Step 4: Resume Upload, Valid ID Proof &amp; Review</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Resume Upload */}
                      <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                        <label htmlFor="career-resume-upload" className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-brand-600" />
                          <span>Upload Resume / CV *</span>
                        </label>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {resumeFile ? resumeFile.name : 'PDF, DOCX, DOC, or Image (max 10MB)'}
                        </p>
                        <input
                          ref={resumeInputRef}
                          id="career-resume-upload"
                          type="file"
                          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                          className="sr-only"
                          onChange={(e) => handleResumeSelect(e.target.files?.[0] || null)}
                        />
                        <button
                          type="button"
                          onClick={() => resumeInputRef.current?.click()}
                          className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{resumeFile ? 'Replace Resume' : 'Choose Resume'}</span>
                        </button>
                      </div>

                      {/* Valid ID Proof Upload */}
                      <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                        <label htmlFor="career-id-doc-upload" className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <span>Upload Valid ID Proof *</span>
                        </label>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {idDocFile ? idDocFile.name : 'Aadhaar, PAN, College ID, Passport (PNG/JPG/PDF)'}
                        </p>
                        <input
                          ref={idDocInputRef}
                          id="career-id-doc-upload"
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.pdf"
                          className="sr-only"
                          onChange={(e) => handleIdDocSelect(e.target.files?.[0] || null)}
                        />
                        <button
                          type="button"
                          onClick={() => idDocInputRef.current?.click()}
                          className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{idDocFile ? 'Replace Valid ID' : 'Choose ID Document'}</span>
                        </button>
                      </div>

                      <div>
                        <label htmlFor="career-id-type" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Identity Document Type *
                        </label>
                        <select
                          id="career-id-type"
                          value={idType}
                          onChange={(e) => setIdType(e.target.value)}
                          className="input"
                        >
                          {CAREER_ID_PROOF_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="career-id-number" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Valid ID Number *
                        </label>
                        <input
                          id="career-id-number"
                          type="text"
                          required
                          value={idNumber}
                          onChange={(e) => setIdNumber(e.target.value.toUpperCase())}
                          placeholder="e.g. ABCDE1234F or 2211CS0101"
                          className="input font-mono font-bold uppercase"
                        />
                      </div>

                      <div>
                        <label htmlFor="career-portfolio" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Portfolio / LinkedIn / GitHub (Optional)
                        </label>
                        <input
                          id="career-portfolio"
                          type="url"
                          value={portfolioUrl}
                          onChange={(e) => setPortfolioUrl(e.target.value)}
                          placeholder="https://github.com/username"
                          className="input"
                        />
                      </div>

                      <div>
                        <label htmlFor="career-cover-note" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Brief Statement / Availability (Optional)
                        </label>
                        <input
                          id="career-cover-note"
                          type="text"
                          value={coverNote}
                          onChange={(e) => setCoverNote(e.target.value)}
                          placeholder="Immediate joiner / 2026 graduate..."
                          className="input"
                        />
                      </div>
                    </div>

                    {/* Read-Back Candidate Details Summary */}
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <p className="font-black text-slate-700 dark:text-slate-200 uppercase text-[10px]">
                          Personal Details
                        </p>
                        <p className="font-bold text-slate-900 dark:text-white mt-1">{fullName}</p>
                        <p className="text-slate-500">
                          {phone} • Age {computedAge ?? '—'} yrs
                        </p>
                      </div>
                      <div>
                        <p className="font-black text-slate-700 dark:text-slate-200 uppercase text-[10px]">
                          10th, 12th &amp; College
                        </p>
                        <p className="font-bold text-slate-900 dark:text-white mt-1">
                          10th: {tenthPercentage}% • 12th: {twelfthPercentage}%
                        </p>
                        <p className="text-slate-500">
                          {currentProgram} ({currentCgpa} CGPA) • {currentCollegeName}
                        </p>
                      </div>
                      <div>
                        <p className="font-black text-slate-700 dark:text-slate-200 uppercase text-[10px]">
                          Verification Notice
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 mt-1">
                          Your Resume, ID Proof, and Academic scores will be verified by ConvertXAI Admin team.
                        </p>
                      </div>
                    </div>

                    {/* DPDP Act 2023 Candidate Notice & Affirmative Consent */}
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                      <p className="font-bold text-slate-900 dark:text-white">
                        DPDP Act 2023 Candidate Privacy Notice &amp; Affirmative Consent
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        Your resume, academic marksheets, and identity proof are collected solely for recruitment evaluation and eligibility verification. You can withdraw consent and permanently erase uploaded files anytime via the Careers status tracker or by emailing{' '}
                        <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 dark:text-brand-400 font-semibold hover:underline">
                          grievance@ConvertXAI.com
                        </a>
                        .
                      </p>
                      <label htmlFor="career-dpdp-consent" className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
                        <input
                          id="career-dpdp-consent"
                          type="checkbox"
                          checked={dpdpConsent}
                          onChange={(e) => setDpdpConsent(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          I consent under the Digital Personal Data Protection Act (DPDP Act) 2023 to ConvertXAI processing my application, resume, and Valid ID for recruitment evaluation.
                        </span>
                      </label>
                    </div>
                  </div>
                )}
            </div>

            {/* Pinned Navigation Footer */}
            <div className="flex-shrink-0 flex items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="btn-secondary text-xs sm:text-sm py-2 px-4 inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary text-xs sm:text-sm py-2 px-4"
                >
                  Cancel
                </button>
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="btn-primary text-xs sm:text-sm py-2 px-5 inline-flex items-center gap-1.5"
                >
                  <span>Next Step</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary text-xs sm:text-sm py-2 px-6 inline-flex items-center gap-1.5"
                >
                  <Briefcase className="w-4 h-4" />
                  <span>{submitting ? 'Submitting Application...' : 'Submit Application'}</span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
