import React from 'react';
import { Info } from 'lucide-react';

const HOW_IT_WORKS_STEPS = [
  {
    step: 1,
    title: 'Copy Link',
    description: 'Open Instagram, find the public Reel or video, and copy the link from the share menu.',
    badgeClass: 'bg-brand-50 text-brand-600 border-brand-200',
  },
  {
    step: 2,
    title: 'Paste & Analyze',
    description: 'Paste the link into the box above and click Download to retrieve HD media options.',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  {
    step: 3,
    title: 'Save in HD',
    description: 'Click Download Video (MP4) or Audio (MP3) to save the file directly to your device.',
    badgeClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  },
] as const;

export const SocialHowItWorks: React.FC = () => {
  return (
    <>
      {/* 3-Step How It Works Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        {HOW_IT_WORKS_STEPS.map((item) => (
          <div
            key={item.step}
            className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start gap-3 text-left sm:block sm:text-center shadow-xs"
          >
            <div
              className={`w-9 h-9 rounded-xl font-black text-sm flex items-center justify-center shrink-0 sm:mx-auto sm:mb-2.5 border ${item.badgeClass}`}
            >
              {item.step}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm mb-1">{item.title}</h3>
              <p className="text-slate-600 text-xs leading-relaxed font-medium">{item.description}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Safety & Compliance Notice Box */}
      <div className="rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3 border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-[11px] sm:text-xs leading-relaxed flex items-start sm:items-center gap-2.5 sm:gap-3 shadow-2xs">
        <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5 sm:mt-0" />
        <p className="min-w-0">
          <span className="font-bold text-amber-950 dark:text-amber-100">Important Notice:</span> This tool strictly accesses publicly available content. Private or DRM-protected media are excluded — always respect creators&apos; rights.
        </p>
      </div>
    </>
  );
};
