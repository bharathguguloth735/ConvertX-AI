import React, { type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Files,
  Settings,
  Star,
  BarChart2,
  Crown,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  SidebarBrandHeader,
  SidebarNavSection,
  getSidebarItemClasses,
  getSidebarIconClasses,
} from '@/components/common/SidebarShell';
import { useAuthStore } from '@/store/authStore';
import { SUBSCRIPTION_PLANS } from '@/utils/tools';

export interface DashboardNavGroup {
  id: string;
  title: string;
  items: { icon: ReactNode; label: string; path: string }[];
}

export const dashboardNavGroups: DashboardNavGroup[] = [
  {
    id: 'dashboard-group-workspace',
    title: 'Workspace',
    items: [
      { icon: <LayoutDashboard className="w-4 h-4" />, label: 'Overview', path: '/dashboard' },
      { icon: <Files className="w-4 h-4" />, label: 'My Files', path: '/dashboard/files' },
      { icon: <Users className="w-4 h-4" />, label: 'Team Workspace', path: '/dashboard/workspace' },
      { icon: <Star className="w-4 h-4" />, label: 'Favorites', path: '/dashboard/favorites' },
    ],
  },
  {
    id: 'dashboard-group-billing',
    title: 'Plan & Analytics',
    items: [
      { icon: <BarChart2 className="w-4 h-4" />, label: 'Usage', path: '/dashboard/usage' },
      { icon: <Crown className="w-4 h-4" />, label: 'Subscription', path: '/dashboard/subscription' },
    ],
  },
  {
    id: 'dashboard-group-account',
    title: 'Preferences',
    items: [{ icon: <Settings className="w-4 h-4" />, label: 'Settings', path: '/dashboard/settings' }],
  },
];

export const sidebarItems = dashboardNavGroups.flatMap((g) => g.items);

export const adminSidebarItem = {
  icon: <ShieldCheck className="w-4 h-4" />,
  label: 'Admin Panel',
  path: '/admin',
};

interface DashboardSidebarProps {
  mobile?: boolean;
  collapsed?: boolean;
  compactRail?: boolean;
  isHoverExpanded?: boolean;
  onToggleCollapse?: () => void;
  onHoverEnter?: () => void;
  onClose?: () => void;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  mobile,
  collapsed = false,
  compactRail = false,
  isHoverExpanded = false,
  onToggleCollapse,
  onHoverEnter,
  onClose,
}) => {
  const location = useLocation();
  const rawPlan = useAuthStore((s) => (s.user?.plan || 'free').toLowerCase());
  const planLabel =
    SUBSCRIPTION_PLANS.find((plan) => plan.id === rawPlan)?.name ||
    `${rawPlan.charAt(0).toUpperCase()}${rawPlan.slice(1)}`;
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
            ConvertX<span className="gradient-text">AI</span>
          </>
        }
        subtitle={`${planLabel} Panel`}
        mobile={mobile}
        collapsed={isCollapsed}
        isHoverExpanded={isHoverExpanded}
        onToggleCollapse={onToggleCollapse}
        onHoverEnter={onHoverEnter}
        onClose={onClose}
        closeLabel="Close navigation menu"
      />

      <nav
        aria-label="Workspace navigation"
        className={`flex-1 min-h-0 overflow-y-auto py-2.5 bg-white dark:bg-slate-900 ${
          isCollapsed ? (compactRail ? 'px-1.5 space-y-2' : 'px-2 space-y-2') : 'px-3 space-y-3'
        }`}
      >
        {dashboardNavGroups.map((group) => (
          <SidebarNavSection key={group.id} id={group.id} label={group.title} collapsed={isCollapsed}>
            {group.items.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <li key={item.path} className={isCollapsed ? 'flex justify-center' : undefined}>
                  <Link
                    to={item.path}
                    onClick={onClose}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={isCollapsed ? item.label : undefined}
                    title={isCollapsed ? item.label : undefined}
                    className={getSidebarItemClasses(isActive, isCollapsed)}
                  >
                    <span className={getSidebarIconClasses(isActive, isCollapsed)} aria-hidden="true">
                      {item.icon}
                    </span>
                    {!isCollapsed && <span className="flex-1 truncate">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
          </SidebarNavSection>
        ))}
      </nav>
    </div>
  );
};

