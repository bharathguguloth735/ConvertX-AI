import React from 'react';
import { Crown, Check, GraduationCap } from 'lucide-react';
import { SUBSCRIPTION_PLANS, getPlanTierIndex, getStudentPlanEligibility } from '@/utils/tools';
import {
  DEFAULT_PLAN_CARD_THEME,
  PLAN_CARD_CTA_CURRENT_CLASS,
  PLAN_CARD_CTA_LOCKED_CLASS,
  PLAN_CARD_CTA_PRIMARY_CLASS,
  PLAN_CARD_CTA_SECONDARY_CLASS,
  PLAN_CARD_CTA_STUDENT_CLASS,
  PLAN_CARD_THEMES_DASHBOARD,
  getPlanTopBadge,
} from './planCardHelpers';
import { PLAN_SLIDER_CARD_WIDTH_CLASS, PlanSliderTrack } from './PlanSliderTrack';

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
  const studentEligibility = getStudentPlanEligibility(studentStatus);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          <span>Available Plans &amp; Upgrades</span>
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">• Real-time activation via UPI or Card</span>
        </h2>
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
          Active Plan: <strong className="text-slate-900 dark:text-white capitalize">{currentPlanName}</strong>
        </span>
      </div>

      <PlanSliderTrack
        items={SUBSCRIPTION_PLANS}
        activePlanId={activePlanId}
        ariaLabel="Available subscription plans slider"
      >
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent = plan.id === activePlanId;
          const isStudent = plan.id === 'student';
          const planTierIndex = getPlanTierIndex(plan.id);
          const isNextUpgrade = nextPlan?.id === plan.id;
          const isLowerTier = planTierIndex < activeTierIndex;
          const isLocked = isCurrent || isLowerTier || activePlanId === 'enterprise';
          const planTheme = PLAN_CARD_THEMES_DASHBOARD[plan.id] || DEFAULT_PLAN_CARD_THEME;
          const topBadge = getPlanTopBadge({
            planId: plan.id,
            isCurrent,
            isNextUpgrade,
            studentBadgeLabel: studentEligibility.badgeLabel,
          });

          return (
            <div
              key={plan.id}
              aria-disabled={isLocked}
              className={`relative min-w-0 ${PLAN_SLIDER_CARD_WIDTH_CLASS} rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all border ${planTheme.border} ${
                isLocked ? 'cursor-not-allowed' : ''
              } ${
                isCurrent ? 'ring-2 ring-emerald-500 bg-emerald-50/20' : isNextUpgrade ? 'ring-2 ring-brand-500/50 shadow-md' : ''
              }`}
            >
              <div>
                <div className="min-h-[34px] mb-2 flex items-center justify-center">
                  {topBadge && (
                    <div
                      className={`max-w-full inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-black uppercase text-center leading-tight ${topBadge.className}`}
                    >
                      {topBadge.showGraduationCap && <GraduationCap className="w-3.5 h-3.5 shrink-0" />}
                      <span>{topBadge.label}</span>
                    </div>
                  )}
                </div>

                <h3 className={`font-black text-lg mb-1 flex items-center gap-1.5 ${planTheme.titleColor}`}>
                  {plan.name}
                  {isStudent && <GraduationCap className="w-4 h-4 text-amber-500 shrink-0" />}
                  {plan.id === 'pro' && <Crown className="w-4 h-4 text-amber-500 shrink-0" />}
                </h3>
                <div className="mb-3">
                  {isStudent ? (
                    <div>
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-2xl font-black text-amber-600 dark:text-amber-400">₹99</span>
                        <span className="text-slate-600 dark:text-slate-400 line-through text-xs font-semibold">₹499</span>
                        <span className="text-slate-500 dark:text-slate-400 text-xs font-medium">/month</span>
                      </div>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold mt-1">
                        {studentEligibility.subtitle}
                      </p>
                    </div>
                  ) : (
                    <div>
                      <span className={`text-2xl font-black ${planTheme.priceColor}`}>
                        {plan.price === 0 ? 'Free' : `₹${plan.price}`}
                      </span>
                      {plan.price > 0 && <span className="text-slate-500 dark:text-slate-400 text-xs font-medium ml-1">/month</span>}
                    </div>
                  )}
                </div>

                <ul className="space-y-2 mb-5 text-xs font-medium">
                  {plan.features.map((f) => (
                    <li
                      key={f.label}
                      className={`flex items-start gap-1.5 ${f.included ? 'text-slate-700 dark:text-slate-200' : 'text-slate-600 dark:text-slate-400 line-through'}`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${f.included ? 'text-emerald-600 font-bold' : 'text-slate-300 dark:text-slate-600'}`}
                      />
                      <span>{f.label}</span>
                    </li>
                  ))}
                  <li className="flex items-start gap-1.5 text-slate-700 dark:text-slate-200">
                    <Check className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-emerald-600 font-bold" />
                    <span>{plan.sessionExpiryLabel} session</span>
                  </li>
                </ul>
              </div>

              <div>
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-plan-cta={plan.id}
                    className={PLAN_CARD_CTA_CURRENT_CLASS}
                  >
                    <Check className="w-4 h-4 text-emerald-600 font-bold shrink-0" />
                    <span>{plan.id === 'enterprise' ? 'Already Current Plan • Final Tier' : 'Already Current Plan'}</span>
                  </button>
                ) : isLowerTier || activePlanId === 'enterprise' ? (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-plan-cta={plan.id}
                    className={PLAN_CARD_CTA_LOCKED_CLASS}
                  >
                    Included in {currentPlanName} Tier
                  </button>
                ) : isStudent && studentEligibility.isPendingReview ? (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-plan-cta={plan.id}
                    className={PLAN_CARD_CTA_LOCKED_CLASS}
                    title="Your Student ID application is pending Admin review (2 to 4 hours). Continue on Free plan until approved."
                  >
                    <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                    <span>{studentEligibility.cardCtaLabel}</span>
                  </button>
                ) : isStudent ? (
                  <button
                    type="button"
                    data-plan-cta={plan.id}
                    onClick={() => handleSelectPlan(plan)}
                    className={PLAN_CARD_CTA_STUDENT_CLASS}
                  >
                    <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                    <span>{studentEligibility.cardCtaLabel}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-plan-cta={plan.id}
                    onClick={() => handleSelectPlan(plan)}
                    className={isNextUpgrade ? PLAN_CARD_CTA_PRIMARY_CLASS : PLAN_CARD_CTA_SECONDARY_CLASS}
                  >
                    {isNextUpgrade ? `Next Upgrade • ${plan.name}` : `Upgrade to ${plan.name}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </PlanSliderTrack>
    </div>
  );
};

export default PlanTierGrid;
