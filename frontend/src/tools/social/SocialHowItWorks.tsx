import React from 'react';
import { Info } from 'lucide-react';

export const SocialHowItWorks: React.FC = () => {
  return (
    <>
      {/* 3-Step How It Works Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-pink-50 text-pink-600 font-black text-sm flex items-center justify-center mx-auto mb-3 border border-pink-200">
            1
          </div>
          <h3 className="font-bold text-slate-900 text-sm mb-1">Copy Link</h3>
          <p className="text-slate-600 text-xs leading-relaxed font-medium">
            Open Instagram, find the public Reel or video, and copy the link from the share menu.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 font-black text-sm flex items-center justify-center mx-auto mb-3 border border-purple-200">
            2
          </div>
          <h3 className="font-bold text-slate-900 text-sm mb-1">Paste & Analyze</h3>
          <p className="text-slate-600 text-xs leading-relaxed font-medium">
            Paste the link into the box above and click Download to retrieve HD media options.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 font-black text-sm flex items-center justify-center mx-auto mb-3 border border-emerald-200">
            3
          </div>
          <h3 className="font-bold text-slate-900 text-sm mb-1">Save in HD</h3>
          <p className="text-slate-600 text-xs leading-relaxed font-medium">
            Click Download Video (MP4) or Audio (MP3) to save the file directly to your device.
          </p>
        </div>
      </div>

      {/* Safety & Compliance Notice Box */}
      <div className="rounded-2xl p-4 border border-amber-200 bg-amber-50 text-amber-900 text-xs leading-relaxed flex items-start gap-3 shadow-2xs">
        <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-amber-950">Important Notice:</span> This tool strictly accesses publicly available content. Private accounts and DRM-protected media are not accessed. Always respect content creators' rights when downloading and sharing media.
        </div>
      </div>
    </>
  );
};
