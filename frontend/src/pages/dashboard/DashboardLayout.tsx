import React from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  ShieldCheck,
  Settings,
  Files,
  BarChart2,
  Crown,
} from 'lucide-react';
import { DashboardSidebar } from './DashboardSidebar';
import { useGmailSidebar } from '@/components/common/SidebarShell';
import { NavbarProfileMenu } from '@/components/common/NavbarProfileMenu';
import { NotificationCenter } from '@/components/NotificationCenter';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';

export const DashboardLayout: React.FC = () => {
  const sidebar = useGmailSidebar();

  const { user, logout } = useAuthStore((s) => ({ user: s.user, logout: s.logout }));
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {}
    logout();
    navigate('/');
    toast.success('Logged out successfully');
  };

  return (
    <div className="h-[100dvh] w-full flex bg-[#FFFDFD] bg-[radial-gradient(ellipse_at_top_left,rgba(239,68,68,0.02)_0%,transparent_46%),radial-gradient(ellipse_at_bottom_right,rgba(220,38,38,0.016)_0%,transparent_46%)] dark:bg-[#050307] dark:bg-[radial-gradient(ellipse_at_top_left,rgba(239,68,68,0.04)_0%,transparent_50%)] text-slate-900 dark:text-slate-100 font-sans overflow-hidden">
      {/* Persistent Gmail-style Sidebar: Compact symbol rail on mobile (< md), hover-expandable & collapsible on PC */}
      <aside
        aria-label="Workspace sidebar"
        data-collapsed={sidebar.isMobile || sidebar.collapsed ? 'true' : 'false'}
        data-hover-expanded={sidebar.isHoverOverlayActive ? 'true' : 'false'}
        onMouseEnter={sidebar.handleMouseEnter}
        onMouseLeave={sidebar.handleMouseLeave}
        onTouchStart={sidebar.handleTouchStart}
        onTouchEnd={sidebar.handleTouchEnd}
        className={`relative flex flex-shrink-0 ${
          sidebar.isMobile ? 'w-[60px]' : sidebar.collapsed ? 'w-[72px]' : 'w-72'
        } bg-white dark:bg-slate-900 h-full select-none transition-[width] duration-200 ${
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
          <DashboardSidebar
            collapsed={sidebar.effectiveAsideCollapsed}
            compactRail={sidebar.isMobile}
            isHoverExpanded={sidebar.isHoverOverlayActive}
            onToggleCollapse={sidebar.handleHamburgerToggle}
            onHoverEnter={sidebar.handleMouseEnter}
          />
        </div>
      </aside>

      {/* Mobile Touch-Expanded Drawer Overlay (slides out from compact symbol rail) */}
      {sidebar.mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          onTouchStart={sidebar.handleTouchStart}
          onTouchEnd={sidebar.handleTouchEnd}
        >
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
            onClick={() => sidebar.setMobileOpen(false)}
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation drawer"
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="relative w-72 max-w-[82vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl flex-shrink-0 overflow-hidden flex flex-col rounded-r-3xl z-10"
          >
            <DashboardSidebar mobile onClose={() => sidebar.setMobileOpen(false)} />
          </motion.div>
        </div>
      )}

      {/* Main Content Area — scrolls independently beside the locked sidebar */}
      <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 overflow-hidden bg-slate-50 dark:bg-slate-950">
        {/* Header: full-width edge-to-edge cross alignment with sidebar header */}
        <header className="w-full h-[68px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-4 flex-shrink-0 z-30 shadow-xs">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Search — hidden on xs */}
            <div className="relative hidden sm:flex items-center flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search files, tools, or documents..."
                className="input text-sm !pl-10 pr-4 py-2.5 w-full bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 rounded-xl"
                id="dashboard-search"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0">
            {/* Notifications Dropdown */}
            <NotificationCenter variant="dashboard" buttonId="notifications-btn" />

            {/* Admin Portal quick switcher — placed in the top-right header matching AdminPanel's Workspace button */}
            {user?.role === 'admin' && (
              <Link
                to="/admin"
                id="admin-panel-link"
                aria-label="Admin Panel"
                title="Open Admin Management Portal"
                className="inline-flex items-center gap-2 h-11 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                <span className="sm:hidden">Admin</span>
                <span className="hidden sm:inline">Admin Panel</span>
              </Link>
            )}

            {/* User Profile Dropdown */}
            <NavbarProfileMenu
              buttonId="settings-btn"
              ariaLabel="User Profile and Settings"
              name={user?.full_name || user?.username}
              email={user?.email}
              subtitle={`${user?.plan || 'Free'} Plan`}
              avatarUrl={user?.avatar_url}
              badges={[
                { label: `${user?.plan || 'Free'} Plan`, tone: 'info' },
                ...(user?.role === 'admin' ? [{ label: 'Admin', tone: 'warning' as const }] : []),
              ]}
              links={[
                {
                  to: '/dashboard/settings',
                  label: 'Account Settings',
                  icon: <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
                },
                {
                  to: '/dashboard/files',
                  label: 'My Converted Files',
                  icon: <Files className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
                },
                {
                  to: '/dashboard/usage',
                  label: 'Usage & Quotas',
                  icon: <BarChart2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
                },
                {
                  to: '/dashboard/subscription',
                  label: 'Subscription Tier',
                  icon: <Crown className="w-4 h-4 text-amber-500" />,
                  variant: 'gradient',
                },
                ...(user?.role === 'admin'
                  ? [
                      {
                        to: '/admin',
                        label: 'Admin Management Portal',
                        icon: <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />,
                        variant: 'brand' as const,
                      },
                    ]
                  : []),
              ]}
              onLogout={handleLogout}
            />
          </div>
        </header>

        {/* Scrollable Main content area */}
        <main
          className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-clip overscroll-y-auto touch-pan-y p-3 pb-24 sm:p-5 sm:pb-24 md:pb-6 lg:p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
