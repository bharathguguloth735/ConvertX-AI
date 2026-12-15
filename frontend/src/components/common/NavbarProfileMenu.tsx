import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, User as UserIcon } from 'lucide-react';

export interface NavbarProfileLink {
  to: string;
  label: string;
  icon: ReactNode;
  variant?: 'default' | 'gradient' | 'brand';
}

export interface NavbarProfileBadge {
  label: string;
  tone: 'info' | 'warning';
}

interface NavbarProfileMenuProps {
  buttonId: string;
  ariaLabel: string;
  name?: string | null;
  email?: string | null;
  subtitle: string;
  title?: string;
  avatarUrl?: string | null;
  badges?: NavbarProfileBadge[];
  links: NavbarProfileLink[];
  onLogout: () => void;
}

/**
 * Shared top-right navbar account pill and dropdown menu used by both User Dashboard and Admin Portal headers.
 */
export const NavbarProfileMenu: React.FC<NavbarProfileMenuProps> = ({
  buttonId,
  ariaLabel,
  name,
  email,
  subtitle,
  title,
  avatarUrl,
  badges = [],
  links,
  onLogout,
}) => {
  const [open, setOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarImgError(false);
  }, [avatarUrl]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const displayName = name || 'Account';
  const cardName = name || 'My Account';
  const initial = (name || 'U').trim().charAt(0).toUpperCase();

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative h-11 px-2 sm:px-3.5 flex items-center gap-2.5 rounded-xl border transition-all cursor-pointer ${
          open
            ? 'bg-blue-50 dark:bg-slate-800 border-blue-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 ring-2 ring-blue-500/20'
            : 'bg-slate-50/80 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
        id={buttonId}
        aria-label={ariaLabel}
        aria-expanded={open}
        title={title || name || 'Account Menu'}
      >
        {avatarUrl && !avatarImgError ? (
          <img
            src={avatarUrl}
            alt={displayName}
            onError={() => setAvatarImgError(true)}
            className="w-8 h-8 rounded-lg object-cover shadow-2xs shrink-0"
          />
        ) : name ? (
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center text-white font-bold text-sm shadow-2xs shrink-0">
            {initial}
          </div>
        ) : (
          <UserIcon className="w-5 h-5" />
        )}
        <div className="hidden md:flex flex-col items-start text-left leading-tight">
          <span className="text-sm font-bold max-w-[140px] truncate">{displayName}</span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {subtitle}
          </span>
        </div>
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200/90 dark:border-slate-800 py-2.5 z-50 overflow-hidden text-slate-900 dark:text-slate-100 animate-fade-in"
        >
            <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/60">
              <div className="flex items-center gap-2.5">
                {avatarUrl && !avatarImgError ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    onError={() => setAvatarImgError(true)}
                    className="w-9 h-9 rounded-xl object-cover shadow-xs shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center text-white font-bold text-sm shadow-xs shrink-0">
                    {initial}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{cardName}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{email || 'Logged in'}</p>
                </div>
              </div>
              {badges.length > 0 && (
                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                  {badges.map((badge) => (
                    <span
                      key={badge.label}
                      className={`badge ${
                        badge.tone === 'warning' ? 'badge-warning' : 'badge-info'
                      } text-[10px] uppercase font-bold px-2 py-0.5`}
                    >
                      {badge.label}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {links.length > 0 && (
              <div className="px-2 py-1.5 space-y-0.5">
                {links.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className={
                      item.variant === 'brand'
                        ? 'flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-brand-700 dark:text-brand-300 bg-brand-50/80 dark:bg-brand-950/50 hover:bg-brand-100/80 dark:hover:bg-brand-900/60 transition-colors'
                        : 'flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors'
                    }
                  >
                    {item.icon}
                    {item.variant === 'gradient' ? (
                      <span className="font-bold bg-gradient-to-r from-amber-600 to-brand-600 bg-clip-text text-transparent">
                        {item.label}
                      </span>
                    ) : (
                      <span>{item.label}</span>
                    )}
                  </Link>
                ))}
              </div>
            )}

            <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 px-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            </div>
        </div>
      )}
    </div>
  );
};
