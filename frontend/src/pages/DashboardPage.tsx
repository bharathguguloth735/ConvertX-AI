// DocuFlow AI — User Dashboard
import React, { useState } from 'react';
import { Link, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard, Files, Settings, LogOut, Zap, Menu,
  X, Star, Bell, User, ChevronRight, HardDrive, Bot,
  RefreshCw, BarChart2, Crown, Search, FileText, Image,
  Music, Video, Download, Trash2, Clock, ShieldCheck, Sparkles
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';
import { FileRecord } from '@/types';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { useModelTier } from '@/utils/modelTier';

// ─── Sidebar ──────────────────────────────────────────────────────────────────

const sidebarItems = [
  { icon: <LayoutDashboard className="w-4 h-4" />, label: 'Overview', path: '/dashboard' },
  { icon: <Files className="w-4 h-4" />, label: 'My Files', path: '/dashboard/files' },
  { icon: <Star className="w-4 h-4" />, label: 'Favorites', path: '/dashboard/favorites' },
  { icon: <BarChart2 className="w-4 h-4" />, label: 'Usage', path: '/dashboard/usage' },
  { icon: <Crown className="w-4 h-4" />, label: 'Subscription', path: '/dashboard/subscription' },
  { icon: <Settings className="w-4 h-4" />, label: 'Settings', path: '/dashboard/settings' },
];

const adminSidebarItem = {
  icon: <ShieldCheck className="w-4 h-4" />,
  label: 'Admin Panel',
  path: '/admin',
};

const DashboardSidebar: React.FC<{ mobile?: boolean; onClose?: () => void }> = ({ mobile, onClose }) => {
  const location = useLocation();
  const { user, logout } = useAuthStore(s => ({ user: s.user, logout: s.logout }));
  const navigate = useNavigate();

  const handleLogout = async () => {
    try { await apiClient.post('/auth/logout'); } catch {}
    logout();
    navigate('/');
    toast.success('Logged out successfully');
  };

  return (
    <div className={`flex flex-col h-full bg-white ${mobile ? '' : 'w-64 flex-shrink-0'}`}>
      {/* Logo */}
      <div className="flex items-center justify-between p-5 border-b border-slate-200">
        <Link to="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center shadow-md shadow-brand-500/20">
            <Zap className="w-4 h-4 text-white" fill="white" />
          </div>
          <span className="font-black text-slate-900">DocuFlow <span className="gradient-text">AI</span></span>
        </Link>
        {mobile && (
          <button onClick={onClose} className="text-slate-500 hover:text-slate-800 p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* User */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center text-white font-bold text-sm shadow-xs">
            {user?.username?.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-900 font-bold text-sm truncate">{user?.full_name || user?.username}</p>
            <p className="text-slate-500 text-xs capitalize font-medium">{user?.plan} Plan</p>
          </div>
          <span className={`badge text-xs ${user?.plan === 'free' ? 'badge-pending' : 'badge-info'}`}>
            {user?.plan}
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {sidebarItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={onClose}
              className={`sidebar-item ${isActive ? 'active' : ''}`}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}

        {/* Admin Panel shortcut — only visible to admins */}
        {user?.role === 'admin' && (
          <>
            <div className="my-3 border-t border-slate-200" />
            <Link
              to={adminSidebarItem.path}
              onClick={onClose}
              className="flex items-center gap-3 p-3 mx-2 rounded-xl text-white font-bold transition-all shadow-md bg-gradient-to-r from-indigo-600 to-purple-600 hover:shadow-lg hover:-translate-y-0.5 hover:from-indigo-500 hover:to-purple-500"
              id="admin-panel-link"
            >
              <div className="bg-white/20 p-1.5 rounded-lg backdrop-blur-sm">
                {adminSidebarItem.icon}
              </div>
              <span className="flex-1 text-sm tracking-wide">{adminSidebarItem.label}</span>
              <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider backdrop-blur-sm border border-white/10">Portal</span>
            </Link>
          </>
        )}
      </nav>

      {/* Logout */}
      <div className="p-3 border-t border-slate-200 bg-white">
        <button onClick={handleLogout} className="sidebar-item w-full text-red-600 hover:text-red-700 hover:bg-red-50 font-semibold">
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </div>
    </div>
  );
};

// ─── Dashboard Layout ─────────────────────────────────────────────────────────

export const DashboardLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 font-sans overflow-x-hidden">
      {/* Desktop Sidebar */}
      <div className="hidden lg:flex flex-shrink-0 bg-white border-r border-slate-200 h-screen sticky top-0 shadow-xs z-20">
        <DashboardSidebar />
      </div>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <motion.div
            initial={{ x: -320 }}
            animate={{ x: 0 }}
            exit={{ x: -320 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="relative w-72 max-w-[85vw] h-full bg-white border-r border-slate-200 shadow-2xl flex-shrink-0 overflow-y-auto"
          >
            <DashboardSidebar mobile onClose={() => setSidebarOpen(false)} />
          </motion.div>
        </div>
      )}

      {/* Main Content — min-w-0 prevents flex overflow */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden bg-slate-50">
        {/* Sticky Top bar */}
        <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 py-2.5 flex items-center justify-between sticky top-0 z-30 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile hamburger */}
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden flex items-center justify-center w-10 h-10 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors flex-shrink-0"
              id="mobile-sidebar-btn"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            {/* Search — hidden on xs */}
            <div className="relative hidden sm:flex items-center">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search files..."
                className="input text-xs !pl-10 pr-4 py-2 w-44 sm:w-56 focus:w-64 transition-all bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white"
                id="dashboard-search"
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              className="relative w-10 h-10 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
              id="notifications-btn"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-brand-500 rounded-full" />
            </button>
            <Link
              to="/dashboard/settings"
              className="w-10 h-10 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
              id="settings-btn"
              aria-label="Settings"
            >
              <User className="w-5 h-5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 md:p-6 overflow-auto overflow-x-hidden bg-slate-50">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

// ─── Dashboard Overview ───────────────────────────────────────────────────────

export const DashboardOverview: React.FC = () => {
  const { user } = useAuthStore();
  const modelTier = useModelTier();
  const navigate = useNavigate();

  const { data: files } = useQuery({
    queryKey: ['files', 'recent'],
    queryFn: async () => {
      const { data } = await apiClient.get('/files?per_page=5');
      return data;
    },
  });


  const storagePercent = user
    ? Math.min(100, Math.round((user.storage_used_bytes / (500 * 1024 * 1024)) * 100))
    : 0;

  const stats = [
    {
      label: 'Files Processed',
      value: files?.total ?? 0,
      icon: <Files className="w-5 h-5" />,
      color: 'text-brand-400',
      bg: 'bg-brand-500/10',
    },
    {
      label: 'Conversions',
      value: user?.conversions_used ?? 0,
      icon: <RefreshCw className="w-5 h-5" />,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      label: 'AI Requests',
      value: user?.ai_requests_used ?? 0,
      icon: <Bot className="w-5 h-5" />,
      color: 'text-accent-400',
      bg: 'bg-accent-500/10',
    },
    {
      label: 'Storage Used',
      value: `${Math.round((user?.storage_used_bytes ?? 0) / 1024 / 1024)} MB`,
      icon: <HardDrive className="w-5 h-5" />,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
  ];

  const quickTools = [
    { icon: '📄', label: 'PDF to DOCX', route: '/tools/pdf/convert?op=to_docx' },
    { icon: '🗜️', label: 'PDF Compress', route: '/tools/pdf/compress' },
    { icon: '✂️', label: 'MP3 Cutter', route: '/tools/audio/cut' },
    { icon: '🖼️', label: 'Image Crop', route: '/tools/image/crop' },
    { icon: '🎬', label: 'Video Cutter', route: '/tools/video/cut' },
    { icon: '🤖', label: 'AI Summarize', route: '/tools/ai/summarize' },
    { icon: '👁️', label: 'OCR Extract', route: '/tools/ocr' },
    { icon: '🧾', label: 'Invoice AI', route: '/tools/ai/invoice' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                modelTier.isAdmin
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-brand-50 text-brand-700 border border-brand-200'
              }`}
              id="model-tier-badge"
            >
              {modelTier.isAdmin ? <ShieldCheck className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
              {modelTier.label}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Welcome back, {user?.full_name?.split(' ')[0] || user?.username}! 👋
          </h1>
          <p className="text-slate-600 mt-1 font-medium text-sm">{modelTier.description}</p>
        </div>
        <Link to="/tools" className="btn-primary flex items-center gap-2 text-sm shadow-md shadow-brand-500/20">
          <Zap className="w-4 h-4" /> New Conversion
        </Link>
      </div>

      {/* Stats Grid — 2 cols mobile, 4 cols desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
            <div className={`w-10 h-10 rounded-xl ${stat.bg} flex items-center justify-center ${stat.color} mb-3`}>
              {stat.icon}
            </div>
            <div className="text-2xl font-black text-slate-900">{stat.value}</div>
            <div className="text-slate-500 text-xs mt-1 font-medium">{stat.label}</div>
          </div>
        ))}

        {/* Model Tier Card */}
        <div
          className={`bg-white rounded-2xl p-5 col-span-2 lg:col-span-4 flex items-center gap-4 border shadow-xs ${
            modelTier.isAdmin
              ? 'border-amber-300 bg-amber-50/40'
              : 'border-blue-200 bg-blue-50/30'
          }`}
          id="model-tier-card"
        >
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl flex-shrink-0 shadow-xs ${
              modelTier.isAdmin ? 'bg-amber-100' : 'bg-blue-100'
            }`}
          >
            {modelTier.isAdmin ? '⚡' : '🚀'}
          </div>
          <div className="flex-1 min-w-0">
            <p className={`font-bold text-sm ${ modelTier.isAdmin ? 'text-amber-900' : 'text-blue-900'}`}>
              {modelTier.label} Active
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
              <span className="text-slate-500 text-xs">OCR: <span className="text-slate-900 font-semibold">{modelTier.ocrDpi} DPI</span></span>
              <span className="text-slate-500 text-xs">AI: <span className="text-slate-900 font-semibold capitalize">{modelTier.aiDepth}</span></span>
              <span className="text-slate-500 text-xs">Image: <span className="text-slate-900 font-semibold capitalize">{modelTier.imageQuality}</span></span>
              <span className="text-slate-500 text-xs">Batch: <span className="text-slate-900 font-semibold">up to {modelTier.batchLimit} files</span></span>
            </div>
          </div>
          {modelTier.isAdmin && (
            <Link
              to="/admin"
              className="btn-secondary text-xs text-amber-800 hover:text-amber-900 border-amber-300 hover:bg-amber-100 whitespace-nowrap flex items-center gap-1 font-bold"
              id="go-to-admin-panel"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Admin Panel
            </Link>
          )}
        </div>
      </div>

      {/* Quick Tools + Storage */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className="lg:col-span-2 min-w-0">
          <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
            <Zap className="w-4 h-4 text-brand-600" /> Quick Tools
          </h2>
          <div className="quick-tools-grid">
            {quickTools.map(tool => (
              <button
                key={tool.route}
                onClick={() => navigate(tool.route)}
                className="bg-white rounded-2xl p-4 text-center border border-slate-200 hover:border-brand-500 shadow-xs hover:shadow-sm transition-all group cursor-pointer"
                id={`quick-${tool.label.replace(/\s+/g, '-').toLowerCase()}`}
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">{tool.icon}</div>
                <div className="text-slate-700 text-xs font-semibold leading-tight">{tool.label}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-brand-600" /> Storage
          </h2>
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
            <div className="flex justify-between text-sm mb-3">
              <span className="text-slate-500 text-xs font-semibold">Used</span>
              <span className="text-slate-900 font-bold">
                {Math.round((user?.storage_used_bytes ?? 0) / 1024 / 1024)} MB / 500 MB
              </span>
            </div>
            <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-2.5 mb-4 p-0.5">
              <div
                className="progress-bar h-full rounded-full transition-all duration-500"
                style={{ width: `${storagePercent}%` }}
              />
            </div>
            <p className="text-slate-500 text-xs mb-3 font-medium">{storagePercent}% of free storage used</p>
            <Link to="/dashboard/subscription" className="btn-primary w-full text-center text-sm block py-2 shadow-xs">
              Upgrade Storage
            </Link>
          </div>

          {/* Plan info */}
          <div className="bg-white rounded-2xl p-4 mt-3 border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-slate-600 text-xs font-semibold">Current Plan</span>
              <span className={`badge ${user?.plan === 'free' ? 'badge-pending' : 'badge-info'} capitalize`}>
                {user?.plan}
              </span>
            </div>
            <Link to="/dashboard/subscription" className="text-brand-600 text-xs hover:text-brand-700 font-bold flex items-center gap-1">
              View all plans <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Files */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-600" /> Recent Files
          </h2>
          <Link to="/dashboard/files" className="text-brand-600 text-sm hover:text-brand-700 font-bold flex items-center gap-1">
            View all <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {/* Table wrapped in overflow container to prevent page-level horizontal scroll */}
        <div className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
          {files?.items?.length ? (
            <div className="overflow-x-auto">
              <table className="data-table text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-bold">
                    <th>File</th>
                    <th className="hidden sm:table-cell">Tool</th>
                    <th>Status</th>
                    <th className="hidden md:table-cell">Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {files.items.map((file: FileRecord) => (
                    <tr key={file.id} className="hover:bg-slate-50/80 transition-colors">
                      <td>
                        <div className="flex items-center gap-2">
                          <FileTypeIcon mime={file.mime_type} />
                          <span className="truncate max-w-[120px] sm:max-w-[200px] text-xs font-semibold text-slate-900">
                            {file.filename}
                          </span>
                        </div>
                      </td>
                      <td className="hidden sm:table-cell">
                        <span className="text-xs text-slate-500 font-medium">{file.tool_type || '—'}</span>
                      </td>
                      <td>
                        <StatusBadge status={file.status} />
                      </td>
                      <td className="hidden md:table-cell">
                        <span className="text-xs text-slate-500 font-medium">
                          {formatDistanceToNow(new Date(file.created_at), { addSuffix: true })}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          {file.download_url && (
                            <a
                              href={getDownloadUrlWithToken(file.download_url, file.filename)}
                              download={file.filename}
                              className="w-8 h-8 flex items-center justify-center text-slate-500 hover:text-brand-600 transition-colors rounded-lg hover:bg-slate-100"
                              id={`download-${file.id}`}
                              title={`Download ${file.filename}`}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-500">
              <Files className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium text-slate-600">No files yet. Start by converting a file!</p>
              <Link to="/tools" className="btn-primary inline-flex mt-4 text-sm">Browse Tools</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── My Files Page ────────────────────────────────────────────────────────────

export const MyFilesPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['files', page, category],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), per_page: '20' });
      if (category) params.append('category', category);
      const { data } = await apiClient.get(`/files?${params}`);
      return data;
    },
  });

  const deleteFile = async (id: string) => {
    if (!confirm('Delete this file?')) return;
    try {
      await apiClient.delete(`/files/${id}`);
      toast.success('File deleted');
      refetch();
    } catch {
      toast.error('Failed to delete file');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">My Files</h1>
        <div className="flex items-center gap-2">
          <select
            className="select text-sm py-2 pr-8 w-40 bg-white border-slate-200 text-slate-900 shadow-xs"
            value={category}
            onChange={e => setCategory(e.target.value)}
            id="file-category-filter"
          >
            <option value="">All Categories</option>
            <option value="pdf">PDF</option>
            <option value="image">Images</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
            <option value="ai">AI</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
        {isLoading ? (
          <div className="overflow-x-auto">
            <table className="data-table text-xs w-full">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-bold">
                  <th>Filename</th>
                  <th className="hidden md:table-cell">Type</th>
                  <th className="hidden sm:table-cell">Size</th>
                  <th>Status</th>
                  <th className="hidden sm:table-cell">Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...Array(5)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-slate-200 rounded-lg"></div>
                        <div className="flex flex-col gap-1">
                          <div className="w-32 h-3 bg-slate-200 rounded"></div>
                          <div className="w-16 h-2 bg-slate-100 rounded"></div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell py-3 px-4">
                      <div className="w-12 h-3 bg-slate-200 rounded"></div>
                    </td>
                    <td className="hidden sm:table-cell py-3 px-4">
                      <div className="w-10 h-3 bg-slate-200 rounded"></div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="w-16 h-5 bg-slate-200 rounded-full"></div>
                    </td>
                    <td className="hidden sm:table-cell py-3 px-4">
                      <div className="w-20 h-3 bg-slate-200 rounded"></div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex gap-1">
                        <div className="w-6 h-6 bg-slate-200 rounded"></div>
                        <div className="w-6 h-6 bg-slate-200 rounded"></div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : data?.items?.length ? (
          <>
            <div className="overflow-x-auto">
            <table className="data-table text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-bold">
                  <th>Filename</th>
                  <th className="hidden md:table-cell">Type</th>
                  <th className="hidden sm:table-cell">Size</th>
                  <th>Status</th>
                  <th className="hidden sm:table-cell">Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((file: FileRecord) => (
                  <tr key={file.id} className="hover:bg-slate-50/80 transition-colors">
                    <td>
                      <div className="flex items-center gap-2">
                        <FileTypeIcon mime={file.mime_type} />
                        <div>
                          <p className="text-slate-900 text-xs font-semibold truncate max-w-[180px]">{file.filename}</p>
                          {file.is_output && <span className="text-brand-600 font-bold text-[10px]">Output</span>}
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell">
                      <span className="text-xs text-slate-600 font-mono font-medium">{file.mime_type.split('/')[1]?.toUpperCase()}</span>
                    </td>
                    <td className="hidden sm:table-cell">
                      <span className="text-xs text-slate-600 font-medium">{formatSize(file.size)}</span>
                    </td>
                    <td><StatusBadge status={file.status} /></td>
                    <td className="hidden sm:table-cell">
                      <span className="text-xs text-slate-500 font-medium">
                        {formatDistanceToNow(new Date(file.created_at), { addSuffix: true })}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        {file.download_url && (
                          <a
                            href={getDownloadUrlWithToken(file.download_url, file.filename)}
                            download={file.filename}
                            className="p-1.5 text-slate-500 hover:text-brand-600 transition-colors rounded-lg hover:bg-slate-100"
                            id={`dl-${file.id}`}
                            title={`Download ${file.filename}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          onClick={() => deleteFile(file.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 transition-colors rounded-lg hover:bg-red-50"
                          id={`del-${file.id}`}
                          title="Delete file"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>{/* end overflow-x-auto */}

            {/* Pagination */}
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600 font-medium">
              <span>{data.total} total files</span>
              <div className="flex gap-2 items-center">
                <button
                  disabled={page === 1}
                  onClick={() => setPage(p => p - 1)}
                  className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-30"
                >
                  ← Prev
                </button>
                <span className="py-1 px-2 text-slate-900 font-bold text-xs">Page {page}</span>
                <button
                  disabled={data.items.length < 20}
                  onClick={() => setPage(p => p + 1)}
                  className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-30"
                >
                  Next →
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="py-16 text-center text-slate-500">
            <Files className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium text-slate-600">No files found</p>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Helper Components ────────────────────────────────────────────────────────

const FileTypeIcon: React.FC<{ mime: string }> = ({ mime }) => {
  const icons: Record<string, { icon: JSX.Element; bg: string }> = {
    'application/pdf': { icon: <FileText className="w-3.5 h-3.5" />, bg: 'bg-red-500/20 text-red-400' },
    'image/': { icon: <Image className="w-3.5 h-3.5" />, bg: 'bg-violet-500/20 text-violet-400' },
    'audio/': { icon: <Music className="w-3.5 h-3.5" />, bg: 'bg-emerald-500/20 text-emerald-400' },
    'video/': { icon: <Video className="w-3.5 h-3.5" />, bg: 'bg-blue-500/20 text-blue-400' },
  };
  const match = Object.entries(icons).find(([k]) => mime.startsWith(k));
  const { icon, bg } = match?.[1] ?? { icon: <FileText className="w-3.5 h-3.5" />, bg: 'bg-slate-500/20 text-slate-400' };
  return <div className={`w-6 h-6 rounded flex items-center justify-center flex-shrink-0 ${bg}`}>{icon}</div>;
};

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, string> = {
    completed: 'badge-success', failed: 'badge-error',
    processing: 'badge-warn', uploaded: 'badge-info', pending: 'badge-pending',
  };
  return <span className={`badge text-xs ${map[status] || 'badge-pending'}`}>{status}</span>;
};

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};
