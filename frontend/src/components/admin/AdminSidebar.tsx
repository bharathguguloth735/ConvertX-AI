import React, { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Coins,
  CreditCard,
  FileCheck2,
  FileCog,
  Folder,
  FolderClock,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  LogIn,
  PlusCircle,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Users,
  Wrench,
} from 'lucide-react';
import {
  SidebarBrandHeader,
  SidebarNavSection,
  getSidebarItemClasses,
  getSidebarIconClasses,
} from '@/components/common/SidebarShell';

export type AdminEmployeeTabId =
  | 'employees'
  | 'employees-documents'
  | 'employees-careers'
  | 'employees-recruitments';

export type AdminTabId =
  | 'overview'
  | 'users'
  | 'upload-history'
  | 'students'
  | AdminEmployeeTabId
  | 'jobs'
  | 'payments'
  | 'tickets'
  | 'tools'
  | 'maintenance'
  | 'security'
  | 'login-activity'
  | 'system-settings'
  | 'logs'
  | 'system'
  | 'model-settings'
  | 'ai-analytics'
  | 'credits';

export interface AdminNavItem {
  id: AdminTabId;
  label: string;
  icon: ReactNode;
}

export interface AdminNavGroup {
  id: string;
  title: string;
  items: AdminNavItem[];
}

export const employeeFolderItems: { id: AdminEmployeeTabId; label: string; icon: ReactNode }[] = [
  { id: 'employees', label: 'Employee Directory', icon: <BadgeCheck className="w-3.5 h-3.5" /> },
  { id: 'employees-documents', label: 'ID Docs & Valid Dates', icon: <FileCheck2 className="w-3.5 h-3.5" /> },
  { id: 'employees-careers', label: 'Career Applications', icon: <Briefcase className="w-3.5 h-3.5" /> },
  { id: 'employees-recruitments', label: 'Create Recruitment', icon: <PlusCircle className="w-3.5 h-3.5" /> },
];

const EMPLOYEE_TAB_IDS = new Set<string>(employeeFolderItems.map((item) => item.id));

