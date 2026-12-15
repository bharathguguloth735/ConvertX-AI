import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HeartHandshake,
  Laptop,
  MapPin,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import apiClient, { getUserFriendlyErrorMessage } from '@/api/client';
import { CareerApplicationModal } from '@/components/careers/CareerApplicationModal';
import {
  CareerPostingRecord,
  PublicHiringTrackRecord,
  formatCareerStatusLabel,
  getCareerStatusBadgeClass,
} from '@/utils/careers';
import { formatJoiningDateDisplay } from '@/utils/employees';

interface PublicPostingsResponse {
  total: number;
  departments: string[];
  summary: {
    total_roles: number;
    total_openings: number;
    departments_count: number;
  };
  postings: CareerPostingRecord[];
}

const COMPANY_BENEFITS = [
  {
    title: 'Competitive CTC & Performance Bonuses',
    desc: 'Transparent ₹5.5–₹14+ LPA compensation bands, annual merit increments, and milestone spot bonuses across all departments.',
    badge: 'Compensation',
    icon: Wallet,
    tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
  },
  {
    title: 'Family Health & Wellness Coverage',
    desc: 'Comprehensive medical insurance covering employees and dependents, preventive health checkups, and dedicated wellness support.',
    badge: 'Health Care',
    icon: HeartHandshake,
    tone: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400',
  },
  {
    title: 'Flexible Hybrid Hubs & Work Gear',
    desc: 'Collaborative hybrid hubs in Hyderabad & Bengaluru with remote flexibility on eligible teams plus an enterprise workstation kit.',
    badge: 'Work Style',
    icon: Laptop,
    tone: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400',
  },
  {
    title: 'Paid Certifications & AI Access',
    desc: 'Annual learning budget for cloud, AI, and commerce certifications plus unlimited Enterprise AI workspace credits for hands-on research.',
    badge: 'Upskilling',
    icon: BookOpen,
    tone: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400',
  },
  {
    title: 'Direct Campus-to-Enterprise Mentorship',
    desc: 'B.Tech, Degree, and B.Com graduates pair 1-on-1 with Principal Engineers, AI Leads, and Finance Managers from week one.',
    badge: 'Mentorship',
    icon: Users,
    tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
  },
  {
    title: 'Bi-Annual Growth & Verified ID',
    desc: 'Direct 6-month progression milestones, verified corporate Employee ID credentials, and internal mobility across engineering and operations.',
    badge: 'Career Growth',
    icon: TrendingUp,
    tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400',
  },
];

const HOW_WE_HIRE_ROUNDS = [
  {
    step: '01',
    timeline: 'Day 0 • 5 Mins',
    title: '4-Step Online Application',
    desc: 'Pick your target department role and submit personal details (DOB/age check), 10th & 12th %, studied colleges, present B.Tech/Degree/B.Com CGPA, Resume, and Valid ID.',
  },
  {
    step: '02',
    timeline: 'Days 1–2',
    title: 'Admin Credential Verification',
    desc: 'Our Talent & Admin team manually verifies your Resume, Aadhaar/PAN/College ID proof, age bracket, and minimum academic percentages.',
  },
  {
    step: '03',
    timeline: 'Days 2–4',
    title: 'Practical Role Assessment',
    desc: 'Shortlisted candidates receive a practical, real-world round matched to their stream—never irrelevant puzzles or unpaid week-long projects.',
  },
  {
    step: '04',
    timeline: 'Days 4–6',
    title: 'Technical & Culture Interview',
    desc: 'A structured 45-minute live conversation with hiring engineers, commerce leads, or designers evaluating clarity, ownership, and collaboration.',
  },
  {
    step: '05',
    timeline: 'Day 7',
    title: 'Offer & Official Employee ID',
    desc: 'Finalists receive an offer letter, valid-until clearance in Admin Portal, official ConvertXAI Employee ID (CXAI-EMP), and mentor-guided Day-1 onboarding.',
  },
];

