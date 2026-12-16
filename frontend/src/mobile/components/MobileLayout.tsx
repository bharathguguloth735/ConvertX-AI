// ConvertXAI — Mobile App Shell & Layout
import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, FolderOpen, MessageSquare, User, Plus, Menu, X,
  Files, Star, BarChart2, Crown, Settings, HelpCircle,
  Info, LogOut, Moon, Sun, ChevronRight
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useDarkMode } from '../hooks/useMobileDetect';
import apiClient from '@/api/client';
import { executeSmartBack } from '@/utils/navigationTracker';
import { NotificationCenter } from '@/components/NotificationCenter';
import '../mobile.css';

/* ─── Bottom Navigation ──────────────────────────────────────────────────────── */

interface NavItem {
  icon: React.ReactNode;
  label: string;
  path: string;
  isCenter?: boolean;
}

const navItems: NavItem[] = [
  { icon: <Home className="w-5 h-5" />, label: 'Home', path: '/m' },
  { icon: <FolderOpen className="w-5 h-5" />, label: 'Files', path: '/m/files' },
  { icon: <Plus className="w-6 h-6" />, label: '', path: '/m/tools', isCenter: true },
  { icon: <MessageSquare className="w-5 h-5" />, label: 'AI Chat', path: '/m/ai-chat' },
  { icon: <User className="w-5 h-5" />, label: 'Profile', path: '/m/profile' },
];

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path: string) => {
    if (path === '/m') return location.pathname === '/m';
    return location.pathname.startsWith(path);
  };

  return (
    <nav className="mobile-bottom-nav" id="mobile-bottom-nav">
      {navItems.map((item) => {
        if (item.isCenter) {
          return (
            <button
              key="center-add"
              className="mobile-nav-center-btn"
              onClick={() => navigate(item.path)}
              aria-label="All Tools"
            >
              <div className="mobile-nav-plus-ring">
                {item.icon}
              </div>
            </button>
          );
        }
        const active = isActive(item.path);
        return (
          <button
            key={item.path}
            className={`mobile-nav-item ${active ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
            aria-label={item.label}
          >
            <span className="mobile-nav-icon">{item.icon}</span>
            <span className="mobile-nav-label">{item.label}</span>
            {active && <span className="mobile-nav-dot" />}
          </button>
        );
      })}
    </nav>
  );
};

/* ─── Mobile Header ──────────────────────────────────────────────────────────── */

interface MobileHeaderProps {
  title?: string;
  showBack?: boolean;
  showMenu?: boolean;
  showBell?: boolean;
  rightAction?: React.ReactNode;
  onMenuClick?: () => void;
  onBackClick?: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  title,
  showBack = false,
  showMenu = true,
  showBell = true,
  rightAction,
  onMenuClick,
  onBackClick,
}) => {
  const navigate = useNavigate();
  return (
    <header className="mobile-header">
      <div className="mobile-header-left">
        {showBack ? (
          <button
            onClick={() => {
              if (onBackClick) {
                onBackClick();
              } else {
                executeSmartBack(navigate, { fallbackUrl: '/m' });
              }
            }}
            className="mobile-header-btn"
            aria-label="Go back"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
          </button>
        ) : showMenu ? (
          <button onClick={onMenuClick} className="mobile-header-btn" aria-label="Open menu">
            <Menu className="w-5 h-5" />
          </button>
        ) : null}
      </div>
      <div className="mobile-header-center">
        {title ? (
          <h1 className="mobile-header-title">{title}</h1>
        ) : (
          <Link to="/m" className="mobile-logo-link">
            <img
              src="/logo.png"
              alt="ConvertXAI Logo"
              className="w-8 h-8 object-contain drop-shadow-xs flex-shrink-0"
            />
            <span className="mobile-logo-text">ConvertX<span className="gradient-text">AI</span></span>
          </Link>
        )}
      </div>
      <div className="mobile-header-right">
        {rightAction || (showBell && <NotificationCenter variant="mobile" />)}
      </div>
    </header>
  );
};

/* ─── Side Drawer ────────────────────────────────────────────────────────────── */

const drawerMenuItems = [
  { icon: <Home className="w-5 h-5" />, label: 'Home', path: '/m' },
  { icon: <Files className="w-5 h-5" />, label: 'My Files', path: '/m/files' },
  { icon: <MessageSquare className="w-5 h-5" />, label: 'AI Chat', path: '/m/ai-chat' },
  { icon: <Star className="w-5 h-5" />, label: 'Favorites', path: '/dashboard/favorites' },
  { icon: <BarChart2 className="w-5 h-5" />, label: 'History', path: '/dashboard/history' },
  { icon: <Crown className="w-5 h-5" />, label: 'Subscription', path: '/m/subscription' },
];

const drawerSecondary = [
  { icon: <Settings className="w-5 h-5" />, label: 'Settings', path: '/dashboard/settings' },
  { icon: <HelpCircle className="w-5 h-5" />, label: 'Help & Support', path: '/contact' },
  { icon: <Info className="w-5 h-5" />, label: 'About', path: '/about' },
];

interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const MobileSideDrawer: React.FC<SideDrawerProps> = ({ open, onClose }) => {
  const { user, logout, isAuthenticated } = useAuthStore();
  const { dark, toggle: toggleDark } = useDarkMode();
  const navigate = useNavigate();
  const location = useLocation();
  const drawerRef = useRef<HTMLDivElement>(null);

  const handleLogout = async () => {
    try { await apiClient.post('/auth/logout'); } catch {}
    logout();
    navigate('/');
    onClose();
  };

  const handleNav = (path: string) => {
    navigate(path);
    onClose();
  };

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) onClose();
    };
    setTimeout(() => document.addEventListener('mousedown', handler), 10);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, onClose]);

  // Prevent body scroll when open
  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="mobile-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            ref={drawerRef}
            className="mobile-drawer"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          >
            {/* User Profile */}
            <div className="mobile-drawer-profile">
              <div className="mobile-drawer-avatar">
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
                ) : (
                  <span>{user?.username?.charAt(0).toUpperCase() || 'G'}</span>
                )}
              </div>
              <div className="mobile-drawer-user-info">
                <p className="mobile-drawer-name">{user?.full_name || user?.username || 'Account user'}</p>
                <p className="mobile-drawer-email">{user?.email || 'No email available'}</p>
                <span className="mobile-drawer-plan-badge">
                  <Crown className="w-3 h-3" />
                  {user?.plan ? `${user.plan.charAt(0).toUpperCase() + user.plan.slice(1)} Plan` : 'Free Plan'}
                </span>
              </div>
              <button onClick={onClose} className="mobile-drawer-close">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Main Menu */}
            <div className="mobile-drawer-menu">
              {drawerMenuItems.map(item => (
                <button
                  key={item.path}
                  className={`mobile-drawer-item ${location.pathname === item.path ? 'active' : ''}`}
                  onClick={() => handleNav(item.path)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  <ChevronRight className="w-4 h-4 ml-auto opacity-40" />
                </button>
              ))}
            </div>

            <div className="mobile-drawer-divider" />

            {/* Secondary Menu */}
            <div className="mobile-drawer-menu">
              {drawerSecondary.map(item => (
                <button
                  key={item.path}
                  className={`mobile-drawer-item ${location.pathname === item.path ? 'active' : ''}`}
                  onClick={() => handleNav(item.path)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  <ChevronRight className="w-4 h-4 ml-auto opacity-40" />
                </button>
              ))}

              {/* Dark Mode Toggle */}
              <button className="mobile-drawer-item" onClick={toggleDark}>
                {dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                <span>{dark ? 'Light Mode' : 'Dark Mode'}</span>
                <div className={`mobile-drawer-toggle ${dark ? 'active' : ''}`}>
                  <div className="mobile-drawer-toggle-knob" />
                </div>
              </button>
            </div>

            {/* Logout */}
            <div className="mobile-drawer-footer">
              {isAuthenticated ? (
                <button className="mobile-drawer-logout" onClick={handleLogout}>
                  <LogOut className="w-5 h-5" />
                  <span>Logout</span>
                </button>
              ) : (
                <button className="mobile-drawer-logout" onClick={() => handleNav('/login')} style={{ color: 'var(--m-brand)' }}>
                  <LogOut className="w-5 h-5" style={{ transform: 'scaleX(-1)' }} />
                  <span>Sign In</span>
                </button>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

/* ─── Mobile Layout Wrapper ──────────────────────────────────────────────────── */

interface MobileLayoutProps {
  children: React.ReactNode;
  hideNav?: boolean;
  hideHeader?: boolean;
  title?: string;
  showBack?: boolean;
  showBell?: boolean;
  rightAction?: React.ReactNode;
  onBackClick?: () => void;
}

export const MobileLayout: React.FC<MobileLayoutProps> = ({
  children,
  hideNav = false,
  hideHeader = false,
  title,
  showBack = false,
  showBell = true,
  rightAction,
  onBackClick,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="mobile-app-shell">
      {!hideHeader && (
        <MobileHeader
          title={title}
          showBack={showBack}
          showMenu={!showBack}
          showBell={showBell}
          rightAction={rightAction}
          onMenuClick={() => setDrawerOpen(true)}
          onBackClick={onBackClick}
        />
      )}
      <MobileSideDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <div className={`mobile-page-content ${hideNav ? '' : 'has-bottom-nav'} ${hideHeader ? 'no-header' : ''}`}>
        {children}
      </div>
      {!hideNav && <MobileBottomNav />}
    </div>
  );
};
