import React from 'react';

interface PlanComparisonMatrixProps {
  activePlanId: string;
}

export const PlanComparisonMatrix: React.FC<PlanComparisonMatrixProps> = ({ activePlanId }) => {
  return (
    <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs">
      <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 text-center">
        Detailed Plan Comparison Matrix
      </h2>
      <p className="text-slate-500 text-xs sm:text-sm text-center mb-6">
        Compare specifications side-by-side. Your active plan is highlighted below.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th className="pb-3 font-bold text-slate-900">Feature</th>
              <th className={`pb-3 font-bold text-center px-2 ${activePlanId === 'free' ? 'text-blue-700 bg-blue-50/80 rounded-t-lg' : 'text-slate-700'}`}>
                Free {activePlanId === 'free' && <span className="block text-[9px] uppercase text-blue-600 font-black">● Active</span>}
              </th>
              <th className={`pb-3 font-bold text-center px-2 ${activePlanId === 'student' ? 'text-amber-700 bg-amber-50/80 rounded-t-lg' : 'text-amber-600'}`}>
                Student {activePlanId === 'student' && <span className="block text-[9px] uppercase text-amber-600 font-black">● Active</span>}
              </th>
              <th className={`pb-3 font-bold text-center px-2 ${activePlanId === 'pro' ? 'text-blue-700 bg-blue-100/70 rounded-t-lg font-black' : 'text-blue-600'}`}>
                Pro {activePlanId === 'pro' && <span className="block text-[9px] uppercase text-blue-600 font-black">● Active</span>}
              </th>
              <th className={`pb-3 font-bold text-center px-2 ${activePlanId === 'business' ? 'text-purple-700 bg-purple-50/80 rounded-t-lg' : 'text-purple-600'}`}>
                Business {activePlanId === 'business' && <span className="block text-[9px] uppercase text-purple-600 font-black">● Active</span>}
              </th>
              <th className={`pb-3 font-bold text-center px-2 ${activePlanId === 'enterprise' ? 'text-indigo-700 bg-indigo-100/70 rounded-t-lg font-black' : 'text-indigo-600'}`}>
                Enterprise {activePlanId === 'enterprise' && <span className="block text-[9px] uppercase text-indigo-600 font-black">● Active</span>}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            <tr>
              <td className="py-3.5 font-bold text-slate-900">Monthly Conversions</td>
              <td className={`py-3.5 text-center font-medium ${activePlanId === 'free' ? 'bg-blue-50/40 text-blue-900 font-bold' : 'text-slate-600'}`}>10</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'student' ? 'bg-amber-50/40 text-amber-900 font-bold' : 'text-amber-600'}`}>100</td>
              <td className={`py-3.5 text-center font-bold ${activePlanId === 'pro' ? 'bg-blue-100/50 text-blue-900 font-black' : 'text-blue-600'}`}>1,000</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'business' ? 'bg-purple-50/40 text-purple-900 font-bold' : 'text-purple-600'}`}>Unlimited</td>
              <td className={`py-3.5 text-center font-bold ${activePlanId === 'enterprise' ? 'bg-indigo-100/50 text-indigo-900 font-black' : 'text-indigo-600'}`}>Unlimited (SLA)</td>
            </tr>
            <tr>
              <td className="py-3.5 font-bold text-slate-900">Cloud Storage</td>
              <td className={`py-3.5 text-center font-medium ${activePlanId === 'free' ? 'bg-blue-50/40 text-blue-900 font-bold' : 'text-slate-600'}`}>500 MB</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'student' ? 'bg-amber-50/40 text-amber-900 font-bold' : 'text-amber-600'}`}>5 GB</td>
              <td className={`py-3.5 text-center font-bold ${activePlanId === 'pro' ? 'bg-blue-100/50 text-blue-900 font-black' : 'text-blue-600'}`}>25 GB</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'business' ? 'bg-purple-50/40 text-purple-900 font-bold' : 'text-purple-600'}`}>100 GB</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'enterprise' ? 'bg-indigo-100/50 text-indigo-900 font-black' : 'text-indigo-600'}`}>200 GB</td>
            </tr>
            <tr>
              <td className="py-3.5 font-bold text-slate-900">Max File Size</td>
              <td className={`py-3.5 text-center font-medium ${activePlanId === 'free' ? 'bg-blue-50/40 text-blue-900 font-bold' : 'text-slate-600'}`}>10 MB</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'student' ? 'bg-amber-50/40 text-amber-900 font-bold' : 'text-amber-600'}`}>50 MB</td>
              <td className={`py-3.5 text-center font-bold ${activePlanId === 'pro' ? 'bg-blue-100/50 text-blue-900 font-black' : 'text-blue-600'}`}>200 MB</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'business' ? 'bg-purple-50/40 text-purple-900 font-bold' : 'text-purple-600'}`}>500 MB</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'enterprise' ? 'bg-indigo-100/50 text-indigo-900 font-black' : 'text-indigo-600'}`}>1 GB+</td>
            </tr>
            <tr>
              <td className="py-3.5 font-bold text-slate-900">AI Credits / month</td>
              <td className={`py-3.5 text-center font-medium ${activePlanId === 'free' ? 'bg-blue-50/40 text-blue-900 font-bold' : 'text-slate-600'}`}>20 Credits</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'student' ? 'bg-amber-50/40 text-amber-900 font-bold' : 'text-amber-600'}`}>100 Credits</td>
              <td className={`py-3.5 text-center font-bold ${activePlanId === 'pro' ? 'bg-blue-100/50 text-blue-900 font-black' : 'text-blue-600'}`}>500 Credits</td>
              <td className={`py-3.5 text-center font-semibold ${activePlanId === 'business' ? 'bg-purple-50/40 text-purple-900 font-bold' : 'text-purple-600'}`}>Unlimited</td>
              <td className={`py-3.5 text-center font-bold ${activePlanId === 'enterprise' ? 'bg-indigo-100/50 text-indigo-900 font-black' : 'text-indigo-600'}`}>Unlimited VIP</td>
            </tr>
            <tr>
              <td className="py-3.5 font-bold text-slate-900">Batch Zip Processing</td>
              <td className={`py-3.5 text-center text-slate-300 font-bold ${activePlanId === 'free' ? 'bg-blue-50/40' : ''}`}>—</td>
              <td className={`py-3.5 text-center text-emerald-600 font-bold text-base ${activePlanId === 'student' ? 'bg-amber-50/40' : ''}`}>✓</td>
              <td className={`py-3.5 text-center text-emerald-600 font-bold text-base ${activePlanId === 'pro' ? 'bg-blue-100/50' : ''}`}>✓</td>
              <td className={`py-3.5 text-center text-emerald-600 font-bold text-base ${activePlanId === 'business' ? 'bg-purple-50/40' : ''}`}>✓</td>
              <td className={`py-3.5 text-center text-emerald-600 font-bold text-base ${activePlanId === 'enterprise' ? 'bg-indigo-100/50' : ''}`}>✓</td>
            </tr>
            <tr>
              <td className="py-3.5 font-bold text-slate-900">REST API Access</td>
              <td className={`py-3.5 text-center text-slate-300 font-bold ${activePlanId === 'free' ? 'bg-blue-50/40' : ''}`}>—</td>
              <td className={`py-3.5 text-center text-slate-300 font-bold ${activePlanId === 'student' ? 'bg-amber-50/40' : ''}`}>—</td>
              <td className={`py-3.5 text-center text-emerald-600 font-bold text-base ${activePlanId === 'pro' ? 'bg-blue-100/50' : ''}`}>✓</td>
              <td className={`py-3.5 text-center text-emerald-600 font-bold text-base ${activePlanId === 'business' ? 'bg-purple-50/40' : ''}`}>✓</td>
              <td className={`py-3.5 text-center text-emerald-600 font-bold text-base ${activePlanId === 'enterprise' ? 'bg-indigo-100/50' : ''}`}>Dedicated</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
