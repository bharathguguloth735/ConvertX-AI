import React from 'react';
import { Crown, GraduationCap, Sparkles } from 'lucide-react';
import { SUBSCRIPTION_PLANS } from '@/utils/tools';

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
  return (
    <>
      {/* Student Program Banner — ONLY shown to Free users */}
      {activePlanId === 'free' && (
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-amber-500/10 via-brand-500/10 to-purple-500/10 border border-amber-300 bg-white/90 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1 shadow-xs">
                  <GraduationCap className="w-3.5 h-3.5 text-amber-600" />
                  Special Student Program
                </span>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  Flat ₹99 / Month
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                Are you a <span className="text-amber-600">College</span> or <span className="text-blue-600">University</span> Student?
              </h3>
              <p className="text-slate-700 text-xs sm:text-sm max-w-xl font-medium leading-relaxed">
                Unlock 100 high-speed conversions, 50 AI Document requests, and full Pro tool capabilities for just <strong className="text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded">₹99/month</strong>. Upload your student card for instant AI student verification.
              </p>
            </div>
            <button
              onClick={() => {
                if (studentStatus?.is_eligible_for_9_rupees) {
                  handleSelectPlan({ ...SUBSCRIPTION_PLANS.find((p) => p.id === 'student'), price: 99 });
                } else {
                  setIsStudentModalOpen(true);
                }
              }}
              className="py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-blue-600 text-white hover:opacity-95 transition-transform active:scale-95 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-white" />
              <span>
                {studentStatus?.is_eligible_for_9_rupees ? 'Claim ₹99 Student Plan' : 'Verify ID for ₹99 Plan'}
              </span>
            </button>
          </div>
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
                You receive 100 high-speed conversions, 50 AI requests, and 5 GB cloud storage.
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
