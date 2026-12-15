// ConvertXAI — ResumeAIPage
import React, { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Loader2,
  Download,
  Copy,
  Check,
  Briefcase,
  GraduationCap,
  Award,
  User,
  Mail,
  Phone,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Target,
  TrendingUp,
  ListChecks,
  Link2,
  Sparkles,
} from 'lucide-react';
import { uploadWithProgress } from '@/api/client';
import toast from 'react-hot-toast';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { GuestModeBanner } from '@/tools/common/GuestModeBanner';
import { ToolDropZone } from '@/tools/common/ToolDropZone';
import { useAICredits } from '@/hooks/useAICredits';
import { AICreditTrackerBanner } from '@/components/ai/AICreditTracker';
import { AICreditGateModal } from '@/components/ai/AICreditGateModal';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

// ─── AI Resume Analyzer & ATS Scorer ──────────────────────────────────────────

interface ATSBreakdownItem {
  key: string;
  label: string;
  score: number;
  max_score: number;
  percentage: number;
  status: 'strong' | 'good' | 'needs_work';
  feedback: string;
}

interface ATSStructureCheck {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

interface ATSKeywordAudit {
  matched: string[];
  missing: string[];
  match_rate: number;
  source: 'job_description' | 'target_role' | 'general';
}

interface ATSRecommendation {
  priority: 'high' | 'medium' | 'low';
  category: string;
  title: string;
  detail: string;
  potential_gain: number;
}

interface ATSAnalysis {
  score: number;
  max_score: number;
  grade: string;
  band: 'excellent' | 'good' | 'fair' | 'needs_work';
  target_role?: string | null;
  benchmark_label: string;
  summary: string;
  word_count: number;
  estimated_pages: number;
  links_found?: string[];
  breakdown: ATSBreakdownItem[];
  structure_checks: ATSStructureCheck[];
  keyword_audit: ATSKeywordAudit;
  metrics_found?: string[];
  action_verbs_found?: string[];
  recommendations: ATSRecommendation[];
}

const getAtsTheme = (band: ATSAnalysis['band']) => {
  switch (band) {
    case 'excellent':
      return {
        stroke: '#059669',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        text: 'text-emerald-700',
        accentBg: 'bg-emerald-50/70 border-emerald-200/80',
      };
    case 'good':
      return {
        stroke: '#0284c7',
        badge: 'bg-sky-50 text-sky-700 border-sky-200',
        text: 'text-sky-700',
        accentBg: 'bg-sky-50/70 border-sky-200/80',
      };
    case 'fair':
      return {
        stroke: '#d97706',
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        text: 'text-amber-700',
        accentBg: 'bg-amber-50/70 border-amber-200/80',
      };
    default:
      return {
        stroke: '#dc2626',
        badge: 'bg-brand-50 text-brand-700 border-brand-200',
        text: 'text-brand-700',
        accentBg: 'bg-brand-50/70 border-brand-200/80',
      };
  }
};

const getBreakdownBarClass = (status: ATSBreakdownItem['status']) => {
  if (status === 'strong') return 'bg-emerald-500';
  if (status === 'good') return 'bg-sky-500';
  return 'bg-amber-500';
};

export const ResumeAIPage: React.FC = () => {
  const aiCredits = useAICredits({
    primaryProcess: 'analyze_resume',
    processLabel: 'Resume Parse',
  });
  const [result, setResult] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [copied, setCopied] = useState(false);

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (!aiCredits.ensureCanRun('analyze_resume', 'Resume Parse')) return;
    setSelectedFile(f);
    setUploading(true);
    setUploadingFileName(f.name);
    try {
      const fd = new FormData();
      fd.append('file', f);
      if (targetRole.trim()) {
        fd.append('target_role', targetRole.trim());
      }
      if (jobDescription.trim()) {
        fd.append('job_description', jobDescription.trim());
      }
      const { data } = await uploadWithProgress('/ai/analyze-resume', fd, () => { });
      setResult(data);
      aiCredits.syncCredits(data?.credits);
      toast.success('Resume & ATS score analyzed successfully!');
    } catch (err: any) {
      if (!result) {
        setSelectedFile(null);
        setUploadingFileName(null);
      }
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        err?.message ||
        'Failed to analyze resume';
      aiCredits.handleAIError(err, typeof msg === 'string' ? msg : 'Failed to analyze resume');
    } finally {
      setUploading(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
      'image/png': ['.png'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/webp': ['.webp'],
    },
    maxFiles: 1,
  });

  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf', 'docx', 'txt', 'png', 'jpg', 'jpeg', 'webp'],
    multiple: false,
    onPasteFiles: onDrop,
    pasteToastLabel: 'Resume AI',
    unsupportedPasteMessage: 'Please paste a PDF, DOCX, TXT, or image resume file.',
    onSubmit: () => {
      if (selectedFile) onDrop([selectedFile]);
    },
    canSubmit: Boolean(selectedFile && !uploading && !result && !aiCredits.gateReason),
    onEscape: () => {
      setSelectedFile(null);
      setUploadingFileName(null);
      setResult(null);
    },
    canEscape: Boolean((selectedFile || result) && !uploading),
    disabled: Boolean(aiCredits.gateReason),
  });

  const extracted = result?.extracted || {};
  const ats: ATSAnalysis | null = result?.ats_analysis || null;
  const atsTheme = ats ? getAtsTheme(ats.band) : null;
  const skills: string[] = Array.isArray(extracted.skills) ? extracted.skills : [];
  const experience: any[] = Array.isArray(extracted.experience) ? extracted.experience : [];
  const education: any[] = Array.isArray(extracted.education) ? extracted.education : [];
  const strengths: string[] = Array.isArray(extracted.strengths) ? extracted.strengths : [];
  const atsScoreClamped = ats ? Math.max(0, Math.min(100, Number(ats.score) || 0)) : 0;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - atsScoreClamped / 100);
  const passedChecksCount = ats ? ats.structure_checks.filter((c) => c.passed).length : 0;

  const exportPayload = ats ? { ...extracted, ats_score: ats.score, ats_analysis: ats } : extracted;

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(exportPayload, null, 2));
    setCopied(true);
    toast.success('Resume & ATS analysis copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resume_ats_analysis_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pt-[62px] sm:pt-[64px] lg:pt-[70px] pb-4 sm:pb-6 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-1.5 sm:space-y-2">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BackToToolsButton defaultCategory="ai" />
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 font-medium whitespace-nowrap">
              <span className="font-bold text-slate-800">Resume &amp; CV AI</span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500">ATS Compatibility &amp; Talent Intelligence</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200 shadow-2xs whitespace-nowrap">
              <Target className="w-3.5 h-3.5 text-purple-600 shrink-0" />
              <span>ATS Score &amp; Resume AI</span>
            </div>
          </div>
        </div>

        <GuestModeBanner />

        {/* AI Credit Tracker Ticket */}
        <AICreditTrackerBanner
          isGuest={aiCredits.isGuest}
          planName={aiCredits.planName}
          isUnlimited={aiCredits.isUnlimited}
          creditsUsed={aiCredits.creditsUsed}
          creditsLimit={aiCredits.creditsLimit}
          creditsRemaining={aiCredits.creditsRemaining}
          primaryCost={aiCredits.primaryCost}
          processLabel={aiCredits.processLabel}
          freeCreditsOnSignup={aiCredits.freeCreditsOnSignup}
          guestTrial={aiCredits.guestTrial}
          onTriggerLoginGate={() =>
            aiCredits.setGateReason({
              kind: 'guest_login_required',
              message: 'Your 1-time free guest AI trial is complete. Log in or sign up free to claim 20 AI Credits.',
              freeCreditsOnSignup: 20,
            })
          }
        />

        {/* Horizontal 2-Column Studio Workbench */}
        {!result ? (
          <div className="space-y-4">
            {/* Target Role & Job Description Benchmark Inputs (Visible Before Upload) */}
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <Sliders className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                  <span>ATS Target Benchmark (Optional — Set Before Upload)</span>
                </span>
                <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                  100-pt Structure &amp; Keyword Audit
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-5">
                  <label
                    htmlFor="resume-target-role"
                    className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1"
                  >
                    Target Role or Industry (Optional)
                  </label>
                  <input
                    id="resume-target-role"
                    type="text"
                    disabled={uploading}
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Senior Fullstack Engineer, Product Manager"
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-500 shadow-2xs disabled:opacity-60"
                  />
                </div>
                <div className="md:col-span-7">
                  <label
                    htmlFor="resume-job-description"
                    className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1"
                  >
                    Job Description for Keyword Match (Optional)
                  </label>
                  <textarea
                    id="resume-job-description"
                    rows={1}
                    disabled={uploading}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Paste key job requirements or skills to check exact ATS keyword alignment..."
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-500 shadow-2xs resize-y min-h-[38px] disabled:opacity-60"
                  />
                </div>
              </div>
            </div>

            <ToolDropZone
              title="Resume & CV AI"
              description="Calculate your 100-point ATS compatibility score, audit section structure & role keywords, and extract candidate profiles."
              icon={<Briefcase className="w-7 h-7 text-brand-600" />}
              acceptedFormats={['pdf', 'docx', 'txt', 'png', 'jpg']}
              maxSizeMB={25}
              getRootProps={getRootProps}
              getInputProps={getInputProps}
              isDragActive={isDragActive}
              selectedFile={selectedFile}
              uploadedFileName={uploadingFileName || selectedFile?.name}
              uploadedFileSize={selectedFile?.size}
              isUploading={uploading}
              uploadStatusText="Scoring ATS & Parsing Resume..."
              onClearFile={() => {
                setSelectedFile(null);
                setUploadingFileName(null);
                setResult(null);
              }}
              extraFieldsNode={
                <div className="rounded-2xl p-4 bg-slate-50/70 border border-slate-200/80 space-y-3">
                  {uploading ? (
                    <div className="flex items-center gap-2.5 p-3.5 bg-sky-50/80 border border-sky-200 rounded-xl text-xs text-sky-900 font-medium">
                      <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
                      <span>Computing 100-pt ATS score, structure audit &amp; candidate profile...</span>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <span className="shrink-0 whitespace-nowrap text-slate-500">Target Role:</span>
                        <span className="flex-1 min-w-0 text-right font-semibold text-slate-800 truncate">
                          {targetRole.trim() || 'Auto-detected from CV'}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="shrink-0 whitespace-nowrap text-slate-500">ATS Engine:</span>
                        <span className="flex-1 min-w-0 text-right font-semibold text-emerald-700">
                          100-pt Structure, Impact &amp; Keyword Audit
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              }
            />
          </div>
        ) : (
          /* Result Stage: Hero ATS Dashboard + 2-Column Responsive Studio */
          <div className="space-y-5">
            {ats && atsTheme && (
              <section
                data-testid="ats-score-card"
                aria-label="ATS Compatibility Score"
                className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-6"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center">
                  {/* Left: Score Ring + Verdict */}
                  <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center sm:items-start lg:items-center gap-4 sm:gap-5">
                    <div className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center">
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                        <circle
                          cx="56"
                          cy="56"
                          r={ringRadius}
                          fill="none"
                          stroke="#e2e8f0"
                          strokeWidth="10"
                        />
                        <circle
                          cx="56"
                          cy="56"
                          r={ringRadius}
                          fill="none"
                          stroke={atsTheme.stroke}
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span
                          data-testid="ats-score-value"
                          className={`text-3xl font-black leading-none ${atsTheme.text}`}
                        >
                          {ats.score}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400 mt-1">
                          / {ats.max_score} ATS
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0 space-y-2 text-center sm:text-left lg:text-center xl:text-left">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start lg:justify-center xl:justify-start gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${atsTheme.badge}`}>
                          {ats.grade}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
                          {ats.word_count} words · ~{ats.estimated_pages} pg
                        </span>
                      </div>
                      <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                        ATS Resume Score
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {ats.summary}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        Benchmark: <span className="text-slate-800">{ats.benchmark_label}</span>
                      </p>
                    </div>
                  </div>

                  {/* Right: 5-Category Weighted Structure Breakdown */}
                  <div
                    data-testid="ats-breakdown"
                    className="lg:col-span-7 space-y-3 pt-4 lg:pt-0 lg:pl-6 border-t lg:border-t-0 lg:border-l border-slate-100"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Weighted ATS Calculation ({ats.score} / {ats.max_score} pts)
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">
                        5 scored structural criteria
                      </span>
                    </div>
                    <div className="space-y-3">
                      {ats.breakdown.map((item) => (
                        <div key={item.key} className="space-y-1">
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="font-bold text-slate-800 truncate">{item.label}</span>
                            <span className="font-mono font-bold text-slate-700 whitespace-nowrap shrink-0">
                              {item.score} / {item.max_score} pts ({item.percentage}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${getBreakdownBarClass(item.status)}`}
                              style={{ width: `${Math.max(4, Math.min(100, item.percentage))}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 leading-snug">{item.feedback}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
              {/* Left Column: Candidate Overview & ATS Structure Checklist */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center text-xl font-bold shadow-sm shrink-0">
                      <User className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-black text-slate-900 truncate">
                        {extracted.candidate_name || 'Candidate Profile'}
                      </h2>
                      {uploadingFileName && (
                        <p className="text-[11px] text-slate-400 font-mono truncate">{uploadingFileName}</p>
                      )}
                      <div className="flex flex-col gap-1 text-xs text-slate-500 mt-1">
                        {extracted.email && (
                          <span className="flex items-center gap-1.5 truncate">
                            <Mail className="w-3.5 h-3.5 text-brand-600 shrink-0" /> {extracted.email}
                          </span>
                        )}
                        {extracted.phone && (
                          <span className="flex items-center gap-1.5 truncate">
                            <Phone className="w-3.5 h-3.5 text-brand-600 shrink-0" /> {extracted.phone}
                          </span>
                        )}
                        {ats?.links_found && ats.links_found.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {ats.links_found.slice(0, 2).map((ln, idx) => {
                              const safeUrl = /^https?:\/\//i.test(ln) ? ln : `https://${ln}`;
                              return (
                                <a
                                  key={idx}
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:underline truncate max-w-full"
                                >
                                  <Link2 className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{ln.replace(/^https?:\/\//i, '')}</span>
                                </a>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {extracted.summary && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        Executive Summary
                      </span>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
                        {extracted.summary}
                      </p>
                    </div>
                  )}

                  {/* Key Strengths */}
                  {strengths.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        Key Strengths
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {strengths.map((st, idx) => (
                          <span
                            key={idx}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs"
                          >
                            <Award className="w-3 h-3 text-emerald-600 shrink-0" />
                            {st}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Education */}
                  {education.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                        Education &amp; Credentials
                      </span>
                      <div className="space-y-2">
                        {education.map((edu, idx) => (
                          <div
                            key={idx}
                            className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80 shadow-2xs flex items-start gap-2.5"
                          >
                            <GraduationCap className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 text-xs">{edu.degree}</p>
                              <p className="text-[11px] text-slate-600 truncate">{edu.institution}</p>
                              {edu.year && <p className="text-[10px] text-slate-400 mt-0.5">{edu.year}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="btn-secondary text-xs py-2 px-3 flex items-center justify-center gap-1.5 shadow-2xs rounded-xl font-bold cursor-pointer"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'Copied' : 'Copy Data'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={downloadJson}
                        className="btn-primary text-xs py-2 px-3 flex items-center justify-center gap-1.5 shadow-sm rounded-xl font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> JSON
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setResult(null);
                        setUploadingFileName(null);
                      }}
                      className="btn-secondary w-full py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer mt-1"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Analyze Another Resume</span>
                    </button>
                  </div>
                </div>

                {/* ATS Structure Checklist */}
                {ats && ats.structure_checks.length > 0 && (
                  <div
                    data-testid="ats-structure-checklist"
                    className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                        <ListChecks className="w-4 h-4 text-sky-600 shrink-0" />
                        <span>ATS Structure Checks</span>
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 whitespace-nowrap">
                        {passedChecksCount}/{ats.structure_checks.length} Passed
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                      {ats.structure_checks.map((chk) => (
                        <div
                          key={chk.key}
                          className={`p-2.5 rounded-xl border flex items-start gap-2 ${
                            chk.passed
                              ? 'bg-emerald-50/55 border-emerald-200/80'
                              : 'bg-amber-50/55 border-amber-200/80'
                          }`}
                        >
                          {chk.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800">{chk.label}</p>
                            <p className="text-[11px] text-slate-600 leading-snug break-words">{chk.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Keyword Audit, Recommendations, Skills & Experience */}
              <div className="lg:col-span-7 space-y-4">
                {/* Keyword Audit & Impact Signals */}
                {ats && (
                  <div
                    data-testid="ats-keyword-audit"
                    className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                          <Target className="w-4 h-4 text-purple-600 shrink-0" />
                          <span>ATS Keyword &amp; Role Match Audit</span>
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {ats.keyword_audit.source === 'job_description'
                            ? 'Matched against your pasted Job Description'
                            : ats.keyword_audit.source === 'target_role'
                              ? `Matched against Target Role: ${ats.benchmark_label}`
                              : `Inferred benchmark: ${ats.benchmark_label}`}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
                        {ats.keyword_audit.match_rate}% Match Rate
                      </span>
                    </div>

                    {ats.keyword_audit.matched.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
                          Matched Keywords ({ats.keyword_audit.matched.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {ats.keyword_audit.matched.map((kw, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                            >
                              <Check className="w-3 h-3 shrink-0" />
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {ats.keyword_audit.missing.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 block">
                          Missing / Recommended Keywords ({ats.keyword_audit.missing.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {ats.keyword_audit.missing.map((kw, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50/70 text-amber-800 border border-dashed border-amber-300"
                            >
                              + {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {((ats.metrics_found && ats.metrics_found.length > 0) ||
                      (ats.action_verbs_found && ats.action_verbs_found.length > 0)) && (
                      <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/70">
                          <span className="font-bold text-slate-700 block mb-1">
                            Quantified Metrics Detected ({ats.metrics_found?.length || 0})
                          </span>
                          <p className="text-[11px] text-slate-600">
                            {ats.metrics_found && ats.metrics_found.length > 0
                              ? ats.metrics_found.join(' · ')
                              : 'No measurable numbers found'}
                          </p>
                        </div>
                        <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/70">
                          <span className="font-bold text-slate-700 block mb-1">
                            Strong Action Verbs ({ats.action_verbs_found?.length || 0})
                          </span>
                          <p className="text-[11px] text-slate-600 capitalize">
                            {ats.action_verbs_found && ats.action_verbs_found.length > 0
                              ? ats.action_verbs_found.slice(0, 8).join(', ')
                              : 'None detected'}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Prioritized ATS Optimization Recommendations */}
                {ats && ats.recommendations.length > 0 && (
                  <div
                    data-testid="ats-recommendations"
                    className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 sm:p-6 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Actionable Ways to Boost Your Score</span>
                      </h3>
                    </div>
                    <div className="space-y-2.5">
                      {ats.recommendations.map((rec, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                  rec.priority === 'high'
                                    ? 'bg-brand-50 text-brand-700 border border-brand-200'
                                    : rec.priority === 'medium'
                                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                      : 'bg-sky-50 text-sky-700 border border-sky-200'
                                }`}
                              >
                                {rec.priority} priority
                              </span>
                              <span className="text-[11px] font-medium text-slate-500">{rec.category}</span>
                            </div>
                            <p className="text-xs sm:text-sm font-bold text-slate-900">{rec.title}</p>
                            <p className="text-xs text-slate-600 leading-relaxed">{rec.detail}</p>
                          </div>
                          <span className="self-start shrink-0 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold whitespace-nowrap">
                            +{rec.potential_gain} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Skills */}
                {skills.length > 0 && (
                  <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 sm:p-6 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-sky-600 shrink-0" />
                        <span>Identified Skills &amp; Technologies ({skills.length})</span>
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {skills.map((s, idx) => (
                        <span
                          key={idx}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Work Experience */}
                {experience.length > 0 && (
                  <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <h3 className="font-bold text-slate-900 text-sm">
                        Professional Work Experience
                      </h3>
                    </div>
                    <div className="space-y-3">
                      {experience.map((exp, idx) => (
                        <div
                          key={idx}
                          className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 text-sm">
                              {exp.role || exp.title || 'Role'}
                            </span>
                            <span className="text-xs text-sky-700 font-mono font-medium whitespace-nowrap">
                              {exp.duration || exp.dates || ''}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 font-medium">{exp.company}</p>
                          {(exp.highlights || exp.description) && (
                            <p className="text-xs text-slate-700 leading-relaxed pt-1">
                              {exp.highlights || exp.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <AICreditGateModal reason={aiCredits.gateReason} onClose={aiCredits.clearGateReason} />
    </div>
  );
};

export default ResumeAIPage;
