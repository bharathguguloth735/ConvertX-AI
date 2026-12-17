import React from 'react';
import { AlertCircle, Clock, Crown, GraduationCap } from 'lucide-react';
import { SUBSCRIPTION_PLANS, getStudentPlanEligibility } from '@/utils/tools';

export interface StudentBannerProps {
  activePlanId: string;
  studentStatus: any;
  nextPlan: any;
  handleSelectPlan: (plan: any) => void;
  setIsStudentModalOpen: (open: boolean) => void;
}

export const StudentBanner: React.FC<StudentBannerProps> = ({
  activePlanId,
  studentStatus,
  nextPlan,
  handleSelectPlan,
  setIsStudentModalOpen,
}) => {
  const studentEligibility = getStudentPlanEligibility(studentStatus);

  return (
    <>
      {/* Student Program Banner — ONLY shown to Free users */}
      {activePlanId === 'free' && (
        <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:px-5 sm:py-4 lg:px-6 lg:py-4 bg-gradient-to-r from-amber-500/10 via-brand-500/10 to-purple-500/10 border border-amber-300 bg-white/90 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 md:gap-5">
            <div className="space-y-1.5 min-w-0 flex-1">
              <h3 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
                Are you a <span className="text-amber-600">College</span> or <span className="text-blue-600">University</span> Student?
              </h3>
              <p className="text-slate-700 text-xs sm:text-sm font-medium leading-relaxed">
                Unlock 100 high-speed conversions, 100 AI Intelligence credits &amp; full Pro tool capabilities for just <strong className="text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded whitespace-nowrap">₹99/month</strong> once Admin approves your Student ID (2–4 hours).
              </p>
            </div>
            <button
              onClick={() => {
                if (studentEligibility.isVerified) {
                  handleSelectPlan({ ...SUBSCRIPTION_PLANS.find((p) => p.id === 'student'), price: 99 });
                } else {
                  setIsStudentModalOpen(true);
                }
              }}
              className="w-full md:w-auto py-3 px-4 sm:px-6 rounded-2xl font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 text-center leading-tight whitespace-normal bg-gradient-to-r from-amber-500 to-blue-600 text-white hover:opacity-95 transition-transform active:scale-95 cursor-pointer shrink-0"
            >
              <GraduationCap className="w-4 h-4 text-white shrink-0" />
              <span>{studentEligibility.bannerCtaLabel}</span>
            </button>
          </div>
          {studentEligibility.isPendingReview && (
            <div
              role="status"
              className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2"
            >
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Application Pending Admin Verification:</strong> Please wait 2 to 4 hours for Admin approval. Student Plan subscription is disabled until approved — continue using your Free plan in the meantime.
              </span>
            </div>
          )}
          {studentStatus?.status === 'rejected' && (
            <div
              role="status"
              className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Student ID Rejected:</strong>{' '}
                  {studentStatus?.verification_details?.rejection_reason ||
                    'Your previous submission was not approved.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsStudentModalOpen(true)}
                className="text-xs font-bold text-rose-700 hover:text-rose-900 underline whitespace-nowrap self-start sm:self-auto shrink-0 cursor-pointer"
              >
                Re-upload Clearer ID →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Verified Student Info Strip — ONLY for Student tier users */}
      {activePlanId === 'student' && (
        <div className="rounded-2xl p-4 bg-amber-50/80 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900">Active Student Program</h4>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  ID Verified • ₹99/mo
                </span>
              </div>
              <p className="text-xs text-slate-600">
                You receive 100 high-speed conversions, 100 AI Intelligence credits, and 5 GB cloud storage.
              </p>
            </div>
          </div>
          {nextPlan && (
            <button
              onClick={() => handleSelectPlan(nextPlan)}
              className="btn-primary py-2 px-4 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              Upgrade to Pro (₹499)
            </button>
          )}
        </div>
      )}
    </>
  );
};

export default StudentBanner;
