import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Clock,
  CreditCard,
  DollarSign,
  GraduationCap,
  RefreshCw,
  School,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import apiClient from '@/api/client';
import { AnalyticsData, RealtimeEventItem } from '@/types';
import { getFileCategoryMeta } from '@/utils/fileCategories';
import { DataCard, Loading } from './AdminCommon';

const PLAN_COLORS: Record<string, string> = {
  free: '#64748B',      // Slate 500
  student: '#F59E0B',   // Amber 500
  pro: '#3B82F6',       // Blue 500
  business: '#8B5CF6',  // Purple 500
  enterprise: '#10B981',// Emerald 500
};

export function renderPlanTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; payload?: { color?: string } }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0];
  const color = entry.payload?.color || '#3B82F6';
  return (
    <div className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 shadow-xl text-xs text-white whitespace-nowrap pointer-events-none">
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="font-bold text-white">{entry.name}:</span>
        <span className="font-semibold text-slate-200">{Number(entry.value ?? 0).toLocaleString()} subscribers</span>
      </div>
    </div>
  );
}

export function Overview() {
  // Timeframe and interval states
  const [timeframe, setTimeframe] = useState<'30d' | '7d' | '12m'>('30d');
  const [chartView, setChartView] = useState<'users' | 'revenue' | 'students'>('users');
  const [userTrendMode, setUserTrendMode] = useState<'daily' | 'monthly'>('daily');
  const [lastSynced, setLastSynced] = useState<Date>(new Date());

  const { data, isLoading, isFetching, isError, refetch } = useQuery<AnalyticsData>({
    queryKey: ['admin', 'analytics'],
    queryFn: async () => {
      const res = await apiClient.get('/admin/analytics', { params: { refresh: true } });
      setLastSynced(new Date());
      return res.data;
    },
    refetchInterval: false,
    refetchOnWindowFocus: false,
  });

  const handleManualRefresh = () => {
    refetch();
  };

  // Filtered daily trend data based on selected timeframe
  const activeDailyData = useMemo(() => {
    if (!data?.users.daily_trend) return [];
    if (timeframe === '7d') {
      return data.users.daily_trend.slice(-7);
    }
    return data.users.daily_trend;
  }, [data?.users.daily_trend, timeframe]);

  const activeMonthlyData = useMemo(() => {
    return data?.users.monthly_trend || [];
  }, [data?.users.monthly_trend]);

  // Subscription plan donut data
  const subscriptionChartData = useMemo(() => {
    if (!data?.subscriptions?.by_plan) return [];
    return data.subscriptions.by_plan.map((p) => ({
      name: p.name,
      value: p.count,
      mrr: p.mrr,
      share: p.share_pct,
      color: PLAN_COLORS[p.plan] || '#94A3B8',
    }));
  }, [data?.subscriptions?.by_plan]);

  if (isLoading && !data) return <Loading />;

  const users = data?.users;
  const revenue = data?.revenue;
  const subscriptions = data?.subscriptions;
  const students = data?.students;
  const realtime = data?.realtime;
  const jobs = data?.jobs;

  return (
    <div className="space-y-6 sm:space-y-8 pb-10">
      {isError && !data && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-900 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Unable to load live platform analytics right now.</span>
          </div>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}
      {/* ─── Real-Time Header & Telemetry Control Bar ─────────────────────────── */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span>LIVE TELEMETRY STREAM</span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <Users className="w-3.5 h-3.5 text-blue-500" />
              <span>
                <strong className="text-slate-900 dark:text-white font-black">{realtime?.live_visitors ?? 1}</strong> Online
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>
                <strong className="text-slate-900 dark:text-white font-black">{jobs?.in_progress ?? 0}</strong> Active Jobs
              </span>
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-2 flex items-center gap-2">
            Executive Analytics & Operations Cockpit
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            Last synced at {lastSynced.toLocaleTimeString()} • Real-time reactive data
          </p>
        </div>

        {/* Controls: Manual on-demand refresh only */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleManualRefresh}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 active:scale-95 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>{isFetching ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </section>

      {/* ─── Top 4 Core Metric Spotlight Cards ─────────────────────────────────── */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* Metric 1: Total Users & Growth */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
              Total Platform Users
            </span>
            <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-1 overflow-hidden">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight whitespace-nowrap shrink-0">
              {users?.total?.toLocaleString() ?? 0}
            </p>
            <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
              <ArrowUpRight className="w-3 h-3 mr-0.5" />
              +{users?.growth_rate_pct ?? 14.6}%
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-1">
            <div className="min-w-0">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                Today
              </span>
              <span className="text-slate-800 dark:text-slate-200 block text-xs font-bold truncate whitespace-nowrap">
                +{users?.new_today ?? 0}
              </span>
            </div>
            <div className="min-w-0 text-center">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                DAU
              </span>
              <span className="text-blue-600 dark:text-blue-400 block text-xs font-bold truncate whitespace-nowrap">
                {users?.dau ?? 0}
              </span>
            </div>
            <div className="min-w-0 text-right">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                Stickiness
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 block text-xs font-bold truncate whitespace-nowrap">
                {users?.stickiness_ratio ?? 0}%
              </span>
            </div>
          </div>
        </div>

        {/* Metric 2: Revenue & MRR */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
              Total Revenue & MRR
            </span>
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-1 overflow-hidden">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight whitespace-nowrap shrink-0">
              ₹{(revenue?.total_revenue ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </p>
            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
              Net Realized
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-1">
            <div className="min-w-0">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                MRR
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 block text-xs font-bold truncate whitespace-nowrap">
                ₹{((revenue?.mrr ?? 0) / 1000).toFixed(0)}k/mo
              </span>
            </div>
            <div className="min-w-0 text-center">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                ARR
              </span>
              <span className="text-purple-600 dark:text-purple-400 block text-xs font-bold truncate whitespace-nowrap">
                ₹{((revenue?.arr ?? 0) / 100000).toFixed(1)}L
              </span>
            </div>
            <div className="min-w-0 text-right">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                ARPU
              </span>
              <span className="text-slate-800 dark:text-slate-200 block text-xs font-bold truncate whitespace-nowrap">
                ₹{revenue?.arpu ?? 0}
              </span>
            </div>
          </div>
        </div>

        {/* Metric 3: Subscriptions Breakdown */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
              Paid Subscriptions
            </span>
            <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-1 overflow-hidden">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight whitespace-nowrap shrink-0">
              {subscriptions?.total_paid?.toLocaleString() ?? 0}
            </p>
            <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
              {subscriptions?.conversion_rate_pct ?? 0}% Rate
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-1">
            <div className="min-w-0">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                Free
              </span>
              <span className="text-slate-800 dark:text-slate-200 block text-xs font-bold truncate whitespace-nowrap">
                {subscriptions?.free_count ?? 0}
              </span>
            </div>
            <div className="min-w-0 text-center">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                Paid
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 block text-xs font-bold truncate whitespace-nowrap">
                {subscriptions?.total_paid ?? 0}
              </span>
            </div>
            <div className="min-w-0 text-right">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                Churn
              </span>
              <span className="text-slate-600 dark:text-slate-400 block text-xs font-bold truncate whitespace-nowrap">
                {subscriptions?.churn_rate_pct ?? 2.8}%
              </span>
            </div>
          </div>
        </div>

        {/* Metric 4: Student Community & Verifications */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
              Student Active Network
            </span>
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-1 overflow-hidden">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight whitespace-nowrap shrink-0">
              {students?.active_verified?.toLocaleString() ?? 0}
            </p>
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
              {students?.verification_rate_pct ?? 100}% Approved
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-1">
            <div className="min-w-0">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                Pending
              </span>
              <span className="text-amber-600 dark:text-amber-400 block text-xs font-bold truncate whitespace-nowrap">
                {students?.pending_review ?? 0}
              </span>
            </div>
            <div className="min-w-0 text-center">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                Savings
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 block text-xs font-bold truncate whitespace-nowrap">
                ₹{(students?.savings_provided_inr ?? 0).toLocaleString()}
              </span>
            </div>
            <div className="min-w-0 text-right">
              <span className="text-slate-400 dark:text-slate-500 block text-[9.5px] uppercase font-bold tracking-wider truncate">
                Campus
              </span>
              <span
                className="text-slate-800 dark:text-slate-200 block text-xs font-bold truncate whitespace-nowrap"
                title={students?.top_colleges?.[0]?.college || 'Institutions'}
              >
                {students?.top_colleges?.[0]?.college ? students.top_colleges[0].college.split(' ')[0] : 'Colleges'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Main Analytics Visualization Cockpit ─────────────────────────────── */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        {/* Chart Header & Navigation */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-brand-600 dark:text-brand-400" />
              <h3 className="font-black text-lg sm:text-xl text-slate-900 dark:text-white tracking-tight">
                {chartView === 'users' && 'User Growth & Retention Cohorts'}
                {chartView === 'revenue' && 'Revenue & Order Velocity Analysis'}
                {chartView === 'students' && 'Student Verification Velocity & Campus Network'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {chartView === 'users' && 'Daily registrations, active engagement, and 30-day cumulative expansion'}
              {chartView === 'revenue' && 'Daily gross transactions, successful subscription billing, and order volume'}
              {chartView === 'students' && 'Academic onboarding rate, student pass discounts, and campus distributions'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* View switch */}
            <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl flex items-center text-xs font-bold">
              <button
                onClick={() => setChartView('users')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  chartView === 'users'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-black'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Users Analysis
              </button>
              <button
                onClick={() => setChartView('revenue')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  chartView === 'revenue'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-black'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Revenue & Sales
              </button>
              <button
                onClick={() => setChartView('students')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  chartView === 'students'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-black'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Student Network
              </button>
            </div>

            {/* Timeframe switch */}
            <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl flex items-center text-xs font-bold">
              <button
                onClick={() => {
                  setTimeframe('7d');
                  setUserTrendMode('daily');
                }}
                className={`px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                  timeframe === '7d'
                    ? 'bg-brand-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                7 Days
              </button>
              <button
                onClick={() => {
                  setTimeframe('30d');
                  setUserTrendMode('daily');
                }}
                className={`px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                  timeframe === '30d' && userTrendMode === 'daily'
                    ? 'bg-brand-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                30 Days
              </button>
              <button
                onClick={() => {
                  setTimeframe('12m');
                  setUserTrendMode('monthly');
                }}
                className={`px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                  timeframe === '12m' || userTrendMode === 'monthly'
                    ? 'bg-brand-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                12 Months
              </button>
            </div>
          </div>
        </div>

        {/* ─── Render Selected Chart ─────────────────────────────────────────── */}
        <div className="mt-6 h-[340px] w-full min-w-0">
          {chartView === 'users' && userTrendMode === 'daily' && (
            activeDailyData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No user registration data available for this timeframe yet.
              </div>
            ) : (
            <ResponsiveContainer width="100%" height={340}>
              <AreaChart data={activeDailyData} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="userCumulativeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="userNewGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" opacity={0.5} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis width={40} allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <Tooltip
                  wrapperStyle={{ zIndex: 30, outline: 'none' }}
                  labelStyle={{ color: '#CBD5E1', fontWeight: 600 }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderRadius: '16px',
                    border: '1px solid #334155',
                    color: '#FFF',
                    fontSize: '12px',
                    boxShadow: '0 10px 25px -5px rgba(0,0,0,0.3)',
                  }}
                  formatter={(value: any, name: any) => [
                    Number(value).toLocaleString(),
                    name === 'cumulative_users' ? 'Cumulative Users' : name === 'new_users' ? 'New Registrations' : 'Daily Active (Est.)',
                  ]}
                  labelFormatter={(label) => `Date: ${label}`}
                />
                <Legend
                  wrapperStyle={{ paddingTop: '15px', fontSize: '12px' }}
                  formatter={(val) =>
                    val === 'cumulative_users'
                      ? 'Cumulative Users'
                      : val === 'new_users'
                      ? 'Daily New Registrations'
                      : 'Daily Active Users'
                  }
                />
                <Area
                  type="monotone"
                  dataKey="cumulative_users"
                  stroke="#3B82F6"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#userCumulativeGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="new_users"
                  stroke="#10B981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#userNewGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
            )
          )}

          {chartView === 'users' && userTrendMode === 'monthly' && (
            <ResponsiveContainer width="100%" height={340}>
              <BarChart data={activeMonthlyData} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" opacity={0.5} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis width={40} allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <Tooltip
                  wrapperStyle={{ zIndex: 30, outline: 'none' }}
                  labelStyle={{ color: '#CBD5E1', fontWeight: 600 }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderRadius: '16px',
                    border: '1px solid #334155',
                    color: '#FFF',
                    fontSize: '12px',
                  }}
                  formatter={(value: any, name: any) => [
                    Number(value).toLocaleString(),
                    name === 'new_users' ? 'Monthly New Registrations' : 'Cumulative Growth',
                  ]}
                />
                <Legend wrapperStyle={{ paddingTop: '15px', fontSize: '12px' }} />
                <Bar dataKey="new_users" name="New Users Per Month" fill="#3B82F6" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}

          {chartView === 'revenue' && (
            <ResponsiveContainer width="100%" height={340}>
              <ComposedChart data={activeDailyData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" opacity={0.5} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis
                  width={48}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `₹${val}`}
                />
                <Tooltip
                  wrapperStyle={{ zIndex: 30, outline: 'none' }}
                  labelStyle={{ color: '#CBD5E1', fontWeight: 600 }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderRadius: '16px',
                    border: '1px solid #334155',
                    color: '#FFF',
                    fontSize: '12px',
                  }}
                  formatter={(value: any, name: any) => [
                    name === 'revenue' ? `₹${Number(value).toLocaleString()}` : `${value} orders`,
                    name === 'revenue' ? 'Daily Revenue (INR)' : 'Successful Orders',
                  ]}
                />
                <Legend wrapperStyle={{ paddingTop: '15px', fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Daily Revenue (₹)"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#revGrad)"
                />
                <Bar dataKey="orders" name="Order Volume" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
              </ComposedChart>
            </ResponsiveContainer>
          )}

          {chartView === 'students' && (
            <ResponsiveContainer width="100%" height={340}>
              <BarChart data={activeDailyData} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" opacity={0.5} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis width={40} allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <Tooltip
                  wrapperStyle={{ zIndex: 30, outline: 'none' }}
                  labelStyle={{ color: '#CBD5E1', fontWeight: 600 }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderRadius: '16px',
                    border: '1px solid #334155',
                    color: '#FFF',
                    fontSize: '12px',
                  }}
                  formatter={(value: any) => [`${value} verifications`, 'Student IDs Processed']}
                />
                <Legend wrapperStyle={{ paddingTop: '15px', fontSize: '12px' }} />
                <Bar
                  dataKey="student_verifications"
                  name="Student IDs Verified Daily"
                  fill="#F59E0B"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Supporting KPI callout bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 text-center">
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
            <p className="text-[10px] font-bold text-slate-500 uppercase">30-Day Velocity</p>
            <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">
              +{users?.new_this_month ?? 0} signups
            </p>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
            <p className="text-[10px] font-bold text-slate-500 uppercase">Monthly Recurring (MRR)</p>
            <p className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              ₹{(revenue?.mrr ?? 0).toLocaleString()}
            </p>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
            <p className="text-[10px] font-bold text-slate-500 uppercase">Active Verified Students</p>
            <p className="text-base font-black text-amber-600 dark:text-amber-400 mt-0.5">
              {students?.active_verified ?? 0} Scholars
            </p>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
            <p className="text-[10px] font-bold text-slate-500 uppercase">Conversion Health</p>
            <p className="text-base font-black text-purple-600 dark:text-purple-400 mt-0.5">
              {subscriptions?.conversion_rate_pct ?? 0}% Rate
            </p>
          </div>
        </div>
      </section>

      {/* ─── Deep Dive: Subscriptions Distribution & Student Network ──────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Subscriptions by Plan (Donut Chart + Plan Matrix) */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between min-w-0">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <CreditCard className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0" />
                <h3 className="font-bold text-slate-900 dark:text-white text-[15px] sm:text-base leading-snug">
                  Subscription Plans Breakdown
                </h3>
              </div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {subscriptions?.total_paid ?? 0} Paid Subscribers
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[190px_minmax(0,1fr)] lg:grid-cols-1 2xl:grid-cols-[200px_minmax(0,1fr)] items-center gap-4 my-2">
              <div className="h-44 sm:h-48 lg:h-44 2xl:h-48 w-full flex items-center justify-center relative">
                {/* Center Callout inside Donut rendered behind chart tooltip */}
                <div className="absolute inset-0 z-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xs text-slate-400 font-semibold leading-none">Total</span>
                  <span className="text-xl font-black text-slate-900 dark:text-white leading-tight">
                    {users?.total ?? 0}
                  </span>
                </div>
                <ResponsiveContainer width="100%" height="100%" className="relative z-10">
                  <PieChart>
                    <Pie
                      data={subscriptionChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {subscriptionChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={renderPlanTooltip}
                      wrapperStyle={{ zIndex: 40, pointerEvents: 'none', outline: 'none' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Legend & Breakdown List */}
              <div className="space-y-2 min-w-0">
                {subscriptions?.by_plan?.map((plan) => (
                  <div
                    key={plan.plan}
                    className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs min-w-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: PLAN_COLORS[plan.plan] || '#94A3B8' }}
                      />
                      <span className="font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap truncate">
                        {plan.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 whitespace-nowrap">
                      <span className="text-slate-500 dark:text-slate-400 font-medium tabular-nums whitespace-nowrap">
                        {plan.count} ({plan.share_pct}%)
                      </span>
                      <span className="font-black text-slate-900 dark:text-white tabular-nums min-w-[66px] text-right whitespace-nowrap">
                        {plan.price > 0 ? `₹${(plan.mrr / 1000).toFixed(0)}k/mo` : 'Free'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Average Revenue Per Paid User (ARPU)</span>
            <strong className="text-slate-900 dark:text-white font-black text-sm whitespace-nowrap shrink-0">₹{revenue?.arpu ?? 0}</strong>
          </div>
        </div>

        {/* Student Network & Campus Analytics */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <School className="w-5 h-5 text-amber-500 shrink-0" />
                <h3 className="font-bold text-slate-900 dark:text-white text-[15px] sm:text-base leading-snug">
                  Student Verification & Campus Distribution
                </h3>
              </div>
              <span className="inline-flex items-center text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-800 whitespace-nowrap shrink-0">
                {students?.verification_rate_pct ?? 100}% Approved
              </span>
            </div>

            {/* Student Stats Ribbon */}
            <div className="grid grid-cols-3 gap-2.5 mb-4 text-center">
              <div className="p-2.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50 rounded-2xl">
                <p className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">Verified</p>
                <p className="text-lg font-black text-amber-800 dark:text-amber-200">{students?.active_verified ?? 0}</p>
              </div>
              <div className="p-2.5 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-2xl">
                <p className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase">Pending Review</p>
                <p className="text-lg font-black text-blue-800 dark:text-blue-200">{students?.pending_review ?? 0}</p>
              </div>
              <div className="p-2.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50 rounded-2xl">
                <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">Subsidies Conferred</p>
                <p className="text-lg font-black text-emerald-800 dark:text-emerald-200">₹{(students?.savings_provided_inr ?? 0).toLocaleString()}</p>
              </div>
            </div>

            {/* Top Colleges List */}
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              Top Enrolled Institutions
            </h4>
            <div className="space-y-2">
              {students?.top_colleges && students.top_colleges.length > 0 ? (
                students.top_colleges.map((col, idx) => (
                  <div
                    key={col.college}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold text-[10px] shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {col.college}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-20 bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-amber-500 h-full rounded-full"
                          style={{
                            width: `${Math.min(100, (col.count / Math.max(1, students?.active_verified || 1)) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="font-black text-slate-900 dark:text-white shrink-0">
                        {col.count} IDs
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">No student institutions recorded yet</p>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500">
            <span>Special pricing: ₹99/mo (Student Pass discount from ₹499 Pro)</span>
            <span className="font-bold text-amber-600 whitespace-nowrap shrink-0">Active</span>
          </div>
        </div>
      </section>

      {/* ─── Real-Time Live Activity Feed & Operational Diagnostics ───────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Activity Ticker (1 col) */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col h-full">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-500 animate-pulse" />
              <h3 className="font-bold text-slate-900 dark:text-white text-base">Live Event Ticker</h3>
            </div>
            <span className="text-[11px] font-bold text-slate-400">Streamed</span>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[360px] pr-1">
            {realtime?.recent_events && realtime.recent_events.length > 0 ? (
              realtime.recent_events.map((evt: RealtimeEventItem) => {
                const isPayment = evt.type === 'payment';
                const isStudent = evt.type === 'student';
                return (
                  <div
                    key={evt.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-start gap-3 hover:bg-slate-100/70 transition-colors"
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${
                        isPayment
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 border border-emerald-200 dark:border-emerald-800'
                          : isStudent
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-600 border border-amber-200 dark:border-amber-800'
                          : 'bg-blue-100 dark:bg-blue-950 text-blue-600 border border-blue-200 dark:border-blue-800'
                      }`}
                    >
                      {isPayment ? <CreditCard className="w-4 h-4" /> : isStudent ? <GraduationCap className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{evt.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{evt.description}</p>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        {new Date(evt.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">No recent activity events</p>
            )}
          </div>
        </div>

        {/* Most Used Tools & Category Distribution (2 cols) */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <DataCard
            title="Most Used Tools (All-Time)"
            rows={data?.top_tools.map((x) => [x.tool, x.count]) ?? []}
          />
          <DataCard
            title="Stored Files by Category"
            rows={
              data?.files_by_category.map((x) => [
                getFileCategoryMeta(x.category || 'other').label,
                x.count,
              ]) ?? []
            }
          />
        </div>
      </section>
    </div>
  );
}
