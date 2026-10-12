import React from 'react';
import { Crown, Check, GraduationCap } from 'lucide-react';
import { SUBSCRIPTION_PLANS, getPlanTierIndex } from '@/utils/tools';

export interface PlanTierGridProps {
  activePlanId: string;
  activeTierIndex: number;
  currentPlanName: string;
  nextPlan: any;
  studentStatus: any;
  handleSelectPlan: (plan: any) => void;
}

export const PlanTierGrid: React.FC<PlanTierGridProps> = ({
  activePlanId,
  activeTierIndex,
  currentPlanName,
  nextPlan,
  studentStatus,
  handleSelectPlan,
}) => {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <span>Available Plans & Upgrades</span>
          <span className="text-xs font-normal text-slate-500">• Real-time activation via UPI or Card</span>
        </h2>
        <span className="text-xs font-semibold text-slate-600">
          Active Plan: <strong className="text-slate-900 capitalize">{currentPlanName}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent = plan.id === activePlanId;
          const isStudent = plan.id === 'student';
          const isStudentEligible = isStudent && studentStatus?.is_eligible_for_9_rupees;
          const planTierIndex = getPlanTierIndex(plan.id);
          const isNextUpgrade = nextPlan?.id === plan.id;
          const isLowerTier = planTierIndex < activeTierIndex;

          const planTheme = {
            free: {
              titleColor: 'text-slate-900',
              priceColor: 'text-slate-900',
              border: 'border-slate-200 bg-white hover:border-slate-300',
            },
            student: {
              titleColor: 'text-amber-600',
              priceColor: 'text-amber-600',
              border: 'border-amber-300 ring-2 ring-amber-400/20 bg-amber-50/15 hover:border-amber-400',
            },
            pro: {
              titleColor: 'text-blue-600',
              priceColor: 'text-blue-600',
              border: 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/10 shadow-md',
            },
            business: {
              titleColor: 'text-purple-600',
              priceColor: 'text-purple-600',
              border: 'border-slate-200 bg-white hover:border-purple-300',
            },
            enterprise: {
              titleColor: 'text-indigo-600',
              priceColor: 'text-indigo-600',
              border: 'border-indigo-400 ring-2 ring-indigo-500/20 bg-indigo-50/10 shadow-md',
            },
          }[plan.id as 'free' | 'student' | 'pro' | 'business' | 'enterprise'] || {
            titleColor: 'text-slate-900',
            priceColor: 'text-slate-900',
            border: 'border-slate-200 bg-white',
          };

          return (
            <div
              key={plan.id}
              className={`relative rounded-2xl p-5 pt-6 flex flex-col justify-between transition-all border ${planTheme.border} ${
                isCurrent ? 'ring-2 ring-emerald-500 bg-emerald-50/20' : isNextUpgrade ? 'ring-2 ring-blue-500/50 shadow-md' : ''
              }`}
            >
              {isCurrent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-emerald-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-md tracking-wider">
                  Current Active Plan
                </div>
              )}
              {!isCurrent && isNextUpgrade && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-md tracking-wider animate-pulse">
                  Recommended Next Upgrade
                </div>
              )}
              {!isCurrent && !isNextUpgrade && plan.id === 'enterprise' && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-sm tracking-wider">
                  Top Tier (Final Plan)
                </div>
              )}
              {!isCurrent && !isNextUpgrade && isStudent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1">
                  <GraduationCap className="w-3 h-3" />
                  <span>{isStudentEligible ? 'ID Verified (₹99)' : 'Student ₹99'}</span>
                </div>
              )}
              {!isCurrent && !isNextUpgrade && plan.id === 'pro' && !isStudent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-sm tracking-wider">
                  Most Popular
                </div>
              )}

              <div>
                <h3 className={`font-black text-lg mt-1 mb-1 flex items-center gap-1.5 ${planTheme.titleColor}`}>
                  {plan.name}
                  {isStudent && <GraduationCap className="w-4 h-4 text-amber-500" />}
                  {plan.id === 'pro' && <Crown className="w-4 h-4 text-amber-500" />}
                </h3>
                <div className="mb-3">
                  {isStudent ? (
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-amber-600">₹99</span>
                      <span className="text-slate-400 line-through text-xs font-semibold">₹499</span>
                      <span className="text-slate-500 text-xs font-medium ml-1">/month</span>
                    </div>
                  ) : (
                    <div>
                      <span className={`text-2xl font-black ${planTheme.priceColor}`}>
                        {plan.price === 0 ? 'Free' : `₹${plan.price}`}
                      </span>
                      {plan.price > 0 && <span className="text-slate-500 text-xs font-medium ml-1">/month</span>}
                    </div>
                  )}
                </div>

                <ul className="space-y-2 mb-6 text-xs font-medium">
                  {plan.features.map((f) => (
                    <li
                      key={f.label}
                      className={`flex items-start gap-1.5 ${f.included ? 'text-slate-700' : 'text-slate-400 line-through'}`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${f.included ? 'text-emerald-600 font-bold' : 'text-slate-300'}`}
                      />
                      <span>{f.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                {isCurrent ? (
                  <div className="text-center py-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs">
                    <Check className="w-4 h-4 text-emerald-600 font-bold" />
                    <span>Current Active Plan</span>
                  </div>
                ) : isLowerTier ? (
                  <div className="text-center py-2 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200">
                    Included in Current Plan
                  </div>
                ) : isStudent ? (
                  <button
                    onClick={() => handleSelectPlan(plan)}
                    className="w-full py-2.5 rounded-xl font-bold text-xs transition-all bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-white shadow-md flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>{isStudentEligible ? 'Claim for ₹99' : 'Verify ID for ₹99'}</span>
                  </button>
                ) : (
                  <button
                    onClick={() => handleSelectPlan(plan)}
                    className={`w-full py-2.5 rounded-xl font-bold text-xs transition-all duration-200 active:scale-95 cursor-pointer ${
                      isNextUpgrade
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                        : 'btn-secondary text-slate-800 font-semibold'
                    }`}
                  >
                    {isNextUpgrade ? `Next Upgrade • ${plan.name}` : `Upgrade to ${plan.name}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PlanTierGrid;
