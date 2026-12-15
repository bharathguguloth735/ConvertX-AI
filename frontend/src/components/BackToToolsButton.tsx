import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import {
  executeSmartBack,
  getInferredBackLabel,
  getPreviousRoute,
  hasInAppHistory,
} from '@/utils/navigationTracker';

export interface BackToToolsButtonProps {
  className?: string;
  defaultCategory?: string;
  label?: string;
  onBack?: () => boolean | void;
  fallbackUrl?: string;
  href?: string;
  showIcon?: boolean;
  title?: string;
}

export const BackToToolsButton: React.FC<BackToToolsButtonProps> = ({
  className = '',
  defaultCategory,
  label,
  onBack,
  fallbackUrl,
  href,
  showIcon = true,
  title: customTitle,
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  // Infer appropriate category based on current pathname
  const inferredCategory = React.useMemo(() => {
    if (defaultCategory) return defaultCategory;
    const path = location.pathname.toLowerCase();
    if (path.includes('/pdf') || path.includes('/ocr')) return 'pdf';
    if (path.includes('/image')) return 'image';
    if (path.includes('/audio')) return 'audio';
    if (path.includes('/video')) return 'video';
    if (path.includes('/ai')) return 'ai';
    if (path.includes('/document') || path.includes('/word')) return 'document';
    if (path.includes('/batch')) return 'pdf';
    return 'all';
  }, [defaultCategory, location.pathname]);

  // Compute fallback destination URL
  const targetUrl = React.useMemo(() => {
    if (href) return href;
    if (fallbackUrl) return fallbackUrl;

    // 1. Explicit previous route state from caller
    if (location.state && typeof (location.state as any).from === 'string') {
      const from = (location.state as any).from;
      if (from && from !== '') {
        return from;
      }
    }

    // 2. Saved last tools view from sessionStorage
    try {
      const saved = sessionStorage.getItem('convertxai_last_tools_view');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.category && (parsed.category === inferredCategory || inferredCategory === 'all')) {
          const params = new URLSearchParams();
          if (parsed.category !== 'all') params.set('category', parsed.category);
          if (parsed.query) params.set('q', parsed.query);
          const qs = params.toString();
          return `/tools${qs ? `?${qs}` : ''}`;
        }
      }
      const savedCat = sessionStorage.getItem('convertxai_last_tools_category');
      if (savedCat && (savedCat === inferredCategory || inferredCategory === 'all') && savedCat !== 'all') {
        return `/tools?category=${encodeURIComponent(savedCat)}`;
      }
    } catch {}

    // 3. Fallback to inferred category of current tool
    if (inferredCategory && inferredCategory !== 'all') {
      return `/tools?category=${inferredCategory}`;
    }

    return '/tools';
  }, [href, fallbackUrl, location.state, inferredCategory]);

  // Resolve previous route
  const prevRoute = React.useMemo(() => getPreviousRoute(), [location.pathname, location.search]);
  const inAppHistoryAvailable = React.useMemo(() => hasInAppHistory(), []);

  // Compute smart, human-friendly label
  const displayLabel = React.useMemo(() => {
    // If a non-default custom label is provided, strictly honor it
    if (label) {
      return label;
    }

    // If explicit 'from' route state exists, check it
    if (location.state && typeof (location.state as any).from === 'string') {
      const from = (location.state as any).from;
      if (from && from !== '') {
        return getInferredBackLabel(from);
      }
    }

    // If previous route was recorded and internal history exists
    if (inAppHistoryAvailable || prevRoute) {
      if (prevRoute && prevRoute !== '') {
        return getInferredBackLabel(prevRoute);
      }
    }

    return 'Back to Tools';
  }, [label, location.state, prevRoute, inAppHistoryAvailable]);

  // Compute destination href for native browser anchor interactions (right click, middle click)
  const hrefDestination = React.useMemo(() => {
    if (href) return href;
    if (location.state && typeof (location.state as any).from === 'string') {
      const from = (location.state as any).from;
      if (from && from !== '') return from;
    }
    if (prevRoute && prevRoute !== '') {
      return prevRoute;
    }
    return targetUrl;
  }, [href, location.state, prevRoute, targetUrl]);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    executeSmartBack(navigate, {
      fallbackUrl: targetUrl,
      onBack,
      locationState: location.state,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      executeSmartBack(navigate, {
        fallbackUrl: targetUrl,
        onBack,
        locationState: location.state,
      });
    }
  };

  const defaultClasses =
    'px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold shadow-2xs border border-slate-200/80 dark:border-slate-700/80';
  const customHasStyling = /(?:^|\s)(?:text-|bg-|px-|py-|rounded-|border-)/.test(className);
  const appliedClasses = customHasStyling ? className : `${defaultClasses} ${className}`;

  const tooltipTitle =
    customTitle ||
    `Return to ${displayLabel.replace(/^Back to\s+/i, '') || 'previous page'}`;

  return (
    <a
      href={hrefDestination}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors select-none cursor-pointer group ${appliedClasses}`}
      title={tooltipTitle}
      aria-label={displayLabel}
    >
      {showIcon && (
        <ArrowLeft className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-1 shrink-0" />
      )}
      <span className="whitespace-nowrap">{displayLabel}</span>
    </a>
  );
};

export default BackToToolsButton;
