import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Trash2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { useNotificationStore } from '@/store/notificationStore';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';
import apiClient from '@/api/client';
import { DropdownPortal } from './navbar/DropdownPortal';

export interface NotificationCenterProps {
  variant?: 'navbar' | 'mobile' | 'dashboard';
  buttonId?: string;
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Just now';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  variant = 'navbar',
  buttonId,
}) => {
  const {
    notifications,
    unreadCount,
    connected,
    mergeNotifications,
    markRead,
    markAllRead,
    clearAll,
  } = useNotificationStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const setHubOpen = useThemeStore((s) => s.setHubOpen);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        (buttonRef.current && buttonRef.current.contains(target)) ||
        (popoverRef.current && popoverRef.current.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      setHubOpen(false);
      if (isAuthenticated) {
        apiClient
          .get('/jobs/notifications')
          .then((res) => {
            if (Array.isArray(res.data?.items)) {
              mergeNotifications(res.data.items);
            }
          })
          .catch(() => {});
      }
    }
  };

  const handleMarkRead = (id: string) => {
    markRead(id);
    if (isAuthenticated && !id.startsWith('local-')) {
      apiClient.post(`/jobs/notifications/${id}/read`).catch(() => {});
    }
  };

  const handleMarkAllRead = () => {
    markAllRead();
    if (isAuthenticated) {
      apiClient.post('/jobs/notifications/read-all').catch(() => {});
    }
  };

  const handleClearAll = () => {
    clearAll();
    if (isAuthenticated) {
      apiClient.delete('/jobs/notifications').catch(() => {});
    }
  };

  const buttonClasses =
    variant === 'mobile'
      ? `mobile-header-btn relative ${open ? 'text-brand-600 dark:text-brand-400' : ''}`
      : variant === 'dashboard'
      ? `relative w-11 h-11 flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700/80 transition-all cursor-pointer ${
          open
            ? 'bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 ring-2 ring-brand-500/20'
            : 'bg-slate-50/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
        }`
      : `relative w-9 h-9 lg:w-10 lg:h-10 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
          open
            ? 'bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 ring-2 ring-brand-500/20'
            : 'text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`;

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        onClick={handleToggle}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
        className={buttonClasses}
      >
        <Bell className={variant === 'mobile' || variant === 'dashboard' ? 'w-5 h-5' : 'w-4 h-4'} />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-slate-900"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <DropdownPortal anchorRef={buttonRef} isOpen={open} align="right">
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Job push notifications"
          className="mt-2 w-80 sm:w-96 max-w-[calc(100vw-20px)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden pointer-events-auto text-slate-900 dark:text-slate-100"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">Notifications</span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                  {unreadCount} new
                </span>
              )}
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  connected ? 'bg-emerald-500' : isAuthenticated ? 'bg-blue-400' : 'bg-slate-400'
                }`}
                title={
                  connected
                    ? 'Live WebSocket connected'
                    : isAuthenticated
                    ? 'HTTP notification sync active'
                    : 'Local session notifications'
                }
              />
            </div>

            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-xs text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 px-1.5 py-0.5 cursor-pointer font-semibold"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Read all
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  aria-label="Clear notifications"
                  title="Clear notifications"
                  className="p-1 text-slate-400 hover:text-red-500 rounded-lg cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
                <Bell className="w-5 h-5 text-brand-500" />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  No notifications yet
                </span>
                <span>
                  {isAuthenticated
                    ? 'Completed conversions, PDF edits, downloads, and account updates appear here.'
                    : 'Your converted files and downloads appear here. Sign in to sync alerts across devices.'}
                </span>
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleMarkRead(item.id)}
                  className={`px-4 py-3 text-xs transition-colors cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                    item.read
                      ? 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                      : 'bg-brand-50/50 dark:bg-brand-950/20 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {item.severity === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    ) : item.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    ) : item.severity === 'info' ? (
                      <Bell className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(item.timestamp)}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                        {item.message}
                      </p>
                      {item.action_url && (
                        <Link
                          to={item.action_url}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMarkRead(item.id);
                            setOpen(false);
                          }}
                          className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                    {!item.read && (
                      <span className="w-2 h-2 rounded-full bg-brand-600 dark:bg-brand-400 shrink-0 mt-1.5" />
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {isAuthenticated && (
            <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex items-center justify-between text-[11px]">
              <Link
                to="/dashboard/files"
                onClick={() => setOpen(false)}
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                View My Files →
              </Link>
              <span className="text-slate-400">
                {notifications.length > 0 ? `${notifications.length} recent` : 'Up to date'}
              </span>
            </div>
          )}
        </div>
      </DropdownPortal>
    </div>
  );
};
