import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Ban,
  CheckCircle,
  CreditCard,
  FileCog,
  Users,
} from 'lucide-react';
import apiClient from '@/api/client';
import { AnalyticsData } from '@/types';
import { DataCard, Loading, formatBytes } from './AdminCommon';

export function Overview() {
  const { data, isLoading } = useQuery<AnalyticsData>({
    queryKey: ['admin', 'analytics'],
    queryFn: async () => (await apiClient.get('/admin/analytics')).data,
    refetchInterval: 3000,
  });

  if (isLoading) return <Loading />;

  const cards = [
    { label: 'Total Users', value: data?.users.total ?? 0, icon: <Users className="w-5 h-5 text-blue-600" />, bg: 'bg-blue-50 border-blue-100' },
    { label: 'Active Users', value: data?.users.active ?? 0, icon: <Activity className="w-5 h-5 text-emerald-600" />, bg: 'bg-emerald-50 border-emerald-100' },
    { label: 'Files Stored', value: data?.files.total ?? 0, icon: <FileCog className="w-5 h-5 text-violet-600" />, bg: 'bg-violet-50 border-violet-100' },
    { label: 'Storage Used', value: formatBytes(data?.files.total_storage_bytes), icon: <CreditCard className="w-5 h-5 text-amber-600" />, bg: 'bg-amber-50 border-amber-100' },
    { label: 'Conversions', value: data?.jobs.completed ?? 0, icon: <CheckCircle className="w-5 h-5 text-cyan-600" />, bg: 'bg-cyan-50 border-cyan-100' },
    { label: 'Failed Jobs', value: data?.jobs.failed ?? 0, icon: <Ban className="w-5 h-5 text-rose-600" />, bg: 'bg-rose-50 border-rose-100' },
  ];

  return (
    <div className="space-y-6">
      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {cards.map((c) => (
          <div
            key={c.label}
            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-brand-200 transition-all duration-200"
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{c.label}</p>
              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${c.bg}`}>
                {c.icon}
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Analytics Charts / Cards */}
      <section className="grid lg:grid-cols-2 gap-5">
        <DataCard
          title="Most Used Tools"
          rows={data?.top_tools.map(x => [x.tool, x.count]) ?? []}
        />
        <DataCard
          title="Files by Category"
          rows={data?.files_by_category.map(x => [x.category || 'Other', x.count]) ?? []}
        />
      </section>
    </div>
  );
}
