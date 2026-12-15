import React from 'react';
import { motion } from 'framer-motion';
import { Wrench, Clock, ArrowRight, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import BackToToolsButton from '@/components/BackToToolsButton';

interface ToolMaintenanceNoticeProps {
  toolName: string;
  reason?: string;
  eta?: string;
  category?: string;
  isAdmin?: boolean;
  onAdminBypass?: () => void;
}

export const ToolMaintenanceNotice: React.FC<ToolMaintenanceNoticeProps> = ({
  toolName,
  reason = 'This tool is temporarily undergoing scheduled calibration, engine updates, and cloud performance optimizations.',
  eta = '~30 minutes',
  category: _category,
  isAdmin: _isAdmin = false,
  onAdminBypass: _onAdminBypass,
}) => {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12">
      <div className="mb-6 flex items-center justify-between gap-4 flex-wrap">
        <BackToToolsButton label="Back to Tools" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl border border-amber-200/80 p-6 sm:p-10 shadow-xl overflow-hidden relative"
      >
        {/* Glow ambient background */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col items-center text-center max-w-xl mx-auto">
          {/* Status Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200 mb-5 shadow-2xs">
            <Wrench className="w-3.5 h-3.5 text-amber-600 animate-spin" />
            <span>Tool Maintenance Work</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-3">
            {toolName} is Under Maintenance
          </h1>

          <div className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-4 sm:p-5 w-full text-left mb-6 shadow-2xs">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider mb-1">
                  Scope of Work
                </h4>
                <p className="text-xs sm:text-sm text-amber-800 font-medium leading-relaxed mb-2">
                  {reason}
                </p>
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Estimated Recovery: {eta}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Regret the Inconvenience Note */}
          <p className="text-xs sm:text-sm text-slate-500 italic leading-relaxed mb-8">
            We sincerely regret any inconvenience to your workflow. Our engineering team is actively working on
            this tool and it will be back online shortly with improved processing speeds and higher fidelity output.
          </p>

          {/* Alternative Working Tools */}
          <div className="w-full border-t border-slate-100 pt-6">
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center justify-center gap-1.5">
              <span>Alternative Operational Tools Available Now</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              <Link
                to="/tools?category=pdf"
                className="p-3.5 rounded-2xl bg-slate-50 hover:bg-brand-50/50 border border-slate-200 hover:border-brand-200 transition-all flex items-center justify-between group shadow-2xs"
              >
                <div>
                  <h5 className="font-bold text-xs text-slate-900 group-hover:text-brand-700 transition-colors">
                    PDF & Document Tools
                  </h5>
                  <p className="text-[11px] text-slate-500">Merge, Compress, Convert, & Sign</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-brand-600 group-hover:translate-x-1 transition-all" />
              </Link>

              <Link
                to="/tools?category=ai"
                className="p-3.5 rounded-2xl bg-slate-50 hover:bg-brand-50/50 border border-slate-200 hover:border-brand-200 transition-all flex items-center justify-between group shadow-2xs"
              >
                <div>
                  <h5 className="font-bold text-xs text-slate-900 group-hover:text-brand-700 transition-colors">
                    AI Intelligence Suite
                  </h5>
                  <p className="text-[11px] text-slate-500">Document Chat, Analyzer, & Translate</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-brand-600 group-hover:translate-x-1 transition-all" />
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
