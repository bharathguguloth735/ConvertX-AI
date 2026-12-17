import { useState, useMemo, useRef, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LayoutDashboard, Search } from 'lucide-react';
import { useGmailSidebar } from '@/components/common/SidebarShell';
import { NavbarProfileMenu } from '@/components/common/NavbarProfileMenu';
import { NotificationCenter } from '@/components/NotificationCenter';
import { useAuthStore } from '@/store/authStore';
import { revokeServerSession } from '@/api/client';
import { ConvertXPageSkeleton } from '@/components/SkeletonLoaders';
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
  AdminCareerApplicationsView,
  AdminEmployeesView,
  AdminMaintenanceView,
  AdminAiAnalyticsView,
  AdminCreditsView,
  AdminLoginActivityView,
  AdminUploadHistoryView,
  AdminSidebar,
  adminTabs,
  type AdminTabId,
} from '@/components/admin';

export default function AdminPage() {
  const { user, accessToken, refreshToken, isHydratingSession, logout } = useAuthStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AdminTabId>('overview');
  const [uploadHistoryUserId, setUploadHistoryUserId] = useState<string | null>(null);
  const sidebar = useGmailSidebar();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const matchingTabs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return adminTabs.filter((item) => item.label.toLowerCase().includes(q)).slice(0, 6);
  }, [searchQuery]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  if (!user && isHydratingSession) return <ConvertXPageSkeleton />;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const exit = () => {
    logout();
    if (accessToken || refreshToken) {
      void revokeServerSession(accessToken, refreshToken);
    }
    navigate('/');
  };

  const operatorName = user.full_name || user.username || 'Admin';

  const selectTab = (nextTab: AdminTabId) => {
    if (nextTab !== 'upload-history') {
      setUploadHistoryUserId(null);
    }
    setTab(nextTab);
  };

  const selectTabFromSearch = (tabId: AdminTabId) => {
    selectTab(tabId);
    setSearchQuery('');
    setSearchFocused(false);
  };

  return (
    <div className="h-[100dvh] w-full flex bg-[#F8FAFC] dark:bg-slate-950 text-slate-800 dark:text-slate-100 relative font-sans overflow-hidden">
      <FileFlowBackground />

      {/* Persistent Gmail-style Sidebar: Compact symbol rail on mobile (< md), hover-expandable & collapsible on PC */}
      <aside
        aria-label="Admin portal sidebar"
        data-collapsed={sidebar.isMobile || sidebar.collapsed ? 'true' : 'false'}
        data-hover-expanded={sidebar.isHoverOverlayActive ? 'true' : 'false'}
        onMouseEnter={sidebar.handleMouseEnter}
        onMouseLeave={sidebar.handleMouseLeave}
        onTouchStart={sidebar.handleTouchStart}
        onTouchEnd={sidebar.handleTouchEnd}
        className={`relative flex shrink-0 ${
          sidebar.isMobile ? 'w-[60px]' : sidebar.collapsed ? 'w-[72px]' : 'w-72'
        } h-full shadow-xs select-none transition-[width] duration-200 ${
          sidebar.isHoverOverlayActive ? 'z-40' : 'z-20'
        }`}
      >
        <div
          className={
            sidebar.isHoverOverlayActive
              ? 'absolute inset-y-0 left-0 w-72 h-full shadow-2xl shadow-slate-900/15 dark:shadow-black/50 z-40'
              : 'w-full h-full'
          }
        >
          <AdminSidebar
            activeTab={tab}
            onSelectTab={selectTab}
            userName={operatorName}
            avatarUrl={user.avatar_url}
            onExit={exit}
            collapsed={sidebar.effectiveAsideCollapsed}
            compactRail={sidebar.isMobile}
            isHoverExpanded={sidebar.isHoverOverlayActive}
            onToggleCollapse={sidebar.handleHamburgerToggle}
            onHoverEnter={sidebar.handleMouseEnter}
          />
        </div>
      </aside>

      {/* Mobile Touch-Expanded Admin Drawer Overlay */}
      {sidebar.mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          onTouchStart={sidebar.handleTouchStart}
          onTouchEnd={sidebar.handleTouchEnd}
        >
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm transition-opacity"
            onClick={() => sidebar.setMobileOpen(false)}
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Admin management navigation drawer"
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="relative w-72 max-w-[82vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden rounded-r-3xl z-10"
          >
            <AdminSidebar
              mobile
              activeTab={tab}
              onSelectTab={selectTab}
              userName={operatorName}
              avatarUrl={user.avatar_url}
              onExit={exit}
              onClose={() => sidebar.setMobileOpen(false)}
            />
          </motion.div>
        </div>
      )}

      {/* Main Content Area — full edge-to-edge right pane matching DashboardLayout */}
      <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 overflow-hidden relative z-10">
        {/* Pinned Edge-to-Edge Top Navbar Header aligned at h-[68px] with SidebarBrandHeader */}
        <header className="w-full h-[68px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-4 flex-shrink-0 z-30 shadow-xs">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Quick-jump admin section search matching User Dashboard navbar */}
            <div ref={searchRef} className="relative hidden sm:flex items-center flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                id="admin-search"
                aria-label="Search admin sections"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matchingTabs.length > 0) {
                    e.preventDefault();
                    selectTabFromSearch(matchingTabs[0].id);
                  } else if (e.key === 'Escape') {
                    setSearchFocused(false);
                  }
                }}
                placeholder="Search admin sections, tools, or settings..."
                className="input text-sm !pl-10 pr-4 py-2.5 w-full bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 rounded-xl"
              />
              {searchFocused && matchingTabs.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl py-1.5 z-50 overflow-hidden">
                  {matchingTabs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTabFromSearch(item.id)}
                      className="w-full flex items-center justify-between px-4 py-2 text-sm text-left text-slate-700 dark:text-slate-200 hover:bg-brand-50 dark:hover:bg-brand-950/50 hover:text-brand-700 dark:hover:text-brand-300 font-medium transition-colors cursor-pointer"
                    >
                      <span>{item.label}</span>
                      {item.id === tab && (
                        <span className="text-[11px] font-bold text-brand-600 dark:text-brand-400">Active</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <NotificationCenter variant="dashboard" buttonId="admin-notifications-btn" />

            <NavbarProfileMenu
              buttonId="admin-profile-btn"
              ariaLabel="Admin Profile and Account Menu"
              name={operatorName}
              email={user.email}
              subtitle="Platform Admin"
              avatarUrl={user.avatar_url}
              badges={[
                { label: 'Platform Admin', tone: 'info' },
                { label: 'Admin', tone: 'warning' },
              ]}
              links={[
                {
                  to: '/dashboard',
                  label: 'User Dashboard',
                  icon: <LayoutDashboard className="w-4 h-4 text-brand-600 dark:text-brand-400" />,
                  variant: 'brand',
                },
              ]}
              onLogout={exit}
            />
          </div>
        </header>

        {/* Scrollable Edge-to-Edge Main View */}
        <main
          className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-clip overscroll-y-auto touch-pan-y p-3 pb-12 sm:p-5 lg:p-6"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* Tab Views */}
        {tab === 'overview' && <Overview />}
        {tab === 'ai-analytics' && <AdminAiAnalyticsView />}
        {tab === 'credits' && <AdminCreditsView />}
        {tab === 'users' && (
          <UsersView
            onInspectHistory={(uid) => {
              setUploadHistoryUserId(uid);
              setTab('upload-history');
            }}
          />
        )}
        {tab === 'upload-history' && (
          <AdminUploadHistoryView
            initialUserId={uploadHistoryUserId}
            onClearInitialUser={() => setUploadHistoryUserId(null)}
          />
        )}
        {tab === 'students' && <StudentsView />}
        {tab === 'employees' && <AdminEmployeesView section="directory" onNavigateSection={setTab} />}
        {tab === 'employees-documents' && <AdminEmployeesView section="documents" onNavigateSection={setTab} />}
        {tab === 'employees-careers' && <AdminCareerApplicationsView initialTab="applications" />}
        {tab === 'employees-recruitments' && <AdminCareerApplicationsView initialTab="postings" />}
        {tab === 'jobs' && <JobsView />}
        {tab === 'payments' && <PaymentsView />}
        {tab === 'tickets' && <TicketsView />}
        {tab === 'tools' && <ToolsView />}
        {tab === 'maintenance' && <AdminMaintenanceView />}
        {tab === 'security' && <SecurityView />}
        {tab === 'login-activity' && <AdminLoginActivityView />}
        {tab === 'system-settings' && <SystemSettingsView />}
        {tab === 'logs' && <LogsView />}
        {tab === 'system' && <SystemView />}
        {tab === 'model-settings' && <ModelSettingsView />}
        </main>
      </div>
    </div>
  );
}
