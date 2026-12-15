import React from 'react';
import { Zap, Bot, HardDrive } from 'lucide-react';

export interface UsageQuotaCardsProps {
  conversionsUsed: number;
  maxConversions: number;
  conversionsPct: number;
  aiUsed: number;
  maxAi: number;
  aiPct: number;
  storageUsedGb: number;
  storageMaxGb: number;
  storagePct: number;
}

export const UsageQuotaCards: React.FC<UsageQuotaCardsProps> = ({
  conversionsUsed,
  maxConversions,
  conversionsPct,
  aiUsed,
  maxAi,
  aiPct,
  storageUsedGb,
  storageMaxGb,
  storagePct,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* Conversions Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-blue-600" /> Monthly Conversions
          </span>
          <span className="text-xs font-bold text-slate-900">
            {conversionsUsed} / {maxConversions === -1 ? 'Unlimited' : maxConversions}
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden p-0.5">
          <div
            className="h-full bg-blue-600 rounded-full transition-all duration-500"
            style={{ width: `${maxConversions === -1 ? 15 : conversionsPct}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-500">
          {maxConversions === -1 ? 'Unlimited high-speed processing' : `${Math.max(0, maxConversions - conversionsUsed)} remaining this month`}
        </p>
      </div>

      {/* AI Credits Ticket Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <Bot className="w-4 h-4 text-purple-600" /> AI Credits Tracker
          </span>
          <span className="text-xs font-bold text-slate-900">
            {aiUsed} used / {maxAi === -1 ? 'Unlimited' : `${maxAi} total`}
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden p-0.5">
          <div
            className="h-full bg-purple-600 rounded-full transition-all duration-500"
            style={{ width: `${maxAi === -1 ? 15 : aiPct}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-500">
          {maxAi === -1
            ? 'Unlimited AI Intelligence credits available'
            : `${Math.max(0, maxAi - aiUsed)} AI credits remaining available`}
        </p>
      </div>

      {/* Cloud Storage Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-emerald-600" /> Cloud Storage
          </span>
          <span className="text-xs font-bold text-slate-900">
            {storageUsedGb} GB / {storageMaxGb} GB
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden p-0.5">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
            style={{ width: `${storagePct}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-500">
          Encrypted storage with instant one-click downloads
        </p>
      </div>
    </div>
  );
};

export default UsageQuotaCards;
