import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Star, ArrowRight, X, Sparkles, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { useFavoritesStore } from '@/store/favoritesStore';
import {
  TOOL_CATEGORIES,
  filterTools,
  getCategorySearchHint,
} from '@/utils/tools';

const AllToolsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'all';
  const initialQuery = searchParams.get('q') || '';
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useFavoritesStore();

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
        sessionStorage.setItem('docuflow_last_tools_category', cat);
      } catch {}
    } else {
      // If no category param, check if user had a previous non-all category
      try {
        const savedCat = sessionStorage.getItem('docuflow_last_tools_category');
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
  }, [searchParams]);

  // Restore scroll and query if returning from tool
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('docuflow_last_tools_view');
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
    } catch {}
  }, []);

  const handleCategorySelect = (catId: string) => {
    setActiveCategory(catId);
    try {
      sessionStorage.setItem('docuflow_last_tools_category', catId);
      sessionStorage.setItem('docuflow_last_tools_view', JSON.stringify({
        category: catId,
        query: query,
        scrollY: window.scrollY,
      }));
    } catch {}

    const nextParams = new URLSearchParams(searchParams);
    if (catId === 'all') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', catId);
    }
    nextParams.delete('reset');
    setSearchParams(nextParams);
  };

  const tools = useMemo(() => filterTools(activeCategory, query), [activeCategory, query]);

  const handleToolClick = (route: string) => {
    try {
      sessionStorage.setItem('docuflow_last_tools_view', JSON.stringify({
        category: activeCategory,
        query: query,
        scrollY: window.scrollY,
      }));
    } catch {}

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
    <div className="min-h-screen pt-20 sm:pt-24 pb-12 sm:pb-16 px-3 sm:px-4 relative z-10 overflow-x-hidden">
      <div className="max-w-7xl mx-auto">
        {/* Hero Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 mb-3 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>35+ High-Performance Tools</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight mb-3">
            All <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">Tools & Utilities</span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto leading-relaxed font-medium">
            Convert, compress, edit, and analyze documents, media, and images in seconds.
          </p>
        </div>

        {/* Unified Search & Category Controls — In one fixed row, no numbers, zero cutting */}
        <div className="w-full max-w-6xl mx-auto mb-8">
          {/* Category Filter Pills (Guaranteed single row, zero clipping, centered on desktop) */}
          <div className="w-full overflow-x-auto no-scrollbar py-2.5 px-3 sm:px-6 mb-4">
            <div className="flex items-center justify-start md:justify-center min-w-max mx-auto gap-2 sm:gap-2.5">
              {TOOL_CATEGORIES.map((cat) => {
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    id={`cat-btn-${cat.id}`}
                    onClick={() => handleCategorySelect(cat.id)}
                    className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer select-none shrink-0 whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 border border-blue-600 ring-2 ring-blue-500/25 scale-[1.02]'
                        : 'bg-white text-slate-700 hover:text-slate-950 hover:bg-slate-50 border border-slate-200/90 shadow-2xs hover:border-slate-300'
                    }`}
                  >
                    <span className="text-base sm:text-lg leading-none">{cat.icon}</span>
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Connected Search Bar */}
          <div className="relative max-w-xl mx-auto">
            <div className="flex items-center bg-white border border-slate-200/90 hover:border-slate-300 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/15 rounded-2xl px-4 py-2.5 shadow-xs transition-all">
              <Search className="w-4 h-4 text-slate-400 mr-2.5 flex-shrink-0" />
              <input
                id="all-tools-search"
                type="text"
                placeholder={
                  activeCategory === 'all'
                    ? 'Search tools by name, format, or keyword (e.g. PDF, MP3, Convert, Compress)...'
                    : `Search ${currentCategory.label} tools (e.g. ${getCategorySearchHint(activeCategory)})...`
                }
                className="w-full bg-transparent text-slate-900 placeholder-slate-400 text-xs sm:text-sm focus:outline-none min-w-0 font-medium"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  title="Clear search"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0 ml-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <div className="ml-2 pl-2.5 border-l border-slate-200 text-[11px] font-semibold text-slate-400 flex-shrink-0 hidden sm:block whitespace-nowrap">
                {tools.length} {tools.length === 1 ? 'tool' : 'tools'}
              </div>
            </div>
          </div>

          {/* Results & Status Bar */}
          {(activeCategory !== 'all' || query.trim()) && (
            <div className="flex items-center justify-between mt-3 px-3 max-w-xl mx-auto text-xs text-slate-500">
              <span className="font-medium">
                Showing <strong className="text-slate-900 font-bold">{tools.length}</strong> {tools.length === 1 ? 'tool' : 'tools'}
                {activeCategory !== 'all' && <> in <span className="text-blue-600 font-semibold">{currentCategory.label}</span></>}
                {query.trim() && <> for "<span className="text-slate-800 font-semibold">{query}</span>"</>}
              </span>
              <button
                type="button"
                onClick={() => {
                  handleCategorySelect('all');
                  setQuery('');
                  try {
                    sessionStorage.removeItem('docuflow_last_tools_view');
                    sessionStorage.setItem('docuflow_last_tools_category', 'all');
                  } catch {}
                  setSearchParams({ reset: 'true' });
                }}
                className="text-blue-600 hover:text-blue-800 font-semibold hover:underline cursor-pointer ml-3 flex items-center gap-1 flex-shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Reset filters
              </button>
            </div>
          )}
        </div>

        {/* Tools Grid — responsive: 2 cols mobile, 3 tablet, 4 desktop */}
        <div className="tools-display-grid">
          {tools.map((tool, i) => (
            <motion.div
              key={tool.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.5) }}
              className="tool-card group cursor-pointer p-4 rounded-2xl bg-white border border-slate-200/90 hover:border-blue-500/50 hover:shadow-md shadow-xs transition-all"
              onClick={() => handleToolClick(tool.route)}
              id={`tool-${tool.id}`}
            >
              <div className="flex items-start gap-3 mb-3">
                <div className="tool-icon w-11 h-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-2xl flex-shrink-0 group-hover:scale-105 transition-transform">
                  {tool.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-bold text-slate-900 text-sm group-hover:text-blue-600 transition-colors">{tool.title}</h3>
                    {tool.isNew && <span className="badge badge-info text-xs px-1.5 py-0.5">New</span>}
                  </div>
                  <span className="text-slate-500 text-xs capitalize font-medium">{tool.category}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(tool.id);
                    const isNow = !favoriteIds.includes(tool.id);
                    toast.success(isNow ? `Added "${tool.title}" to favorites` : `Removed "${tool.title}" from favorites`);
                  }}
                  className="p-1 text-slate-300 hover:text-amber-400 transition-colors flex-shrink-0"
                  title={favoriteIds.includes(tool.id) ? 'Remove from favorites' : 'Add to favorites'}
                  id={`favorite-btn-${tool.id}`}
                >
                  <Star
                    className={`w-4 h-4 ${favoriteIds.includes(tool.id) ? 'text-amber-400 fill-amber-400' : ''}`}
                  />
                </button>
              </div>
              <p className="text-slate-600 text-xs leading-relaxed mb-3 line-clamp-2 font-normal">{tool.description}</p>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div className="flex gap-1 flex-wrap">
                  {tool.acceptedFormats.slice(0, 3).map(f => (
                    <span key={f} className="text-[11px] px-2 py-0.5 bg-slate-100 rounded-md font-mono text-slate-700 font-semibold border border-slate-200 uppercase">
                      {f}
                    </span>
                  ))}
                  {tool.acceptedFormats.length > 3 && (
                    <span className="text-xs text-slate-400 font-medium">+{tool.acceptedFormats.length - 3}</span>
                  )}
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-blue-600 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
              </div>
            </motion.div>
          ))}
        </div>

        {tools.length === 0 && (
          <div className="text-center py-16 px-4 bg-white/70 backdrop-blur-xs rounded-2xl border border-dashed border-slate-200 max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3 shadow-xs">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">No matching tools found</h3>
            <p className="text-xs sm:text-sm text-slate-500 mb-5">
              {activeCategory !== 'all'
                ? `No tools in "${currentCategory.label}" matched "${query}".`
                : `No tools matched your search query "${query}".`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {activeCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleCategorySelect('all')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white shadow-xs hover:bg-blue-700 transition cursor-pointer"
                >
                  Search in All Categories
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  handleCategorySelect('all');
                  setQuery('');
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AllToolsPage;
