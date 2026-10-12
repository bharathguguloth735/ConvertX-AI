import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Files,
  Settings,
  LogOut,
  Zap,
  X,
  Star,
  BarChart2,
  Crown,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';

export const sidebarItems = [
  { icon: <LayoutDashboard className="w-4 h-4" />, label: 'Overview', path: '/dashboard' },
  { icon: <Files className="w-4 h-4" />, label: 'My Files', path: '/dashboard/files' },
  { icon: <Star className="w-4 h-4" />, label: 'Favorites', path: '/dashboard/favorites' },
  { icon: <BarChart2 className="w-4 h-4" />, label: 'Usage', path: '/dashboard/usage' },
  { icon: <Crown className="w-4 h-4" />, label: 'Subscription', path: '/dashboard/subscription' },
  { icon: <Settings className="w-4 h-4" />, label: 'Settings', path: '/dashboard/settings' },
];

export const adminSidebarItem = {
  icon: <ShieldCheck className="w-4 h-4" />,
  label: 'Admin Panel',
  path: '/admin',
};

interface DashboardSidebarProps {
  mobile?: boolean;
  onClose?: () => void;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({ mobile, onClose }) => {
  const location = useLocation();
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
    <div className={`flex flex-col h-full bg-white ${mobile ? '' : 'w-64 flex-shrink-0'}`}>
      {/* Logo */}
      <div className="flex items-center justify-between p-5 border-b border-slate-200 flex-shrink-0">
        <Link to="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center shadow-md shadow-brand-500/20">
            <Zap className="w-4 h-4 text-white" fill="white" />
          </div>
          <span className="font-black text-slate-900">
            DocuFlow <span className="gradient-text">AI</span>
          </span>
        </Link>
        {mobile && (
          <button onClick={onClose} className="text-slate-500 hover:text-slate-800 p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* User */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center text-white font-bold text-sm shadow-xs">
            {user?.username?.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-900 font-bold text-sm truncate">{user?.full_name || user?.username}</p>
            <p className="text-slate-500 text-xs capitalize font-medium">{user?.plan} Plan</p>
          </div>
          <span className={`badge text-xs ${user?.plan === 'free' ? 'badge-pending' : 'badge-info'}`}>
            {user?.plan}
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {sidebarItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={onClose}
              className={`sidebar-item ${isActive ? 'active' : ''}`}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}

        {/* Admin Panel shortcut — only visible to admins */}
        {user?.role === 'admin' && (
          <>
            <div className="my-3 border-t border-slate-200" />
            <Link
              to={adminSidebarItem.path}
              onClick={onClose}
              className="flex items-center gap-3 p-3 mx-2 rounded-xl text-white font-bold transition-all shadow-md bg-gradient-to-r from-indigo-600 to-purple-600 hover:shadow-lg hover:-translate-y-0.5 hover:from-indigo-500 hover:to-purple-500"
              id="admin-panel-link"
            >
              <div className="bg-white/20 p-1.5 rounded-lg backdrop-blur-sm">
                {adminSidebarItem.icon}
              </div>
              <span className="flex-1 text-sm tracking-wide">{adminSidebarItem.label}</span>
              <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider backdrop-blur-sm border border-white/10">
                Portal
              </span>
            </Link>
          </>
        )}
      </nav>

      {/* Logout */}
      <div className="p-3 border-t border-slate-200 bg-white flex-shrink-0">
        <button
          onClick={handleLogout}
          className="sidebar-item w-full text-red-600 hover:text-red-700 hover:bg-red-50 font-semibold"
        >
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </div>
    </div>
  );
};
