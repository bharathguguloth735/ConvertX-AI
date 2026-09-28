// DocuFlow AI — Dashboard Favorites Page
import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Star, Search, ArrowRight, Sparkles } from 'lucide-react';
import { ALL_TOOLS } from '@/utils/tools';
import { useFavoritesStore } from '@/store/favoritesStore';
import toast from 'react-hot-toast';

export const DashboardFavoritesPage: React.FC = () => {
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite, removeFavorite } = useFavoritesStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Match favorite tool cards from ALL_TOOLS catalog
  const favoriteTools = useMemo(() => {
    return ALL_TOOLS.filter((tool) => favoriteIds.includes(tool.id));
  }, [favoriteIds]);

  // Filter by category and search
  const filteredTools = useMemo(() => {
    return favoriteTools.filter((tool) => {
      const matchesCategory =
        selectedCategory === 'all' || tool.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchesSearch =
        tool.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tool.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [favoriteTools, selectedCategory, searchQuery]);

  const categories = [
    { id: 'all', label: 'All Tools' },
    { id: 'pdf', label: 'PDF' },
    { id: 'document', label: 'Document' },
    { id: 'image', label: 'Images' },
    { id: 'audio', label: 'Audio' },
    { id: 'video', label: 'Video' },
    { id: 'ai', label: 'AI' },
  ];

  const popularSuggestions = ALL_TOOLS.slice(0, 6);

  return (
    <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2">
            <Star className="w-6 h-6 text-amber-500 fill-amber-500" /> Starred Favorites
          </h1>
          <p className="text-slate-600 text-sm mt-1 font-medium">
            Fast one-click access to your bookmarked conversion, editing, and AI tools.
          </p>
        </div>
        <Link
          to="/tools"
          className="btn-primary inline-flex items-center gap-2 text-sm self-start sm:self-auto shadow-md shadow-brand-500/20"
        >
          Explore All Tools <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search your favorite tools..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input !pl-10 w-full text-sm bg-white border-slate-200 text-slate-900 shadow-xs"
            id="search-favorites-input"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                selectedCategory === cat.id
                  ? 'bg-brand-500 text-white shadow-sm shadow-brand-500/30'
                  : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 shadow-2xs'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tools Grid */}
      {filteredTools.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTools.map((tool) => (
            <div
              key={tool.id}
              className="bg-white rounded-2xl p-5 flex flex-col justify-between border border-slate-200 hover:border-brand-500 shadow-xs hover:shadow-sm transition-all group relative"
            >
              <button
                onClick={() => {
                  removeFavorite(tool.id);
                  toast.success(`Removed "${tool.title}" from favorites`);
                }}
                className="absolute top-4 right-4 p-1.5 text-amber-500 hover:text-slate-400 transition-colors"
                title="Remove from favorites"
              >
                <Star className="w-4 h-4 fill-amber-500" />
              </button>

              <div>
                <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-2xl mb-3 group-hover:scale-105 transition-transform">
                  {tool.icon}
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="badge badge-info text-[10px] uppercase font-semibold">
                    {tool.category}
                  </span>
                  {tool.isNew && (
                    <span className="badge badge-success text-[10px] font-semibold">NEW</span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-brand-600 transition-colors">
                  {tool.title}
                </h3>
                <p className="text-xs text-slate-600 line-clamp-2 mt-1 mb-4 leading-relaxed">
                  {tool.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-mono font-medium">
                  {tool.acceptedFormats?.slice(0, 3).join(', ').toUpperCase()}
                </span>
                <button
                  onClick={() => navigate(tool.route)}
                  className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5 shadow-2xs"
                >
                  Launch <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Empty State */
        <div className="bg-white rounded-2xl p-10 text-center space-y-6 border border-slate-200 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 mx-auto flex items-center justify-center text-amber-600">
            <Star className="w-8 h-8 fill-amber-500/20" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {searchQuery || selectedCategory !== 'all'
                ? 'No matching favorite tools found'
                : 'No favorite tools starred yet'}
            </h2>
            <p className="text-slate-600 text-sm mt-1 max-w-md mx-auto">
              Star tools you use frequently to launch them directly from this dashboard without having to search the full catalog.
            </p>
          </div>

          {/* Quick Add Suggestions */}
          <div className="max-w-xl mx-auto pt-4 border-t border-slate-100 text-left">
            <p className="text-xs font-bold text-slate-700 mb-3 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-brand-600" /> Suggested popular tools to star:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {popularSuggestions.map((tool) => {
                const isStarred = favoriteIds.includes(tool.id);
                return (
                  <div
                    key={tool.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between hover:bg-slate-100/70 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl">{tool.icon}</span>
                      <div className="truncate">
                        <p className="text-xs font-bold text-slate-900 truncate">{tool.title}</p>
                        <p className="text-[10px] text-slate-500 capitalize font-medium">{tool.category}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleFavorite(tool.id)}
                      className={`p-1.5 rounded transition-colors ${
                        isStarred ? 'text-amber-500' : 'text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isStarred ? 'fill-amber-500' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