const INTERVIEW_TRACK_GUIDES = {
  engineering: {
    label: 'Engineering & AI (B.Tech / MCA)',
    degreeFilter: 'b.tech',
    assessment: 'Hands-on Coding & Document AI Exercise (60 mins)',
    interviewFocus: [
      'Clean API design in Python / FastAPI or React / TypeScript components',
      'Problem solving, database schema thinking, and edge-case handling',
      'End-to-end project ownership from your B.Tech / M.Tech / MCA coursework',
    ],
    checklist: ['Resume PDF highlighting GitHub/projects', 'B.Tech / MCA CGPA & 10th/12th %', 'Valid Govt or College ID'],
  },
  commerce: {
    label: 'Finance & Commerce (B.Com / BBA)',
    degreeFilter: 'b.com',
    assessment: 'Billing Reconciliation, GST & Excel Case Study (45 mins)',
    interviewFocus: [
      'Accuracy in ledger reconciliation, invoicing cycles, and GST compliance rules',
      'Structured financial analysis using spreadsheets and billing dashboards',
      'Clear communication with enterprise SaaS operations teams',
    ],
    checklist: ['Resume highlighting commerce/finance skills', 'B.Com / BBA CGPA & 10th/12th %', 'Valid PAN / Aadhaar / College ID'],
  },
  operations: {
    label: 'QA, Design & Ops (Degree / All Streams)',
    degreeFilter: 'degree',
    assessment: 'Product Workflow Critique or Automated QA Matrix (45 mins)',
    interviewFocus: [
      'UI clarity, accessibility standards, and user-first product thinking',
      'Systematic test planning for document conversion and failure recovery',
      'Cross-functional collaboration and customer issue diagnosis',
    ],
    checklist: ['Resume or Design/QA portfolio link', 'Degree / B.Sc / B.A CGPA & marks', 'Valid Govt or Student ID'],
  },
} as const;

/**
 * Public Enterprise Careers Portal (/careers).
 * Presents company benefits, job + location search, hiring framework,
 * department recruitments with detailed responsibilities/requirements & college/age criteria,
 * and launches the 4-step Application Wizard when a user selects any opening.
 */
