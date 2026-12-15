// ConvertXAI — Mobile Profile Screen
import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Crown, Files, BarChart2, Settings, HelpCircle, Info,
  LogOut, ChevronRight, Moon, Sun, Shield, Star, Zap, Bell
} from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';
import { useAuthStore } from '@/store/authStore';
import { useDarkMode } from '../hooks/useMobileDetect';
import apiClient from '@/api/client';

const MobileProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout, isAuthenticated } = useAuthStore();
  const { dark, toggle: toggleDark } = useDarkMode();

  const handleLogout = async () => {
    try { await apiClient.post('/auth/logout'); } catch {}
    logout();
    navigate('/');
  };

  const statsItems = [
    { label: 'Files', value: user?.conversions_used || 0, icon: <Files className="w-4 h-4" /> },
    { label: 'AI Requests', value: user?.ai_requests_used || 0, icon: <Zap className="w-4 h-4" /> },
    { label: 'Storage', value: user?.storage_used_bytes ? `${(user.storage_used_bytes / (1024*1024)).toFixed(0)} MB` : '0 MB', icon: <BarChart2 className="w-4 h-4" /> },
  ];

  const menuSections = [
    {
      items: [
        { icon: <Crown className="w-5 h-5 text-amber-500" />, label: 'Subscription', desc: `${user?.plan || 'Free'} Plan`, path: '/m/subscription', badge: user?.plan !== 'free' ? 'Active' : undefined },
        { icon: <Star className="w-5 h-5 text-yellow-500" />, label: 'Favorites', path: '/dashboard/favorites' },
        { icon: <BarChart2 className="w-5 h-5 text-blue-500" />, label: 'Usage & Analytics', path: '/dashboard/usage' },
      ],
    },
    {
      items: [
        { icon: <Bell className="w-5 h-5 text-violet-500" />, label: 'Notifications', path: '/dashboard/settings' },
        { icon: <Shield className="w-5 h-5 text-green-500" />, label: 'Security', path: '/dashboard/settings' },
        { icon: <Settings className="w-5 h-5 text-slate-500" />, label: 'Settings', path: '/dashboard/settings' },
      ],
    },
    {
      items: [
        { icon: <HelpCircle className="w-5 h-5 text-cyan-500" />, label: 'Help & Support', path: '/contact' },
        { icon: <Info className="w-5 h-5 text-slate-400" />, label: 'About ConvertXAI', path: '/about' },
      ],
    },
  ];

  return (
    <MobileLayout title="Profile">
      <div className="mobile-profile-page">
        {/* Profile Card */}
        <motion.div
          className="mobile-profile-card"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="mobile-profile-avatar-large">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
            ) : (
              <span>{(user?.full_name || user?.username || 'U').charAt(0).toUpperCase()}</span>
            )}
          </div>
          <h2 className="mobile-profile-name">{user?.full_name || user?.username || 'Account user'}</h2>
          <p className="mobile-profile-email">{user?.email || 'No email available'}</p>
          <div className="mobile-profile-plan-badge">
            <Crown className="w-3.5 h-3.5" />
            {user?.plan ? `${user.plan.charAt(0).toUpperCase() + user.plan.slice(1)} Plan` : 'Free Plan'}
          </div>
        </motion.div>

        {/* Stats */}
        <motion.div
          className="mobile-profile-stats"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
        >
          {statsItems.map(s => (
            <div key={s.label} className="mobile-profile-stat">
              <span className="mobile-profile-stat-icon">{s.icon}</span>
              <span className="mobile-profile-stat-value">{s.value}</span>
              <span className="mobile-profile-stat-label">{s.label}</span>
            </div>
          ))}
        </motion.div>

        {/* Menu Sections */}
        {menuSections.map((section, si) => (
          <motion.div
            key={si}
            className="mobile-profile-menu-section"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.15 + si * 0.08 }}
          >
            {section.items.map(item => (
              <button key={item.label} className="mobile-profile-menu-item" onClick={() => navigate(item.path)}>
                {item.icon}
                <span className="mobile-profile-menu-label">{item.label}</span>
                {'desc' in item && item.desc && (
                  <span className="mobile-profile-menu-desc">{item.desc}</span>
                )}
                {'badge' in item && item.badge && (
                  <span className="mobile-profile-menu-badge">{item.badge}</span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-300 ml-auto flex-shrink-0" />
              </button>
            ))}
          </motion.div>
        ))}

        {/* Dark Mode Card */}
        <motion.div
          className="mobile-profile-menu-section"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.4 }}
        >
          <button className="mobile-profile-menu-item" onClick={toggleDark}>
            {dark ? <Sun className="w-5 h-5 text-amber-500" /> : <Moon className="w-5 h-5 text-indigo-500" />}
            <span className="mobile-profile-menu-label">{dark ? 'Light Mode' : 'Dark Mode'}</span>
            <div className={`mobile-drawer-toggle ${dark ? 'active' : ''}`}>
              <div className="mobile-drawer-toggle-knob" />
            </div>
          </button>
        </motion.div>

        {/* Logout */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.5 }}
        >
          {isAuthenticated ? (
            <button className="mobile-profile-logout" onClick={handleLogout}>
              <LogOut className="w-5 h-5" />
              Logout
            </button>
          ) : (
            <button className="mobile-profile-logout" style={{ color: 'var(--m-brand)' }} onClick={() => navigate('/login')}>
              <LogOut className="w-5 h-5" style={{ transform: 'scaleX(-1)' }} />
              Sign In
            </button>
          )}
        </motion.div>
      </div>
    </MobileLayout>
  );
};

export default MobileProfilePage;
