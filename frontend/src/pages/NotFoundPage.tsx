import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, Grid, Home, FileText, Scissors, Minimize2, Image } from 'lucide-react';

const NotFoundPage: React.FC = () => {
  const popularTools = [
    { name: 'Merge PDF', to: '/tools/pdf/merge', icon: FileText, color: 'text-indigo-600 bg-indigo-50 border-indigo-100' },
    { name: 'Split PDF', to: '/tools/pdf/split', icon: Scissors, color: 'text-violet-600 bg-violet-50 border-violet-100' },
    { name: 'Compress PDF', to: '/tools/pdf/compress', icon: Minimize2, color: 'text-emerald-600 bg-emerald-50 border-emerald-100' },
    { name: 'Image Converter', to: '/tools/image/convert', icon: Image, color: 'text-amber-600 bg-amber-50 border-amber-100' },
  ];

  return (
    <div className="min-h-[85vh] pt-28 sm:pt-32 pb-20 flex flex-col items-center justify-center relative z-10 px-4 sm:px-6">
      <div className="w-full max-w-xl bg-white border border-slate-200/90 rounded-3xl p-8 sm:p-10 text-center shadow-xl shadow-slate-200/60 my-auto space-y-6">

        {/* Circular Icon Container */}
        <div className="w-20 h-20 bg-indigo-50 border border-indigo-100 rounded-3xl flex items-center justify-center mx-auto text-indigo-600 shadow-xs">
          <FileQuestion className="w-10 h-10" />
        </div>

        <div>
          {/* 404 Heading */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 mb-3">
            <span>Error 404</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white mb-2 tracking-tight">
            Page or Tool Not Found
          </h1>

          <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed max-w-md mx-auto font-medium">
            The page or tool route you requested doesn't exist, was moved, or has an outdated link. Choose a popular tool below or return to the main catalog.
          </p>
        </div>

        {/* Quick Launch Popular Tools */}
        <div className="space-y-2 pt-2">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Quick Launch Popular Tools
          </p>
          <div className="grid grid-cols-2 gap-2.5 text-left">
            {popularTools.map((t) => {
              const Icon = t.icon;
              return (
                <Link
                  key={t.name}
                  to={t.to}
                  className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 hover:bg-slate-100/90 border border-slate-200 transition group"
                >
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 ${t.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-800 group-hover:text-indigo-600 transition">
                    {t.name}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Navigation Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/tools"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-indigo-500/20 whitespace-nowrap cursor-pointer"
          >
            <Grid className="w-4 h-4" />
            <span>Browse All Tools</span>
          </Link>
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-all border border-slate-200 whitespace-nowrap cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Return to Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
export default NotFoundPage;