export const CareersPage: React.FC = () => {
  const [data, setData] = useState<PublicPostingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [selectedDegree, setSelectedDegree] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [expandedPostingId, setExpandedPostingId] = useState<string | null>(null);
  const [activePosting, setActivePosting] = useState<CareerPostingRecord | null>(null);
  const [interviewTrack, setInterviewTrack] = useState<keyof typeof INTERVIEW_TRACK_GUIDES>('engineering');
  const openRolesRef = useRef<HTMLElement | null>(null);

  // Candidate self-service Hiring Process Tracker state
  const [trackCode, setTrackCode] = useState('');
  const [trackEmail, setTrackEmail] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [trackedStatus, setTrackedStatus] = useState<PublicHiringTrackRecord | null>(null);
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawNotice, setWithdrawNotice] = useState<string | null>(null);

  const handleTrackApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = trackCode.trim().toUpperCase();
    const cleanEmail = trackEmail.trim();
    if (!cleanCode || !cleanEmail) {
      setTrackingError('Enter both your Application Code (e.g. CXAI-APP-001) and registered Email address.');
      return;
    }
    setTrackingError(null);
    setWithdrawNotice(null);
    setTrackingLoading(true);
    try {
      const res = await apiClient.get('/careers/track', {
        params: { application_code: cleanCode, email: cleanEmail },
      });
      setTrackedStatus(res.data);
    } catch (err) {
      setTrackedStatus(null);
      setTrackingError(getUserFriendlyErrorMessage(err));
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleWithdrawTrackedApplication = async () => {
    if (!trackedStatus) return;
    setWithdrawLoading(true);
    setTrackingError(null);
    try {
      const res = await apiClient.post('/careers/withdraw', {
        application_code: trackedStatus.application_code,
        email: trackEmail.trim(),
        reason: 'Candidate self-service DPDP withdrawal & erasure request',
      });
      setWithdrawNotice(
        res.data?.message ||
          `Application ${trackedStatus.application_code} and uploaded documents have been permanently deleted under the DPDP Act.`
      );
      setTrackedStatus(null);
    } catch (err) {
      setTrackingError(getUserFriendlyErrorMessage(err));
    } finally {
      setWithdrawLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    void apiClient
      .get('/careers/postings')
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch(() => {
        if (active) {
          setData({
            total: 0,
            departments: [],
            summary: { total_roles: 0, total_openings: 0, departments_count: 0 },
            postings: [],
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredPostings = useMemo(() => {
    const list = data?.postings ?? [];
    const q = searchQuery.trim().toLowerCase();
    const loc = locationQuery.trim().toLowerCase();
    return list.filter((p) => {
      if (selectedDepartment !== 'all' && p.department !== selectedDepartment) return false;
      if (selectedDegree !== 'all') {
        const degText = `${p.eligible_colleges} ${p.eligible_degrees}`.toLowerCase();
        if (!degText.includes(selectedDegree.toLowerCase())) return false;
      }
      if (loc) {
        const locText = `${p.location} ${p.employment_type}`.toLowerCase();
        if (!locText.includes(loc)) return false;
      }
      if (q) {
        const haystack = `${p.job_code} ${p.title} ${p.department} ${p.eligible_colleges} ${p.summary} ${p.skills.join(' ')} ${p.responsibilities.join(' ')} ${p.requirements.join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedDepartment, selectedDegree, locationQuery, searchQuery]);

  const departments = data?.departments ?? [];
  const summary = data?.summary ?? { total_roles: 0, total_openings: 0, departments_count: 0 };
  const hasActiveFilters =
    selectedDepartment !== 'all' ||
    selectedDegree !== 'all' ||
    searchQuery.trim() !== '' ||
    locationQuery.trim() !== '';

  const resetAllFilters = () => {
    setSelectedDepartment('all');
    setSelectedDegree('all');
    setSearchQuery('');
    setLocationQuery('');
  };

  const scrollToOpenRoles = () => {
    openRolesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="pt-16 sm:pt-20 pb-12 md:pb-8 px-3.5 sm:px-6 relative z-10 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-7">
        {/* Enterprise Hero + Search Job & Location Bar */}
        <section className="space-y-4 sm:space-y-5 max-w-5xl mx-auto">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 shadow-2xs leading-snug max-w-full">
              <span>ConvertXAI Enterprise Careers • Campus &amp; Lateral Hiring</span>
            </div>
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
              Build High-Impact AI &amp; <span className="gradient-text">Document Systems</span>
            </h1>
            <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-lg max-w-3xl mx-auto font-medium leading-relaxed">
              Explore department openings tailored for engineering, AI research, commerce, design, and operations talent. Clear college stream, age brackets, and compensation packages are published on every role.
            </p>
          </div>

          {/* Job & Location Search Box */}
          <div
            data-testid="careers-search-box"
            className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200/90 dark:border-slate-800 shadow-lg space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
              <div className="md:col-span-5 relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search open positions"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search job title, skill, code, or degree..."
                  className="input !pl-10 !pr-8 h-11 text-xs sm:text-sm"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear job search"
                    className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="md:col-span-4 relative flex items-center">
                <MapPin className="w-4 h-4 text-brand-500 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search by location"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="Location (Hyderabad, Bengaluru, Remote)"
                  className="input !pl-10 !pr-8 h-11 text-xs sm:text-sm"
                />
                {locationQuery && (
                  <button
                    type="button"
                    onClick={() => setLocationQuery('')}
                    aria-label="Clear location filter"
                    className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="md:col-span-3 flex gap-2">
                <button
                  type="button"
                  onClick={scrollToOpenRoles}
                  className="btn-primary flex-1 h-11 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Search className="w-4 h-4" />
                  <span>Find Jobs</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">Quick locations:</span>
                {['All Locations', 'Hyderabad', 'Bengaluru', 'Remote'].map((chip) => {
                  const chipVal = chip === 'All Locations' ? '' : chip;
                  const active = locationQuery.trim().toLowerCase() === chipVal.toLowerCase();
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setLocationQuery(chipVal)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${active
                        ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-300 dark:border-brand-700 text-brand-700 dark:text-brand-300'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                >
                  Reset all filters
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Employee Benefits & Perks */}
        <section
          data-testid="careers-benefits-section"
          className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 lg:p-7 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4 sm:space-y-5"
        >
          <div className="max-w-2xl">
            <span className="text-[11px] font-black uppercase tracking-wider text-brand-600 dark:text-brand-400">
              Why Join ConvertXAI
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-0.5">
              Employee Benefits, Growth &amp; Work Culture
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Built for high-ownership engineers, researchers, designers, and finance specialists from day one.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {COMPANY_BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <div
                  key={benefit.title}
                  className="p-4 sm:p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 hover:bg-white dark:hover:bg-slate-800/70 hover:border-brand-200 dark:hover:border-brand-800 transition-all flex flex-col gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${benefit.tone}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {benefit.badge}
                      </span>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug mt-0.5">
                        {benefit.title}
                      </h3>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {benefit.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How We Hire at ConvertXAI */}
        <section
          data-testid="careers-how-we-hire-section"
          className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 lg:p-7 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4 sm:space-y-5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
            <div className="max-w-2xl">
              <span className="text-[11px] font-black uppercase tracking-wider text-brand-600 dark:text-brand-400">
                Step-by-Step Selection Process • 5–7 Business Days
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-0.5">
                How We Hire at ConvertXAI
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                From submitting your 4-step application to credential verification, department interviews, and final Employee ID onboarding — here is exactly how every candidate is evaluated.
              </p>
            </div>
            <button
              type="button"
              onClick={scrollToOpenRoles}
              className="btn-primary text-xs sm:text-sm py-2.5 px-5 inline-flex items-center gap-1.5 self-start lg:self-auto shrink-0"
            >
              <Briefcase className="w-4 h-4 shrink-0" />
              <span>Browse Open Roles</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {/* 5-Stage Hiring Process Journey */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-3.5">
            {HOW_WE_HIRE_ROUNDS.map((round) => (
              <div
                key={round.step}
                className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-7 h-7 rounded-lg bg-brand-600 text-white font-mono text-xs font-black flex items-center justify-center shrink-0">
                      {round.step}
                    </span>
                    <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      {round.timeline}
                    </span>
                  </div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                    {round.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {round.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Department Interview Guide */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/30 p-4 sm:p-5 space-y-4">
            <div className="space-y-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  Interview &amp; Assessment Format by Stream
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select your college stream to preview what we evaluate and keep your documents ready.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(Object.keys(INTERVIEW_TRACK_GUIDES) as Array<keyof typeof INTERVIEW_TRACK_GUIDES>).map(
                  (trackKey) => {
                    const active = interviewTrack === trackKey;
                    return (
                      <button
                        key={trackKey}
                        type="button"
                        onClick={() => setInterviewTrack(trackKey)}
                        className={`w-full px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold border text-center leading-snug transition-colors cursor-pointer ${active
                          ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                      >
                        {INTERVIEW_TRACK_GUIDES[trackKey].label}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {(() => {
              const activeGuide = INTERVIEW_TRACK_GUIDES[interviewTrack];
              return (
                <div
                  data-testid={`interview-guide-${interviewTrack}`}
                  className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <div className="space-y-2 md:pr-4 md:border-r md:border-slate-100 dark:md:border-slate-800">
                    <p className="font-black uppercase tracking-wider text-[10px] text-brand-600 dark:text-brand-400">
                      Screening Format
                    </p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {activeGuide.assessment}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDegree(activeGuide.degreeFilter);
                        scrollToOpenRoles();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline pt-1 cursor-pointer"
                    >
                      <span>Filter roles for this stream</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2 md:pr-4 md:border-r md:border-slate-100 dark:md:border-slate-800">
                    <p className="font-black uppercase tracking-wider text-[10px] text-indigo-600 dark:text-indigo-400">
                      What Interviewers Look For
                    </p>
                    <ul className="space-y-1.5 list-disc pl-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                      {activeGuide.interviewFocus.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <p className="font-black uppercase tracking-wider text-[10px] text-emerald-600 dark:text-emerald-400">
                      Documents to Keep Ready
                    </p>
                    <ul className="space-y-1.5 text-slate-700 dark:text-slate-200 font-medium">
                      {activeGuide.checklist.map((item) => (
                        <li key={item} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Interactive Candidate Hiring Process Status Tracker */}
          <div
            data-testid="careers-hiring-tracker"
            className="rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/30 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  <span>Already Applied? Track Your Live Hiring Process Status</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Enter the Application Code and Email you submitted during the 4-step form to check your current round &amp; Admin verification progress.
                </p>
              </div>
            </div>

            <form onSubmit={handleTrackApplication} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4">
                <input
                  type="text"
                  aria-label="Track Application Code"
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value.toUpperCase())}
                  placeholder="Application Code (e.g. CXAI-APP-001)"
                  className="input text-xs sm:text-sm font-mono uppercase"
                />
              </div>
              <div className="sm:col-span-5">
                <input
                  type="email"
                  aria-label="Track Registered Email"
                  value={trackEmail}
                  onChange={(e) => setTrackEmail(e.target.value)}
                  placeholder="Registered Email Address"
                  className="input text-xs sm:text-sm"
                />
              </div>
              <div className="sm:col-span-3 flex">
                <button
                  type="submit"
                  disabled={trackingLoading}
                  className="btn-primary w-full text-xs sm:text-sm py-2 px-4 inline-flex items-center justify-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{trackingLoading ? 'Checking...' : 'Track Hiring Status'}</span>
                </button>
              </div>
            </form>

            {trackingError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{trackingError}</span>
              </div>
            )}

            {trackedStatus && (
              <div
                data-testid="careers-track-result"
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black text-brand-700 dark:text-brand-300">
                        {trackedStatus.application_code}
                      </span>
                      <span className={`badge text-xs ${getCareerStatusBadgeClass(trackedStatus.status)}`}>
                        {formatCareerStatusLabel(trackedStatus.status)}
                      </span>
                    </div>
                    <p className="text-sm font-black text-slate-900 dark:text-white mt-1">
                      {trackedStatus.job_title} •{' '}
                      <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                        {trackedStatus.department}
                      </span>
                    </p>
                  </div>
                  <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                    {trackedStatus.valid_until && (
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                        Verification Valid Until: {formatJoiningDateDisplay(trackedStatus.valid_until)}
                      </p>
                    )}
                    {trackedStatus.eligibility_notes && (
                      <p className="text-[11px] mt-0.5">{trackedStatus.eligibility_notes}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {trackedStatus.stages.map((st) => {
                    const isCompleted = st.state === 'completed';
                    const isCurrent = st.state === 'current';
                    const isRejected = st.state === 'rejected';
                    return (
                      <div
                        key={st.step}
                        className={`p-3 rounded-xl border text-xs space-y-1 ${isRejected
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                          : isCompleted
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : isCurrent
                              ? 'bg-brand-50 dark:bg-brand-950/50 border-brand-300 dark:border-brand-700 text-brand-800 dark:text-brand-200'
                              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-bold">
                          <span>Step {st.step}: {st.title}</span>
                          {isRejected ? (
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                          ) : isCompleted || isCurrent ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : null}
                        </div>
                        <p className="text-[11px] opacity-85">{st.detail}</p>
                      </div>
                    );
                  })}
                </div>

                {trackedStatus.rejection_reason && (
                  <p className="text-xs text-rose-700 dark:text-rose-300 font-semibold">
                    Reason: {trackedStatus.rejection_reason}
                  </p>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    DPDP Data Rights • Grievance Officer:{' '}
                    <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 dark:text-brand-400 font-semibold hover:underline">
                      grievance@ConvertXAI.com
                    </a>
                  </span>
                  <button
                    type="button"
                    disabled={withdrawLoading}
                    onClick={handleWithdrawTrackedApplication}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold text-xs transition-colors disabled:opacity-50"
                  >
                    {withdrawLoading ? 'Withdrawing...' : 'Withdraw & Delete Application Data (DPDP)'}
                  </button>
                </div>
              </div>
            )}

            {withdrawNotice && (
              <div
                data-testid="careers-withdraw-confirmation"
                className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{withdrawNotice}</span>
              </div>
            )}
          </div>
        </section>

        {/* Department Filter & Open Recruitments List */}
        <section ref={openRolesRef} id="open-recruitments" className="space-y-4 sm:space-y-5 scroll-mt-24">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
              <Briefcase className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span>Open Recruitments by Department</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Inspect full responsibilities, required qualifications, college stream, and age criteria, then click Apply Now for the 4-step application workflow.
            </p>
          </div>

          {/* Department Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDepartment('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${selectedDepartment === 'all'
                ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
            >
              All Departments ({summary.total_roles})
            </button>
            {departments.map((dept) => (
              <button
                key={dept}
                type="button"
                onClick={() => setSelectedDepartment(dept)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${selectedDepartment === dept
                  ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
              >
                {dept}
              </button>
            ))}
          </div>

          {/* Role Cards */}
          {loading ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-64 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse border border-slate-200 dark:border-slate-700"
                />
              ))}
            </div>
          ) : filteredPostings.length ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              {filteredPostings.map((posting) => {
                const isExpanded = expandedPostingId === posting.id;
                const hasMoreDetails =
                  (posting.responsibilities?.length ?? 0) > 0 ||
                  (posting.requirements?.length ?? 0) > 0;
                return (
                  <article
                    key={posting.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-lg hover:border-brand-300 dark:hover:border-brand-700 transition-all flex flex-col justify-between gap-3.5 sm:gap-4"
                  >
                    <div className="space-y-3 sm:space-y-3.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold whitespace-nowrap shrink-0">
                            {posting.department}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                            {posting.job_code}
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold whitespace-nowrap shrink-0">
                          {posting.openings_count} {posting.openings_count === 1 ? 'Opening' : 'Openings'}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                          {posting.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
                          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-semibold">
                            <MapPin className="w-3.5 h-3.5 text-brand-500" />
                            <span>{posting.location}</span>
                          </span>
                          <span>•</span>
                          <span>{posting.employment_type}</span>
                          <span>•</span>
                          <span>{posting.experience_range}</span>
                          <span>•</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {posting.compensation}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {posting.summary}
                      </p>

                      {/* College & Age Eligibility Box */}
                      <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2 text-xs">
                        <div className="flex items-start gap-2">
                          <Building2 className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
                          <p className="text-slate-700 dark:text-slate-200">
                            <span className="font-bold">Eligible Colleges:</span> {posting.eligible_colleges}
                            {posting.eligible_degrees ? (
                              <span className="text-slate-500 dark:text-slate-400">
                                {' '}
                                ({posting.eligible_degrees})
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                            <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>
                              <span className="font-bold">Age Limit:</span> {posting.min_age}–{posting.max_age} yrs
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            <span>
                              <span className="font-bold">Min Academics:</span> 10th ≥ {posting.min_tenth_percentage}% • 12th ≥{' '}
                              {posting.min_twelfth_percentage}% • CGPA ≥ {posting.min_cgpa}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {posting.skills.slice(0, 6).map((skill) => (
                          <span
                            key={skill}
                            className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>

                      {hasMoreDetails && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => setExpandedPostingId(isExpanded ? null : posting.id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>Hide Responsibilities &amp; Requirements</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>View Responsibilities &amp; Requirements</span>
                              </>
                            )}
                          </button>

                          {isExpanded && (
                            <div
                              data-testid={`posting-details-${posting.id}`}
                              className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs"
                            >
                              {posting.responsibilities?.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider text-[10px]">
                                    Key Responsibilities
                                  </p>
                                  <ul className="space-y-1 list-disc pl-4 text-slate-600 dark:text-slate-300">
                                    {posting.responsibilities.map((item, idx) => (
                                      <li key={idx}>{item}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {posting.requirements?.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider text-[10px]">
                                    Required Qualifications
                                  </p>
                                  <ul className="space-y-1 list-disc pl-4 text-slate-600 dark:text-slate-300">
                                    {posting.requirements.map((item, idx) => (
                                      <li key={idx}>{item}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2.5 pt-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Deadline: {posting.application_deadline ? formatJoiningDateDisplay(posting.application_deadline) : 'Rolling'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setActivePosting(posting)}
                        className="btn-primary text-xs sm:text-sm py-2 px-4 sm:px-5 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <BadgeCheck className="w-4 h-4 shrink-0" />
                        <span>Apply Now</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-2">
              <p className="text-base font-bold text-slate-900 dark:text-white">
                No open positions match your search, location, department, or college filter
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="btn-secondary text-xs px-4 py-2 mt-2"
              >
                Reset Filters
              </button>
            </div>
          )}
        </section>
      </div>

      {activePosting && (
        <CareerApplicationModal
          posting={activePosting}
          onClose={() => setActivePosting(null)}
        />
      )}
    </div>
  );
};

export default CareersPage;
