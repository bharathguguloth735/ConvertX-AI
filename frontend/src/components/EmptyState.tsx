/**
 * @fileoverview Accessible Empty State Display Components.
 * Renders consistent placeholder interfaces when lists, search results, or history tables are empty,
 * complete with contextual illustrations and primary/secondary call-to-action buttons.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import {
  FileText, Folder, Star, History, Search, Upload, Inbox, Zap,
  BarChart2, type LucideIcon,
} from 'lucide-react';

/**
 * Action configuration descriptor for empty state buttons.
 */
export interface EmptyStateAction {
  /** Label text for the action button. */
  label: string;
  /** Internal navigation route target (renders as React Router Link). */
  to?: string;
  /** Click event handler (renders as standard button if provided without 'to'). */
  onClick?: () => void;
  /** Optional icon rendered adjacent to the action label. */
  icon?: LucideIcon;
  /** Visual variant style. */
  variant?: 'primary' | 'secondary';
}

/**
 * Props for configuring the `EmptyState` component.
 */
export interface EmptyStateProps {
  /** Lucide icon rendered inside the central decorative container. */
  icon?: LucideIcon;
  /** Primary heading summarizing the empty condition. */
  title: string;
  /** Helpful explanatory text or guidance. */
  description?: string;
  /** Primary call-to-action button configuration. */
  action?: EmptyStateAction;
  /** Secondary secondary action link configuration. */
  secondaryAction?: {
    label: string;
    to?: string;
    onClick?: () => void;
  };
  /** Additional container CSS class names. */
  className?: string;
  /** Size preset scaling margins, fonts, and icon containers: 'sm' | 'md' | 'lg'. */
  size?: 'sm' | 'md' | 'lg';
}

const sizeConfig = {
  sm: { wrapper: 'py-8 px-4', icon: 'w-10 h-10', iconBox: 'w-14 h-14 rounded-2xl', title: 'text-base', desc: 'text-xs', spacing: 'gap-3' },
  md: { wrapper: 'py-12 px-6', icon: 'w-12 h-12', iconBox: 'w-18 h-18 rounded-2xl', title: 'text-lg', desc: 'text-sm', spacing: 'gap-4' },
  lg: { wrapper: 'py-20 px-8', icon: 'w-14 h-14', iconBox: 'w-24 h-24 rounded-3xl', title: 'text-xl', desc: 'text-sm', spacing: 'gap-5' },
};

/**
 * `EmptyState` Component
 *
 * Renders an accessible, centered empty-state display for search results,
 * history feeds, document lists, or unconfigured workspaces.
 *
 * @param {EmptyStateProps} props - Component properties.
 * @returns {React.ReactElement} The accessible empty state view.
 *
 * @example
 * ```tsx
 * <EmptyState
 *   icon={FileText}
 *   title="No Conversion History Found"
 *   description="Upload and convert your first document to see it listed here."
 *   action={{ label: "Choose a Tool", to: "/tools" }}
 * />
 * ```
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = Inbox,
  title,
  description,
  action,
  secondaryAction,
  className = '',
  size = 'md',
}) => {
  const cfg = sizeConfig[size];
  const ActionIcon = action?.icon;

  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${cfg.wrapper} ${className}`}
      role="status"
      aria-live="polite"
    >
      {/* Icon bubble */}
      <div
        className={`${cfg.iconBox} bg-gradient-to-br from-slate-100 to-slate-200 border border-slate-200 flex items-center justify-center mb-4 shadow-sm`}
        style={{ width: '4.5rem', height: '4.5rem' }}
      >
        <Icon className={`${cfg.icon} text-slate-400`} strokeWidth={1.5} />
      </div>

      {/* Text */}
      <div className={`flex flex-col items-center ${cfg.spacing} max-w-xs`}>
        <h3 className={`${cfg.title} font-black text-slate-800 leading-tight`}>{title}</h3>
        {description && (
          <p className={`${cfg.desc} text-slate-500 leading-relaxed font-medium max-w-[26ch]`}>
            {description}
          </p>
        )}
      </div>

      {/* Actions */}
      {(action || secondaryAction) && (
        <div className="flex flex-col sm:flex-row items-center gap-2.5 mt-5">
          {action && (
            action.to ? (
              <Link
                to={action.to}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm ${
                  action.variant === 'secondary'
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                    : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white shadow-indigo-500/20'
                }`}
              >
                {ActionIcon && <ActionIcon className="w-4 h-4" />}
                {action.label}
              </Link>
            ) : (
              <button
                onClick={action.onClick}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm cursor-pointer ${
                  action.variant === 'secondary'
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                    : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white shadow-indigo-500/20'
                }`}
              >
                {ActionIcon && <ActionIcon className="w-4 h-4" />}
                {action.label}
              </button>
            )
          )}
          {secondaryAction && (
            secondaryAction.to ? (
              <Link
                to={secondaryAction.to}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm text-slate-600 hover:text-slate-900 transition-colors"
              >
                {secondaryAction.label}
              </Link>
            ) : (
              <button
                onClick={secondaryAction.onClick}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                {secondaryAction.label}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
};

// ─── Pre-built domain-specific empty states ───────────────────────────────────

export const EmptyFiles: React.FC<{ onUpload?: () => void }> = ({ onUpload }) => (
  <EmptyState
    icon={Folder}
    title="No files yet"
    description="Upload your first file to get started. Supports PDF, images, audio, video and 50+ formats."
    action={{ label: 'Upload a File', onClick: onUpload, icon: Upload, to: onUpload ? undefined : '/tools' }}
  />
);

export const EmptyFavorites: React.FC = () => (
  <EmptyState
    icon={Star}
    title="No favourites yet"
    description="Star any tool from the tools catalog to pin it here for quick access."
    action={{ label: 'Browse Tools', to: '/tools', icon: Zap }}
  />
);

export const EmptyHistory: React.FC = () => (
  <EmptyState
    icon={History}
    title="No conversion history"
    description="Your processed files will appear here once you start using the tools."
    action={{ label: 'Start Converting', to: '/tools', icon: Zap }}
  />
);

export const EmptySearchResults: React.FC<{ query?: string }> = ({ query }) => (
  <EmptyState
    icon={Search}
    title={query ? `No results for "${query}"` : 'No results found'}
    description="Try different keywords or browse all tools in the catalog."
    action={{ label: 'Browse All Tools', to: '/tools', icon: FileText }}
    size="sm"
  />
);

export const EmptyAnalytics: React.FC = () => (
  <EmptyState
    icon={BarChart2}
    title="No usage data yet"
    description="Analytics will appear here once you start processing files."
    action={{ label: 'Try a Tool', to: '/tools', icon: Zap }}
  />
);

export default EmptyState;
