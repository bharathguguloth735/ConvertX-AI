import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, Star, ArrowRight, X, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { useFavoritesStore } from '@/store/favoritesStore';
import {
  TOOL_CATEGORIES,
  filterTools,
  getTranslatedTool,
  getTranslatedCategoryLabel,
} from '@/utils/tools';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { SeoHead } from '@/components/SeoHead';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import {
  getInferredBackLabel,
  getPreviousNonToolsRoute,
  getPreviousRoute,
  hasInAppHistory,
  isToolsRoute,
} from '@/utils/navigationTracker';

const AllToolsPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const initialCategory = searchParams.get('category') || 'all';
  const initialQuery = searchParams.get('q') || '';
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useFavoritesStore();
  const { isToolInMaintenance, isToolEnabled } = useMaintenanceStore();

  const originRoute = useMemo(() => {
    const state = location.state as { from?: string } | null;
    if (typeof state?.from === 'string' && state.from.trim() && !isToolsRoute(state.from)) {
      return state.from;
    }
    return getPreviousNonToolsRoute() || '/';
  }, [location.state, location.pathname, location.search]);

  const originLabel = useMemo(() => {
    const state = location.state as { from?: string; fromLabel?: string } | null;
    if (
      state?.fromLabel &&
      typeof state.from === 'string' &&
      !isToolsRoute(state.from)
    ) {
      return state.fromLabel;
    }
    return getInferredBackLabel(originRoute);
  }, [location.state, originRoute]);

  const handleBack = () => {
    const immediatePrev = getPreviousRoute();
    // Only use browser history -1 when the immediate previous entry is outside /tools;
    // otherwise navigate directly to originRoute so tab switches or tool returns never loop.
    if (hasInAppHistory() && immediatePrev && !isToolsRoute(immediatePrev)) {
      return false;
    }
    navigate(originRoute);
    return true;
  };

  const currentCategory = useMemo(() => {
    return TOOL_CATEGORIES.find((c) => c.id === activeCategory) || TOOL_CATEGORIES[0];
  }, [activeCategory]);

  // Sync category & query with URL search parameters & preserve last category
  useEffect(() => {
    const cat = searchParams.get('category');
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setQuery(qParam);
    }
    if (cat) {
      setActiveCategory(cat);
      try {
        sessionStorage.setItem('convertxai_last_tools_category', cat);
      } catch {
        // Ignore storage exceptions
      }
    } else {
      // If no category param, check if user had a previous non-all category
      try {
        const savedCat = sessionStorage.getItem('convertxai_last_tools_category');
        if (savedCat && savedCat !== 'all' && !searchParams.has('reset')) {
          setActiveCategory(savedCat);
          const nextParams: Record<string, string> = { category: savedCat };
          if (qParam) nextParams.q = qParam;
          setSearchParams(nextParams, { replace: true });
        } else {
          setActiveCategory('all');
        }
      } catch {
        setActiveCategory('all');
      }
    }
  }, [searchParams, setSearchParams]);

  // Restore scroll and query if returning from tool
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('convertxai_last_tools_view');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.query && !searchParams.has('q')) {
          setQuery(parsed.query);
        }
        if (typeof parsed.scrollY === 'number' && parsed.scrollY > 0) {
          setTimeout(() => {
            window.scrollTo({ top: parsed.scrollY, behavior: 'smooth' });
          }, 80);
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }, [searchParams]);

  const handleCategorySelect = (catId: string) => {
    setActiveCategory(catId);
    try {
      sessionStorage.setItem('convertxai_last_tools_category', catId);
      sessionStorage.setItem('convertxai_last_tools_view', JSON.stringify({
        category: catId,
        query: query,
        scrollY: window.scrollY,
      }));
    } catch {
      // Ignore storage write errors
    }

    const nextParams = new URLSearchParams(searchParams);
    if (catId === 'all') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', catId);
    }
    nextParams.delete('reset');
    setSearchParams(nextParams, { replace: true });
  };

  const tools = useMemo(() => filterTools(activeCategory, query), [activeCategory, query]);

  const translatedTools = useMemo(() => {
    return tools.map((tool) => getTranslatedTool(tool, t));
  }, [tools, t]);

  const handleToolClick = (route: string) => {
    try {
      sessionStorage.setItem('convertxai_last_tools_view', JSON.stringify({
        category: activeCategory,
        query: query,
        scrollY: window.scrollY,
      }));
    } catch {
      // Ignore storage write errors
    }

    const params = new URLSearchParams();
    if (activeCategory !== 'all') params.set('category', activeCategory);
    if (query.trim()) params.set('q', query.trim());
    const qs = params.toString();

    navigate(route, {
      state: {
        from: `/tools${qs ? `?${qs}` : ''}`,
      },
    });
  };

  return (
    <div className="pt-[62px] lg:pt-[68px] pb-4 sm:pb-6 px-3 sm:px-4 relative z-10 overflow-x-hidden">
      <SeoHead
        title="All Tools & Utilities"
        description="Browse all 70+ high-performance tools for PDF, images, audio, video, documents, and AI intelligence. Free, private, and instant."
        canonicalPath="/tools"
        keywords="all tools, file converter, pdf tools, image tools, audio tools, video tools, ConvertXAI"
      />
      <div className="max-w-7xl mx-auto">
        {/* Top Back Navigation */}
        <div className="flex items-center justify-between gap-2 mb-2 sm:mb-1">
          <BackToToolsButton
            href={originRoute}
            fallbackUrl={originRoute}
            label={originLabel}
            onBack={handleBack}
          />
        </div>

        {/* Hero Header */}
        <div className="text-center mb-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border border-brand-200/90 dark:border-brand-800 mb-2 shadow-2xs">
            <span>{t('landing.toolsBadge', '35+ High-Performance Tools')}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight mb-2">
            <span className="text-slate-900 dark:text-white">{t('landing.allToolsTitle', 'All Tools & Utilities')}</span>
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base max-w-xl mx-auto leading-relaxed font-medium">
            {t('landing.allToolsSubtitle', 'Convert, compress, edit, and analyze documents, media, and images in seconds.')}
          </p>
        </div>

        {/* Unified Search & Category Controls — Same Designer Box as Landing Page */}
        <div id="search-category-designer-box" className="w-fit max-w-full mx-auto mb-4 sm:mb-5 px-2 sm:px-0">
          <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3 sm:p-4 shadow-xs">
            {/* Header: Title */}
            <div className="mb-2">
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-normal text-slate-950 dark:text-white">
                {t('landing.browseByCategory', 'Browse by Category & Instant Search')}
              </span>
            </div>

            {/* Category Pills Row inside Box — Strictly 1 Horizontal Line */}
            <div className="w-full overflow-hidden mb-2.5">
              <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto flex-nowrap no-scrollbar scroll-smooth py-0.5">
                {TOOL_CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      id={`cat-btn-${cat.id}`}
                      type="button"
                      onClick={() => handleCategorySelect(cat.id)}
                      className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer select-none shrink-0 whitespace-nowrap ${isActive
                        ? 'bg-brand-600 text-white shadow-sm shadow-brand-500/25 border border-brand-600 scale-[1.02]'
                        : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white border border-slate-200/90 dark:border-slate-700 shadow-2xs hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                    >
                      <span className="text-sm sm:text-base leading-none">{cat.icon}</span>
                      <span>{getTranslatedCategoryLabel(cat.id, cat.label, t)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Connected Search Input inside Box (With total tools indicator at the end) */}
            <div className="relative w-full">
              <div className="flex items-center bg-slate-50 dark:bg-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-700/80 focus-within:bg-white dark:focus-within:bg-slate-800 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus-within:border-brand-500 focus-within:ring-3 focus-within:ring-brand-500/15 rounded-xl sm:rounded-2xl px-3 sm:px-3.5 py-1.5 sm:py-2 shadow-2xs transition-all">
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 mr-2 flex-shrink-0" />
                <input
                  id="all-tools-search"
                  type="text"
                  placeholder={
                    activeCategory === 'all'
                      ? t('landing.searchToolsPlaceholder', 'Search tools (e.g. Merge, Convert, Compress, Edit, Resize)...')
                      : `${t('common.search', 'Search')} ${getTranslatedCategoryLabel(currentCategory.id, currentCategory.label, t)}...`
                  }
                  className="w-full bg-transparent text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-xs sm:text-sm focus:outline-none min-w-0 font-medium"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    title="Clear search"
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-md transition-colors flex-shrink-0 cursor-pointer mr-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <div className="ml-2 pl-2 sm:pl-2.5 border-l border-slate-200 dark:border-slate-700 text-[10px] sm:text-[11px] font-bold text-slate-600 dark:text-slate-400 flex-shrink-0 whitespace-nowrap">
                  <span>{tools.length} {tools.length === 1 ? t('landing.toolCountSingular', 'tool') : t('landing.toolsCount', 'tools')}</span>
                </div>
              </div>
            </div>

            {/* Results & Status Bar inside Box (Only when filtered) */}
            {(activeCategory !== 'all' || query.trim()) && (
              <div className="flex items-center justify-between mt-2 px-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium truncate mr-2">
                  {t('landing.showing', 'Showing')} <strong className="text-slate-900 dark:text-white font-bold">{tools.length}</strong> {tools.length === 1 ? t('landing.toolCountSingular', 'tool') : t('landing.toolsCount', 'tools')}
                  {activeCategory !== 'all' && <> {t('landing.inCategory', 'in')} <span className="text-brand-600 dark:text-brand-400 font-semibold">{getTranslatedCategoryLabel(currentCategory.id, currentCategory.label, t)}</span></>}
                  {query.trim() && <> {t('landing.forQuery', 'for')} "<span className="text-slate-800 dark:text-slate-200 font-semibold">{query}</span>"</>}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    handleCategorySelect('all');
                    setQuery('');
                    try {
                      sessionStorage.removeItem('convertxai_last_tools_view');
                      sessionStorage.setItem('convertxai_last_tools_category', 'all');
                    } catch { }
                    setSearchParams({ reset: 'true' }, { replace: true });
                  }}
                  className="text-brand-600 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 font-semibold hover:underline cursor-pointer ml-3 flex items-center gap-1 flex-shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  {t('landing.resetFilters', 'Reset filters')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tools Grid — responsive: 2 cols mobile, 3 tablet, 4 desktop */}
        <div className="tools-display-grid">
          {translatedTools.map((tool, i) => (
            <motion.div
              key={tool.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.5) }}
              className="tool-card group cursor-pointer p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-brand-500/50 dark:hover:border-brand-500/50 hover:shadow-md shadow-xs transition-all flex flex-col justify-between h-full"
              onClick={() => handleToolClick(tool.route)}
              id={`tool-${tool.id}`}
            >
              {/* Card Header: Icon on Left, New Badge & Favorite Star on Right */}
              <div className="flex items-center justify-between gap-2 mb-2 sm:mb-2.5">
                <div className="tool-icon w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center text-xl sm:text-2xl flex-shrink-0 group-hover:scale-105 transition-transform shadow-2xs">
                  {tool.icon}
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {isToolInMaintenance(tool.id) ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md text-amber-700 bg-amber-100 border border-amber-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                      {t('common.maintenance', 'Maintenance')}
                    </span>
                  ) : !isToolEnabled(tool.id) ? (
                    <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md text-slate-600 bg-slate-100 border border-slate-200">
                      {t('common.disabled', 'Unavailable')}
                    </span>
                  ) : tool.isNew ? (
                    <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 uppercase tracking-wider rounded-md text-brand-700 dark:text-brand-300 bg-brand-100 dark:bg-brand-950/80 border border-brand-200 dark:border-brand-800">
                      {t('common.new', 'New')}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(tool.id);
                      const isNow = !favoriteIds.includes(tool.id);
                      toast.success(isNow ? `Added "${tool.title}" to favorites` : `Removed "${tool.title}" from favorites`);
                    }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 dark:text-slate-600 hover:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex-shrink-0 active:scale-95 cursor-pointer"
                    title={favoriteIds.includes(tool.id) ? 'Remove from favorites' : 'Add to favorites'}
                    id={`favorite-btn-${tool.id}`}
                  >
                    <Star
                      className={`w-4 h-4 transition-transform ${favoriteIds.includes(tool.id) ? 'text-amber-400 fill-amber-400 scale-110' : ''}`}
                    />
                  </button>
                </div>
              </div>

              {/* Card Body: Full Width for Category, Title, and Description */}
              <div className="flex-1 min-w-0 mb-2.5 sm:mb-3">
                <div className="text-[10px] sm:text-[11px] font-semibold text-brand-600 dark:text-brand-400 sm:text-slate-500 dark:sm:text-slate-400 uppercase tracking-wider mb-1 capitalize truncate">
                  {tool.translatedCategory || tool.category}
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors line-clamp-2 break-normal mb-1 sm:mb-1.5">
                  {tool.title}
                </h3>
                <p className="text-slate-600 dark:text-slate-300 text-[11px] sm:text-xs leading-relaxed line-clamp-2 font-normal">
                  {tool.description}
                </p>
              </div>

              {/* Card Footer: Accepted Formats & Launch Arrow */}
              <div className="flex items-center justify-between pt-2 sm:pt-2.5 border-t border-slate-100 dark:border-slate-800 mt-auto">
                <div className="flex gap-1 flex-wrap items-center">
                  {tool.acceptedFormats.slice(0, 3).map(f => (
                    <span key={f} className="text-[10px] sm:text-[11px] px-1.5 sm:px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-md font-mono text-slate-700 dark:text-slate-300 font-semibold border border-slate-200 dark:border-slate-700 uppercase leading-none">
                      {f}
                    </span>
                  ))}
                  {tool.acceptedFormats.length > 3 && (
                    <span className="text-[10px] sm:text-xs text-slate-600 dark:text-slate-400 font-medium">+{tool.acceptedFormats.length - 3}</span>
                  )}
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 opacity-60 sm:opacity-0 sm:group-hover:opacity-100 group-hover:translate-x-0.5 transition-all flex-shrink-0 ml-1" />
              </div>
            </motion.div>
          ))}
        </div>

        {tools.length === 0 && (
          <div className="text-center py-16 px-4 bg-white/70 dark:bg-slate-900/80 backdrop-blur-xs rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto mb-3 shadow-xs">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              {t('landing.noMatching', 'No matching tools found')}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-5">
              {activeCategory !== 'all'
                ? t('landing.noToolsInCat', { category: getTranslatedCategoryLabel(currentCategory.id, currentCategory.label, t), query, defaultValue: `No tools in "${currentCategory.label}" matched "${query}".` })
                : t('landing.noToolsQuery', { query, defaultValue: `No tools matched your search query "${query}".` })}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {activeCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleCategorySelect('all')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 text-white shadow-xs hover:bg-brand-700 transition cursor-pointer"
                >
                  {t('landing.searchInAll', 'Search in All Categories')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  handleCategorySelect('all');
                  setQuery('');
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                {t('landing.clearAllFilters', 'Clear All Filters')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AllToolsPage;
