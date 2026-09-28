import React, { useState, useEffect } from 'react';
import { useLiveViewers } from '@/hooks/useLiveViewers';
import { Radio, Users } from 'lucide-react';

interface AnimatedVisitorCounterProps {
  className?: string;
}

export const AnimatedVisitorCounter: React.FC<AnimatedVisitorCounterProps> = ({ className = '' }) => {
  const { liveViewers, totalViews } = useLiveViewers();
  const [activeTab, setActiveTab] = useState<'live' | 'total'>('live');
  const [animKey, setAnimKey] = useState<number>(0);

  // Active count based on selected tab (live viewers by default)
  const displayCount = activeTab === 'live' ? Math.max(1, liveViewers) : totalViews;

  // Format with dynamic digit boxes (no forced awkward 0580 if it's 1 or 580)
  const digitsStr = activeTab === 'live'
    ? String(Math.max(1, liveViewers)).padStart(2, '0')
    : String(totalViews).padStart(Math.max(3, String(totalViews).length), '0');

  useEffect(() => {
    setAnimKey(prev => prev + 1);
  }, [displayCount]);

  return (
    <div
      className={`bg-white/95 border border-slate-200/90 rounded-2xl p-3.5 shadow-sm text-center w-full max-w-[220px] backdrop-blur-xs transition-all flex flex-col items-center justify-center ${className}`}
    >
      {/* Mode Switcher Tabs */}
      <div className="flex items-center p-0.5 bg-slate-100 rounded-xl mb-3 border border-slate-200/60 w-full">
        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            activeTab === 'live'
              ? 'bg-white text-blue-700 shadow-xs border border-slate-200/70'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span>Live Viewers</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('total')}
          className={`flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            activeTab === 'total'
              ? 'bg-white text-blue-700 shadow-xs border border-slate-200/70'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-3 h-3 text-slate-500" />
          <span>Total Visits</span>
        </button>
      </div>

      {/* Header Label */}
      <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase mb-2">
        {activeTab === 'live' ? (
          <>
            <Radio className="w-3 h-3 text-emerald-500 animate-pulse" />
            <span className="text-slate-700 font-extrabold">Active Viewers Online</span>
          </>
        ) : (
          <span className="text-slate-700 font-extrabold">Total Platform Visitors</span>
        )}
      </div>

      {/* Numbers display wrap with rolling digit boxes */}
      <div className="flex justify-center items-center gap-1.5 mb-2">
        {digitsStr.split('').map((digit, index) => (
          <div
            key={`${activeTab}-${index}`}
            className="w-[28px] h-[36px] bg-[#f8fafc] border border-slate-200/90 rounded-md text-lg font-black text-blue-600 flex items-center justify-center overflow-hidden shadow-2xs font-mono select-none"
          >
            <span
              key={`${digit}-${animKey}`}
              className="inline-block animate-roll-up"
              style={{ animationDelay: `${index * 40}ms` }}
            >
              {digit}
            </span>
          </div>
        ))}
      </div>

      {/* Live status caption */}
      <div className="text-[10px] text-slate-400 font-medium">
        {activeTab === 'live' ? (
          <span>{Math.max(1, liveViewers)} active viewer{liveViewers === 1 ? '' : 's'} right now</span>
        ) : (
          <span>{totalViews.toLocaleString()} total platform visits</span>
        )}
      </div>
    </div>
  );
};

export default AnimatedVisitorCounter;
