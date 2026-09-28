import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

interface BackToToolsButtonProps {
  className?: string;
  defaultCategory?: string;
  label?: string;
}

export const BackToToolsButton: React.FC<BackToToolsButtonProps> = ({
  className = '',
  defaultCategory,
  label = 'Back to Tools',
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  // Infer appropriate category based on current pathname
  const inferredCategory = React.useMemo(() => {
    if (defaultCategory) return defaultCategory;
    const path = location.pathname.toLowerCase();
    if (path.includes('/pdf')) return 'pdf';
    if (path.includes('/image')) return 'image';
    if (path.includes('/audio')) return 'audio';
    if (path.includes('/video')) return 'video';
    if (path.includes('/ai')) return 'ai';
    if (path.includes('/ocr')) return 'ocr';
    if (path.includes('/document') || path.includes('/word')) return 'document';
    if (path.includes('/batch')) return 'pdf';
    return 'all';
  }, [defaultCategory, location.pathname]);

  // Compute destination URL to guarantee restoring user's last look
  const targetUrl = React.useMemo(() => {
    // 1. Explicit previous route state from caller
    if (location.state && typeof (location.state as any).from === 'string') {
      return (location.state as any).from;
    }

    // 2. Saved last tools view from sessionStorage
    try {
      const saved = sessionStorage.getItem('docuflow_last_tools_view');
      if (saved) {
        const parsed = JSON.parse(saved);
        // If the saved view matches the inferred category (or tool category is all)
        if (parsed.category && (parsed.category === inferredCategory || inferredCategory === 'all')) {
          const params = new URLSearchParams();
          if (parsed.category !== 'all') params.set('category', parsed.category);
          if (parsed.query) params.set('q', parsed.query);
          const qs = params.toString();
          return `/tools${qs ? `?${qs}` : ''}`;
        }
      }
      const savedCat = sessionStorage.getItem('docuflow_last_tools_category');
      if (savedCat && (savedCat === inferredCategory || inferredCategory === 'all') && savedCat !== 'all') {
        return `/tools?category=${encodeURIComponent(savedCat)}`;
      }
    } catch {}

    // 3. Fallback to inferred category of current tool
    if (inferredCategory && inferredCategory !== 'all') {
      return `/tools?category=${inferredCategory}`;
    }

    return '/tools';
  }, [location.state, inferredCategory]);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();

    // Prefer returning to explicit 'from' state if provided
    if (location.state && (location.state as any).from) {
      navigate((location.state as any).from);
    } else {
      navigate(targetUrl);
    }
  };

  const defaultClasses = 'text-slate-600 hover:text-slate-950 text-sm font-medium';
  const customHasColor = className.includes('text-');
  const appliedClasses = customHasColor ? className : `${defaultClasses} ${className}`;

  return (
    <a
      href={targetUrl}
      onClick={handleClick}
      className={`inline-flex items-center gap-2 transition-colors select-none cursor-pointer group ${appliedClasses}`}
      title="Return to your previous tools view"
    >
      <ArrowLeft className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-1 shrink-0" />
      <span>{label}</span>
    </a>
  );
};

export default BackToToolsButton;
