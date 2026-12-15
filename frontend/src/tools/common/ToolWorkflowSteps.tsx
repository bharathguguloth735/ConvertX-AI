import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2 } from 'lucide-react';

export interface WorkflowStep {
  step: number;
  title: string;
  desc: string;
}

export interface ToolWorkflowStepsProps {
  steps?: WorkflowStep[];
}

export const ToolWorkflowSteps: React.FC<ToolWorkflowStepsProps> = ({ steps }) => {
  const { t } = useTranslation();

  const defaultSteps: WorkflowStep[] = [
    {
      step: 1,
      title: t('toolDetails.step1Upload', 'Upload Document'),
      desc: t('toolDetails.step1UploadDesc', 'Drop file or browse on left canvas'),
    },
    {
      step: 2,
      title: t('toolDetails.step2Process', 'Auto-Process & Customize'),
      desc: t('toolDetails.step2ProcessDesc', 'Lossless optimization'),
    },
    {
      step: 3,
      title: t('toolDetails.step3Download', 'Instant Download'),
      desc: t('toolDetails.step3DownloadDesc', 'Ready immediately with zero wait'),
    },
  ];

  const activeSteps = steps && steps.length === 3 ? steps : defaultSteps;

  return (
    <div className="space-y-2">
      <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
        <CheckCircle2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
        <span>{t('toolDetails.processingWorkflow', 'Processing Workflow')}</span>
      </div>

      <div className="space-y-1.5">
        {activeSteps.map((ws) => (
          <div
            key={ws.step}
            className={`flex items-start gap-2.5 p-2 sm:p-2.5 rounded-xl border text-xs ${
              ws.step === 1
                ? 'bg-brand-50/70 dark:bg-brand-950/50 border-brand-100 dark:border-brand-900/60'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/60'
            }`}
          >
            <div
              className={`w-6 h-6 rounded-lg font-bold flex items-center justify-center text-[11px] shrink-0 mt-0.5 ${
                ws.step === 1
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {ws.step}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <span className="block font-bold text-slate-900 dark:text-white leading-snug">{ws.title}</span>
              <span className="block text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-snug">{ws.desc}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
