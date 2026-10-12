import React, { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Menu, Search, Bell, User } from 'lucide-react';
import { DashboardSidebar } from './DashboardSidebar';

export const DashboardLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="h-screen w-full flex bg-slate-50 text-slate-900 font-sans overflow-hidden">
      {/* Desktop Sidebar: Completely locked in place, cannot move on scroll */}
      <aside className="hidden lg:flex flex-shrink-0 w-64 bg-white border-r border-slate-200 h-screen z-20 select-none">
        <DashboardSidebar />
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <motion.div
            initial={{ x: -320 }}
            animate={{ x: 0 }}
            exit={{ x: -320 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="relative w-72 max-w-[85vw] h-full bg-white border-r border-slate-200 shadow-2xl flex-shrink-0 overflow-y-auto"
          >
            <DashboardSidebar mobile onClose={() => setSidebarOpen(false)} />
          </motion.div>
        </div>
      )}

      {/* Main Content Area — scrolls independently beside the locked sidebar */}
      <div className="flex-1 flex flex-col h-screen min-w-0 overflow-hidden bg-slate-50">
        {/* Header: pinned at the top of the right pane */}
        <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 py-2.5 flex items-center justify-between flex-shrink-0 z-30 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile hamburger */}
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden flex items-center justify-center w-10 h-10 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors flex-shrink-0"
              id="mobile-sidebar-btn"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            {/* Search — hidden on xs */}
            <div className="relative hidden sm:flex items-center">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search files..."
                className="input text-xs !pl-10 pr-4 py-2 w-44 sm:w-56 focus:w-64 transition-all bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white"
                id="dashboard-search"
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              className="relative w-10 h-10 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
              id="notifications-btn"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-brand-500 rounded-full" />
            </button>
            <Link
              to="/dashboard/settings"
              className="w-10 h-10 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
              id="settings-btn"
              aria-label="Settings"
            >
              <User className="w-5 h-5" />
            </Link>
          </div>
        </header>

        {/* Scrollable Main content area */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 md:p-6 bg-slate-50">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
