import React from 'react';
import { motion } from 'framer-motion';
import { Lock, Zap, GraduationCap, Building2, ArrowRight, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import BackToToolsButton from '@/components/BackToToolsButton';

interface ToolPlanGatedNoticeProps {
  toolName: string;
  category?: string;
  requiredPlan: string;
  userPlan?: string;
  isAdmin?: boolean;
  onAdminBypass?: () => void;
}

export const ToolPlanGatedNotice: React.FC<ToolPlanGatedNoticeProps> = ({
  toolName,
  requiredPlan,
  userPlan = 'free',
  isAdmin = false,
  onAdminBypass,
}) => {
  const cleanReq = (requiredPlan || 'free').toLowerCase();
  const cleanUser = (userPlan || 'free').toLowerCase();

  const planMeta =
    cleanReq === 'student'
      ? {
          title: 'Student Plan',
          badgeClass: 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/80 dark:text-purple-300 dark:border-purple-800',
          icon: <GraduationCap className="w-8 h-8 text-purple-600 dark:text-purple-400" />,
          buttonClass: 'bg-purple-600 hover:bg-purple-700 text-white',
          ctaText: 'Verify Student ID or Upgrade',
          ctaLink: '/pricing?tier=student',
        }
      : cleanReq === 'enterprise'
      ? {
          title: 'Enterprise Plan',
          badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/80 dark:text-indigo-300 dark:border-indigo-800',
          icon: <Building2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />,
          buttonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
          ctaText: 'Upgrade to Enterprise',
          ctaLink: '/pricing?tier=enterprise',
        }
      : {
          title: 'Paid (Pro) Plan',
          badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-800',
          icon: <Zap className="w-8 h-8 text-amber-600 dark:text-amber-400" />,
          buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
          ctaText: 'Upgrade to Pro',
          ctaLink: '/pricing?tier=pro',
        };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12">
      <div className="mb-6 flex items-center justify-between gap-4 flex-wrap">
        <BackToToolsButton label="Back to Tools" />
        {isAdmin && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Admin Plan Override</span>
            </span>
          </div>
        )}
      </div>

      {isAdmin && (
        <div className="bg-slate-900 text-white rounded-2xl p-4 mb-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shadow-md border border-slate-800">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <p className="font-bold text-white">Administrator Plan Gating Preview</p>
              <p className="text-slate-400 text-[11px]">
                This tool is restricted to <span className="text-amber-300 font-bold uppercase">{cleanReq}</span> users. Visitors on lower tiers see this prompt.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onAdminBypass && (
              <button
                type="button"
                onClick={onAdminBypass}
                className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold transition-all cursor-pointer"
              >
                🔓 Bypass & Use Tool
              </button>
            )}
            <Link
              to="/admin?tab=tools"
              className="px-3.5 py-1.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-white font-bold transition-all shadow-sm"
            >
              ⚙️ Manage in Tool Management
            </Link>
          </div>
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-10 shadow-xl overflow-hidden relative"
      >
        <div className="flex flex-col items-center text-center max-w-xl mx-auto">
          {/* Plan Icon Orb */}
          <div className="w-16 h-16 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center mb-5 shadow-xs">
            {planMeta.icon}
          </div>

          {/* Badge */}
          <div className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border mb-4 ${planMeta.badgeClass}`}>
            <Lock className="w-3.5 h-3.5" />
            <span>Requires {planMeta.title}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-3">
            {toolName} is Exclusive to {planMeta.title} Members
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-6 font-normal">
            Unlock full access to {toolName} with an active <span className="font-bold text-slate-900 dark:text-white">{planMeta.title}</span>. Your current subscription tier is <span className="font-bold text-slate-900 dark:text-white uppercase">{cleanUser}</span>.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full">
            <Link
              to={planMeta.ctaLink}
              className={`w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm shadow-md transition-all active:scale-95 inline-flex items-center justify-center gap-2 ${planMeta.buttonClass}`}
            >
              <span>{planMeta.ctaText}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/tools"
              className="w-full sm:w-auto px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-sm text-slate-700 dark:text-slate-200 transition-colors inline-flex items-center justify-center"
            >
              Browse 50+ Free Tools
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default ToolPlanGatedNotice;