export const adminNavGroups: AdminNavGroup[] = [
  {
    id: 'admin-group-insights',
    title: 'Analytics & Core',
    items: [
      { id: 'overview', label: 'Dashboard Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'ai-analytics', label: 'AI Analytics & Usage', icon: <BarChart3 className="w-4 h-4" /> },
      { id: 'credits', label: 'Credit System', icon: <Coins className="w-4 h-4" /> },
    ],
  },
  {
    id: 'admin-group-operations',
    title: 'Users & Operations',
    items: [
      { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
      { id: 'upload-history', label: 'Upload & Tool History', icon: <FolderClock className="w-4 h-4" /> },
      { id: 'students', label: 'Student IDs', icon: <GraduationCap className="w-4 h-4" /> },
      { id: 'employees', label: 'Employees', icon: <Folder className="w-4 h-4" /> },
      { id: 'jobs', label: 'Processing Jobs', icon: <FileCog className="w-4 h-4" /> },
      { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
      { id: 'tickets', label: 'Support Tickets', icon: <LifeBuoy className="w-4 h-4" /> },
    ],
  },
  {
    id: 'admin-group-platform',
    title: 'Platform & AI',
    items: [
      { id: 'tools', label: 'Tool Management', icon: <Wrench className="w-4 h-4" /> },
      { id: 'maintenance', label: 'Maintenance Mode', icon: <AlertTriangle className="w-4 h-4" /> },
      { id: 'system-settings', label: 'System Settings', icon: <Settings className="w-4 h-4" /> },
      { id: 'model-settings', label: 'Model Settings', icon: <Sliders className="w-4 h-4" /> },
    ],
  },
  {
    id: 'admin-group-security',
    title: 'Security & Health',
    items: [
      { id: 'security', label: 'Security Center', icon: <ShieldAlert className="w-4 h-4" /> },
      { id: 'login-activity', label: 'Login & Failed Logins', icon: <LogIn className="w-4 h-4" /> },
      { id: 'logs', label: 'Audit Logs', icon: <ShieldCheck className="w-4 h-4" /> },
      { id: 'system', label: 'System Monitor', icon: <Activity className="w-4 h-4" /> },
    ],
  },
];

// Include every flat tab + Employee folder sub-tabs so Admin top search indexes all sections cleanly
export const adminTabs: AdminNavItem[] = [
  ...adminNavGroups.flatMap((g) => g.items.filter((i) => i.id !== 'employees')),
  ...employeeFolderItems,
];

interface AdminSidebarProps {
  activeTab: AdminTabId;
  onSelectTab: (tab: AdminTabId) => void;
  userName?: string;
  avatarUrl?: string | null;
  onExit?: () => void;
  mobile?: boolean;
  collapsed?: boolean;
  compactRail?: boolean;
  isHoverExpanded?: boolean;
  onToggleCollapse?: () => void;
  onHoverEnter?: () => void;
  onClose?: () => void;
}

/**
 * Semantic, grouped navigation sidebar for the Admin Management Portal.
 * Renders Employees as an expandable folder containing Directory, Create Employee,
 * Validate Employee ID, and ID Docs & Valid Dates.
 */
export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  activeTab,
  onSelectTab,
  mobile,
  collapsed = false,
  compactRail = false,
  isHoverExpanded = false,
  onToggleCollapse,
  onHoverEnter,
  onClose,
}) => {
  const isEmployeeTabActive = EMPLOYEE_TAB_IDS.has(activeTab);
  const [employeesFolderOpen, setEmployeesFolderOpen] = useState(true);
  useEffect(() => {
    if (EMPLOYEE_TAB_IDS.has(activeTab)) {
      setEmployeesFolderOpen(true);
    }
  }, [activeTab]);
  const isFolderOpen = employeesFolderOpen;
  const isCollapsed = Boolean(collapsed && !mobile);

  return (
    <div
      className={`flex flex-col h-full min-h-0 bg-white dark:bg-slate-900 border-r border-slate-200/90 dark:border-slate-800 transition-[width] duration-200 ${
        mobile
          ? 'w-full'
          : isCollapsed
            ? `${compactRail ? 'w-[60px]' : 'w-[72px]'} flex-shrink-0`
            : 'w-72 flex-shrink-0'
      }`}
    >
      <SidebarBrandHeader
        title={
          <>
            ConvertXAI <span className="gradient-text">Admin</span>
          </>
        }
        subtitle="Management Portal"
        mobile={mobile}
        collapsed={isCollapsed}
        isHoverExpanded={isHoverExpanded}
        onToggleCollapse={onToggleCollapse}
        onHoverEnter={onHoverEnter}
        onClose={onClose}
        closeLabel="Close admin navigation"
      />

      <nav
        aria-label="Admin management navigation"
        className={`flex-1 min-h-0 overflow-y-auto py-2.5 bg-white dark:bg-slate-900 ${
          isCollapsed ? (compactRail ? 'px-1.5 space-y-2' : 'px-2 space-y-2') : 'px-3 space-y-3'
        }`}
      >
        {adminNavGroups.map((group) => (
          <SidebarNavSection key={group.id} id={group.id} label={group.title} collapsed={isCollapsed}>
            {group.items.map((item) => {
              if (item.id === 'employees') {
                return (
                  <li key="employees-folder" className={isCollapsed ? 'flex flex-col items-center' : undefined}>
                    <button
                      type="button"
                      aria-expanded={isFolderOpen}
                      aria-controls="admin-employees-folder-items"
                      aria-label={isCollapsed ? 'Employees' : undefined}
                      title={isCollapsed ? 'Employees' : undefined}
                      onClick={() => setEmployeesFolderOpen((prev) => !prev)}
                      className={`group transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
                        isCollapsed
                          ? 'w-10 h-10 flex items-center justify-center rounded-xl'
                          : 'w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-sm text-left'
                      } ${
                        isEmployeeTabActive
                          ? 'bg-brand-50/70 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 font-bold border border-brand-200/70 dark:border-brand-800/70'
                          : 'font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 border border-transparent'
                      }`}
                    >
                      <span className={getSidebarIconClasses(isEmployeeTabActive, isCollapsed)} aria-hidden="true">
                        {isFolderOpen ? (
                          <FolderOpen className={isCollapsed ? 'w-[19px] h-[19px]' : 'w-[17px] h-[17px]'} />
                        ) : (
                          <Folder className={isCollapsed ? 'w-[19px] h-[19px]' : 'w-[17px] h-[17px]'} />
                        )}
                      </span>
                      {!isCollapsed && (
                        <>
                          <span className="flex-1 truncate">Employees</span>
                          <span className="text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true">
                            {isFolderOpen ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </span>
                        </>
                      )}
                    </button>

                    {isFolderOpen && (
                      <div
                        id="admin-employees-folder-items"
                        role="group"
                        aria-label="Employees folder sections"
                        className={
                          isCollapsed
                            ? 'mt-1 py-1 px-1 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex flex-col items-center gap-0.5'
                            : 'mt-1 ml-3.5 pl-2.5 border-l-2 border-slate-200/90 dark:border-slate-700/80 space-y-0.5'
                        }
                      >
                        {employeeFolderItems.map((sub) => {
                          const subActive = activeTab === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              aria-current={subActive ? 'page' : undefined}
                              aria-label={isCollapsed ? sub.label : undefined}
                              title={isCollapsed ? sub.label : undefined}
                              onClick={() => {
                                onSelectTab(sub.id);
                                onClose?.();
                              }}
                              className={`group transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
                                isCollapsed
                                  ? 'w-8 h-8 flex items-center justify-center rounded-lg'
                                  : 'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left'
                              } ${
                                subActive
                                  ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-bold border border-brand-200/90 dark:border-brand-800 shadow-2xs'
                                  : 'font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 border border-transparent'
                              }`}
                            >
                              <span
                                className={`shrink-0 transition-colors ${
                                  subActive
                                    ? 'text-brand-600 dark:text-brand-400'
                                    : 'text-slate-400 dark:text-slate-500 group-hover:text-brand-600 dark:group-hover:text-brand-400'
                                }`}
                                aria-hidden="true"
                              >
                                {sub.icon}
                              </span>
                              {!isCollapsed && <span className="flex-1 truncate">{sub.label}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              }

              const isActive = activeTab === item.id;
              return (
                <li key={item.id} className={isCollapsed ? 'flex justify-center' : undefined}>
                  <button
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={isCollapsed ? item.label : undefined}
                    title={isCollapsed ? item.label : undefined}
                    onClick={() => {
                      onSelectTab(item.id);
                      onClose?.();
                    }}
                    className={getSidebarItemClasses(isActive, isCollapsed)}
                  >
                    <span className={getSidebarIconClasses(isActive, isCollapsed)} aria-hidden="true">
                      {item.icon}
                    </span>
                    {!isCollapsed && <span className="flex-1 truncate">{item.label}</span>}
                  </button>
                </li>
              );
            })}
          </SidebarNavSection>
        ))}
      </nav>

      <div
        className={`border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex-shrink-0 ${
          isCollapsed ? 'p-2 flex justify-center' : 'p-2.5'
        }`}
      >
        <Link
          to="/dashboard"
          onClick={onClose}
          aria-label={isCollapsed ? 'User Dashboard' : undefined}
          title={isCollapsed ? 'User Dashboard' : undefined}
          className={`flex items-center rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
            isCollapsed ? 'w-10 h-10 justify-center' : 'w-full gap-2.5 px-3 py-1.5'
          }`}
        >
          <LayoutDashboard
            className={`${isCollapsed ? 'w-[19px] h-[19px]' : 'w-[17px] h-[17px]'} text-slate-400 dark:text-slate-500 shrink-0`}
            aria-hidden="true"
          />
          {!isCollapsed && <span>User Dashboard</span>}
        </Link>
      </div>
    </div>
  );
};
