import { useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Activity,
  CreditCard,
  FileCog,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { FileFlowBackground } from '@/components/FileFlowBackground';
import {
  JobsView,
  LogsView,
  ModelSettingsView,
  Overview,
  PaymentsView,
  SecurityView,
  StudentsView,
  SystemSettingsView,
  SystemView,
  TicketsView,
  ToolsView,
  UsersView,
} from '@/components/admin';

type Tab =
  | 'overview'
  | 'users'
  | 'students'
  | 'jobs'
  | 'payments'
  | 'tickets'
  | 'tools'
  | 'security'
  | 'system-settings'
  | 'logs'
  | 'system'
  | 'model-settings';

const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
  { id: 'students', label: 'Student IDs', icon: <GraduationCap className="w-4 h-4" /> },
  { id: 'jobs', label: 'Processing Jobs', icon: <FileCog className="w-4 h-4" /> },
  { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'tickets', label: 'Support Tickets', icon: <LifeBuoy className="w-4 h-4" /> },
  { id: 'tools', label: 'Tool Management', icon: <Wrench className="w-4 h-4" /> },
  { id: 'security', label: 'Security Center', icon: <ShieldAlert className="w-4 h-4" /> },
  { id: 'system-settings', label: 'System Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'logs', label: 'Audit Logs', icon: <ShieldCheck className="w-4 h-4" /> },
  { id: 'system', label: 'System Monitor', icon: <Activity className="w-4 h-4" /> },
  { id: 'model-settings', label: 'Model Settings', icon: <Sliders className="w-4 h-4" /> },
];

export default function AdminPage() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');

  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const exit = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="h-screen w-full flex bg-[#F8FAFC] text-slate-800 relative font-sans overflow-hidden">
      <FileFlowBackground />

      {/* Modern Light Sidebar Matching Landing Page — completely locked in place */}
      <aside className="w-64 shrink-0 flex-shrink-0 border-r border-slate-200/80 bg-white/85 backdrop-blur-xl p-4 hidden md:flex flex-col h-screen shadow-xs z-20">
        {/* Brand Header */}
        <Link to="/" className="flex items-center gap-2.5 px-3 py-3 border-b border-slate-100 mb-3 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center text-white font-bold shadow-md shadow-brand-500/20 group-hover:scale-105 transition-transform">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="font-black text-lg text-slate-900 tracking-tight">DocuFlow <span className="gradient-text">Admin</span></span>
            <p className="text-[10px] font-semibold text-slate-600 tracking-wider">MANAGEMENT PORTAL</p>
          </div>
        </Link>

        {/* Navigation Tabs */}
        <nav className="space-y-1 mt-1 flex-1 overflow-y-auto pr-1">
          {tabs.map((item) => {
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 text-left ${isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 border border-blue-600'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
                  }`}
              >
                <span className={isActive ? 'text-white' : 'text-slate-500'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Card & Logout */}
        <div className="pt-3 border-t border-slate-100 mt-auto space-y-2">
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200/60">
            <div className="w-8 h-8 rounded-lg bg-brand-500/10 text-brand-600 flex items-center justify-center font-bold text-xs">
              {user.username?.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">{user.username}</p>
              <p className="text-[10px] text-slate-500 font-medium">Platform Admin</p>
            </div>
          </div>
          <button
            onClick={exit}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Exit to Homepage
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-7xl mx-auto w-full relative z-10 h-screen">
        {/* Top Navbar Header */}
        <header className="flex items-center justify-between pb-6 mb-6 border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-brand-700 bg-brand-50 border border-brand-200 mb-1.5 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>SECURE WORKSPACE</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {tabs.find((x) => x.id === tab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200/80 shadow-2xs">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              <span>Administrator Mode</span>
            </span>
            <button
              onClick={exit}
              className="md:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </header>

        {/* Mobile Horizontal Tabs */}
        <div className="md:hidden flex gap-2 overflow-x-auto pb-3 mb-4 -mx-4 px-4 no-scrollbar">
          {tabs.map((item) => {
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all ${isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 shadow-2xs'
                  }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab Views */}
        {tab === 'overview' && <Overview />}
        {tab === 'users' && <UsersView />}
        {tab === 'students' && <StudentsView />}
        {tab === 'jobs' && <JobsView />}
        {tab === 'payments' && <PaymentsView />}
        {tab === 'tickets' && <TicketsView />}
        {tab === 'tools' && <ToolsView />}
        {tab === 'security' && <SecurityView />}
        {tab === 'system-settings' && <SystemSettingsView />}
        {tab === 'logs' && <LogsView />}
        {tab === 'system' && <SystemView />}
        {tab === 'model-settings' && <ModelSettingsView />}
      </main>
    </div>
  );
}
