import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Download,
  ExternalLink,
  FileText,
  Filter,
  FolderClock,
  HardDrive,
  RefreshCw,
  Search,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';
import { downloadFile, openFile } from '@/utils/downloadHelper';
import { formatBytes, Loading, Table } from './AdminCommon';

export interface AdminUploadHistoryItem {
  id: string;
  user_id: string;
  user_name: string;
  username: string;
  user_email: string;
  user_plan: string;
  is_active: boolean;
  is_guest: boolean;
  filename: string;
  tool_type: string;
  category: string;
  record_kind: 'input' | 'output' | 'social' | 'ai' | 'job';
  source: string;
  file_size: number;
  mime_type: string;
  status: string;
  download_url?: string | null;
  file_exists?: boolean;
  subtitle?: string | null;
  created_at: string;
}

export interface AdminAllUploadsResponse {
  summary: {
    total_records: number;
    input_uploads: number;
    output_files: number;
    social_downloads: number;
    ai_runs: number;
    total_storage_bytes: number;
    unique_users: number;
    unique_tools: number;
  };
  categories: { category: string; count: number; total_bytes: number }[];
  tools: { tool_type: string; category: string; count: number; total_bytes: number }[];
  total: number;
  page: number;
  per_page: number;
  items: AdminUploadHistoryItem[];
}

export interface AdminUploadUserSummary {
  id: string;
  username: string;
  full_name?: string | null;
  email: string;
  plan: string;
  is_active: boolean;
  is_guest: boolean;
  storage_used_bytes: number;
  ai_requests_used: number;
  conversions_used: number;
  total_records: number;
  input_uploads: number;
  output_files: number;
  social_downloads: number;
  ai_runs: number;
  jobs_count: number;
  total_bytes: number;
  tools_used: { tool_type: string; count: number }[];
  last_activity_at?: string | null;
}

export interface AdminIndividualHistoryResponse {
  user: {
    id: string;
    user_id: string;
    user_name: string;
    username: string;
    user_email: string;
    full_name?: string | null;
    user_plan: string;
    is_active: boolean;
    is_guest: boolean;
    storage_used_bytes: number;
    ai_requests_used: number;
    conversions_used: number;
    created_at?: string | null;
    last_login_at?: string | null;
  };
  stats: {
    total_records: number;
    input_uploads: number;
    output_files: number;
    social_downloads: number;
    ai_runs: number;
    jobs_count: number;
    total_storage_bytes: number;
    unique_tools: number;
  };
  category_breakdown: { category: string; count: number; total_bytes: number }[];
  tool_breakdown: { tool_type: string; category: string; count: number; total_bytes: number }[];
  total: number;
  page: number;
  per_page: number;
  items: AdminUploadHistoryItem[];
}

const KIND_STYLES: Record<string, { label: string; className: string }> = {
  input: {
    label: 'Upload',
    className: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  },
  output: {
    label: 'Output',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  social: {
    label: 'Social',
    className: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-800',
  },
  ai: {
    label: 'AI Run',
    className: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
  },
  job: {
    label: 'Job',
    className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
};

const CATEGORY_STYLES: Record<string, string> = {
  pdf: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  image: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300',
  ai: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
  social: 'bg-pink-50 text-pink-700 dark:bg-pink-950/50 dark:text-pink-300',
  audio: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
  video: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  document: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

function stripToolCreditSuffix(toolType: string): string {
  return (toolType || 'upload').replace(/:\s*\d+\s*cr(?:edits?)?$/i, '').trim();
}

function humanizeToolLabel(toolType: string): string {
  const cleaned = stripToolCreditSuffix(toolType || 'upload') || 'upload';
  return cleaned
    .replace(/[:._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateCompact(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS_BADGE_STYLES: Record<string, { dot: string; badge: string }> = {
  completed: {
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70',
  },
  uploaded: {
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  processing: {
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  pending: {
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  failed: {
    dot: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  },
};

function KindBadge({ kind }: { kind: string }) {
  const cfg = KIND_STYLES[kind] || KIND_STYLES.input;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}

function TypeStatusBadges({ kind, status }: { kind: string; status: string }) {
  const normStatus = (status || 'completed').toLowerCase();
  const statusCfg = STATUS_BADGE_STYLES[normStatus] || STATUS_BADGE_STYLES.uploaded;
  return (
    <div className="inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
      <KindBadge kind={kind} />
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border whitespace-nowrap shrink-0 ${statusCfg.badge}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusCfg.dot}`} />
        <span>{status}</span>
      </span>
    </div>
  );
}

function CategoryPill({ category }: { category: string }) {
  const key = (category || 'document').toLowerCase();
  const cls = CATEGORY_STYLES[key] || CATEGORY_STYLES.document;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${cls}`}>
      {key}
    </span>
  );
}

function FileActionButtons({ item }: { item: AdminUploadHistoryItem }) {
  if (!item.download_url) {
    return <span className="text-[11px] text-slate-400 dark:text-slate-500">Metadata only</span>;
  }

  const isUnavailable = item.file_exists === false;

  return (
    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
      <button
        type="button"
        onClick={() => {
          if (isUnavailable) {
            toast.error('This file is no longer available in storage.');
            return;
          }
          openFile(item.download_url!, item.filename);
        }}
        title={isUnavailable ? 'File expired or removed from storage' : `Open ${item.filename} in browser`}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-[11px] transition-colors cursor-pointer ${
          isUnavailable
            ? 'bg-slate-100 text-slate-400 dark:bg-slate-800/70 dark:text-slate-500 border border-slate-200/70 dark:border-slate-700/60'
            : 'bg-brand-50 hover:bg-brand-100 dark:bg-brand-950/60 dark:hover:bg-brand-900/60 text-brand-700 dark:text-brand-300 border border-brand-200/80 dark:border-brand-800/70'
        }`}
      >
        <ExternalLink className="w-3 h-3 shrink-0" />
        <span>Open</span>
      </button>
      <button
        type="button"
        onClick={() => {
          if (isUnavailable) {
            toast.error('This file is no longer available in storage.');
            return;
          }
          downloadFile(item.download_url!, item.filename);
        }}
        title={isUnavailable ? 'File expired or removed from storage' : `Download ${item.filename}`}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-[11px] transition-colors cursor-pointer ${
          isUnavailable
            ? 'bg-slate-100 text-slate-400 dark:bg-slate-800/70 dark:text-slate-500 border border-slate-200/70 dark:border-slate-700/60'
            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700'
        }`}
      >
        <Download className="w-3 h-3 shrink-0" />
        <span>Download</span>
      </button>
    </div>
  );
}

function PaginationBar({
  page,
  total,
  perPage,
  onPageChange,
}: {
  page: number;
  total: number;
  perPage: number;
  onPageChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  if (total <= perPage && page === 1) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-600 dark:text-slate-400">
      <span>
        Page <strong className="text-slate-900 dark:text-white">{page}</strong> of{' '}
        <strong className="text-slate-900 dark:text-white">{totalPages}</strong> ({total} total)
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export interface AdminUploadHistoryViewProps {
  initialUserId?: string | null;
  onClearInitialUser?: () => void;
}

export function AdminUploadHistoryView({
  initialUserId = null,
  onClearInitialUser,
}: AdminUploadHistoryViewProps) {
  const [subTab, setSubTab] = useState<'all' | 'individual'>(initialUserId ? 'individual' : 'all');
  const [selectedUserId, setSelectedUserId] = useState<string>(initialUserId || '');

  // All-tools filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [toolFilter, setToolFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState<'all' | 'input' | 'output' | 'social' | 'ai'>('all');
  const [allPage, setAllPage] = useState(1);

  // Individual directory & timeline filters
  const [userSearch, setUserSearch] = useState('');
  const [userPlanFilter, setUserPlanFilter] = useState('all');
  const [indSearch, setIndSearch] = useState('');
  const [indKindFilter, setIndKindFilter] = useState<'all' | 'input' | 'output' | 'social' | 'ai' | 'job'>('all');
  const [indToolFilter, setIndToolFilter] = useState('all');
  const [indPage, setIndPage] = useState(1);

  const perPage = 20;

  useEffect(() => {
    if (initialUserId) {
      setSelectedUserId(initialUserId);
      setSubTab('individual');
      setIndPage(1);
    }
  }, [initialUserId]);

  // Query 1: Global All-Tools Upload History
  const allHistoryQuery = useQuery<AdminAllUploadsResponse>({
    queryKey: ['admin', 'uploads', 'history', search, categoryFilter, toolFilter, kindFilter, allPage],
    queryFn: async () => {
      const res = await apiClient.get('/admin/uploads/history', {
        params: {
          search: search.trim() || undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          tool_type: toolFilter !== 'all' ? toolFilter : undefined,
          record_kind: kindFilter,
          page: allPage,
          per_page: perPage,
        },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
    refetchInterval: 10000,
  });

  // Query 2: Individual Users Summary List
  const usersListQuery = useQuery<{ total: number; items: AdminUploadUserSummary[] }>({
    queryKey: ['admin', 'uploads', 'users', userSearch, userPlanFilter],
    queryFn: async () => {
      const res = await apiClient.get('/admin/uploads/users', {
        params: {
          search: userSearch.trim() || undefined,
          plan: userPlanFilter !== 'all' ? userPlanFilter : undefined,
          page: 1,
          per_page: 50,
        },
      });
      return res.data;
    },
    enabled: subTab === 'individual',
    placeholderData: (prev) => prev,
    refetchInterval: 15000,
  });

  const userRows = usersListQuery.data?.items || [];
  useEffect(() => {
    if (subTab === 'individual' && !selectedUserId && userRows.length > 0) {
      setSelectedUserId(userRows[0].id);
    }
  }, [subTab, selectedUserId, userRows]);

  // Query 3: Selected Individual History Timeline
  const individualQuery = useQuery<AdminIndividualHistoryResponse>({
    queryKey: ['admin', 'uploads', 'user-detail', selectedUserId, indSearch, indKindFilter, indToolFilter, indPage],
    queryFn: async () => {
      const res = await apiClient.get(`/admin/uploads/users/${encodeURIComponent(selectedUserId)}`, {
        params: {
          search: indSearch.trim() || undefined,
          record_kind: indKindFilter,
          tool_type: indToolFilter !== 'all' ? indToolFilter : undefined,
          page: indPage,
          per_page: perPage,
        },
      });
      return res.data;
    },
    enabled: subTab === 'individual' && Boolean(selectedUserId),
    placeholderData: (prev) => prev,
    refetchInterval: 10000,
  });

  const handleInspectUser = (uid: string) => {
    setSelectedUserId(uid);
    setIndToolFilter('all');
    setIndKindFilter('all');
    setIndSearch('');
    setIndPage(1);
    setSubTab('individual');
  };

  const handleRefreshAll = () => {
    void allHistoryQuery.refetch();
    if (subTab === 'individual') {
      void usersListQuery.refetch();
      if (selectedUserId) void individualQuery.refetch();
    }
  };

  if (allHistoryQuery.isLoading && !allHistoryQuery.data) {
    return <Loading />;
  }

  const summary = allHistoryQuery.data?.summary;
  const globalItems = allHistoryQuery.data?.items || [];
  const categories = allHistoryQuery.data?.categories || [];
  const tools = allHistoryQuery.data?.tools || [];
  const isFetchingAny =
    allHistoryQuery.isFetching || usersListQuery.isFetching || individualQuery.isFetching;

  const hasGlobalFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'all' ||
    toolFilter !== 'all' ||
    kindFilter !== 'all';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderClock className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <span>Upload &amp; Tool History</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Monitor uploads, converted outputs, social downloads, and AI runs across all tools or drill down into individual user history.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefreshAll}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetchingAny ? 'animate-spin' : ''}`} />
          <span>Refresh History</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>All Tool Uploads</span>
            <FileText className="w-4 h-4 text-blue-500 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {(summary?.total_records ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {summary?.input_uploads ?? 0} inputs · {summary?.output_files ?? 0} outputs
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Storage Footprint</span>
            <HardDrive className="w-4 h-4 text-emerald-500 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {formatBytes(summary?.total_storage_bytes ?? 0)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Across {summary?.unique_tools ?? 0} distinct tools
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Active Uploaders</span>
            <Users className="w-4 h-4 text-indigo-500 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {summary?.unique_users ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Registered accounts &amp; guests
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>AI &amp; Social Runs</span>
            <FolderClock className="w-4 h-4 text-purple-500 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {(summary?.ai_runs ?? 0) + (summary?.social_downloads ?? 0)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {summary?.ai_runs ?? 0} AI · {summary?.social_downloads ?? 0} social
          </p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setSubTab('all');
              onClearInitialUser?.();
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              subTab === 'all'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <FolderClock className="w-3.5 h-3.5" />
            <span>All Tools Upload History ({summary?.total_records ?? 0})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('individual')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              subTab === 'individual'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>Individual History</span>
          </button>
        </div>
      </div>

      {/* TAB 1: All Tools Upload History */}
      {subTab === 'all' && (
        <div className="space-y-4">
          {/* Category Filter Chips */}
          {categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setAllPage(1);
                }}
                className={`px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                }`}
              >
                All Categories ({summary?.total_records ?? 0})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat.category);
                    setAllPage(1);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-bold uppercase border transition cursor-pointer ${
                    categoryFilter === cat.category
                      ? 'bg-brand-600 text-white border-brand-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat.category} ({cat.count})
                </button>
              ))}
            </div>
          )}

          {/* Search & Filters */}
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="relative w-full lg:flex-1 lg:min-w-[220px] min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search upload history"
                placeholder="Search by filename, tool, user email or name..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setAllPage(1);
                }}
                className="w-full min-h-[40px] h-[40px] pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-brand-500 font-medium"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block shrink-0" />
              <select
                aria-label="Filter by record type"
                value={kindFilter}
                onChange={(e) => {
                  setKindFilter(e.target.value as 'all' | 'input' | 'output' | 'social' | 'ai');
                  setAllPage(1);
                }}
                className="w-full sm:!w-auto sm:min-w-[160px] shrink-0 !min-h-[40px] h-[40px] pl-3 pr-9 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Record Types</option>
                <option value="input">Input Uploads</option>
                <option value="output">Processed Outputs</option>
                <option value="social">Social Downloads</option>
                <option value="ai">AI Runs</option>
              </select>

              <select
                aria-label="Filter by tool"
                value={toolFilter}
                onChange={(e) => {
                  setToolFilter(e.target.value);
                  setAllPage(1);
                }}
                className="w-full sm:!w-auto sm:max-w-[200px] shrink-0 !min-h-[40px] h-[40px] pl-3 pr-9 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Tools ({tools.length})</option>
                {tools.map((t) => (
                  <option key={t.tool_type} value={t.tool_type}>
                    {humanizeToolLabel(t.tool_type)} ({t.count})
                  </option>
                ))}
              </select>

              {hasGlobalFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('all');
                    setToolFilter('all');
                    setKindFilter('all');
                    setAllPage(1);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          {globalItems.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
              <FolderClock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No tool upload history matches these filters</p>
              <p className="text-xs text-slate-500 mt-1">Uploads and tool runs will appear here automatically as users process files.</p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="md:hidden space-y-2.5">
                {globalItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-3.5 shadow-2xs space-y-2.5 overflow-hidden"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{item.filename}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.user_name} {item.user_email ? `· ${item.user_email}` : ''}
                        </p>
                      </div>
                      <KindBadge kind={item.record_kind} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px]">
                      <CategoryPill category={item.category} />
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold whitespace-nowrap">
                        {humanizeToolLabel(item.tool_type)}
                      </span>
                      <span className="font-mono text-slate-500 whitespace-nowrap">
                        {item.file_size > 0 ? formatBytes(item.file_size) : '—'}
                      </span>
                      <span className="text-slate-400 ml-auto whitespace-nowrap">{formatDateCompact(item.created_at)}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleInspectUser(item.user_id)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <UserIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>View Individual History</span>
                      </button>
                      <div className="ml-auto shrink-0">
                        <FileActionButtons item={item} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop & Tablet Table (>= md) */}
              <div className="hidden md:block">
                <Table compact headers={['User', 'File / Item', 'Tool & Category', 'Type & Status', 'Size', 'Date', 'Actions']}>
                  {globalItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-2 lg:px-2.5 py-2.5 max-w-[155px]">
                        <button
                          type="button"
                          onClick={() => handleInspectUser(item.user_id)}
                          className="text-left group cursor-pointer max-w-full"
                          title="Inspect individual user history"
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-brand-600 transition-colors truncate">
                            {item.user_name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.is_guest ? 'Guest Session' : item.user_email || item.user_id.slice(0, 10)}
                          </p>
                        </button>
                      </td>
                      <td className="px-2 lg:px-2.5 py-2.5 max-w-[165px]">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate" title={item.filename}>
                          {item.filename}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">{item.mime_type}</p>
                      </td>
                      <td className="px-2 lg:px-2.5 py-2.5 whitespace-nowrap">
                        <div className="inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
                          <CategoryPill category={item.category} />
                          <span
                            className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[130px]"
                            title={humanizeToolLabel(item.tool_type)}
                          >
                            {humanizeToolLabel(item.tool_type)}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 lg:px-2.5 py-2.5 whitespace-nowrap">
                        <TypeStatusBadges kind={item.record_kind} status={item.status} />
                      </td>
                      <td className="px-2 lg:px-2.5 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.file_size > 0 ? formatBytes(item.file_size) : '—'}
                      </td>
                      <td className="px-2 lg:px-2.5 py-2.5 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateCompact(item.created_at)}
                      </td>
                      <td className="px-2 lg:px-2.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            onClick={() => handleInspectUser(item.user_id)}
                            className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px] transition-colors cursor-pointer"
                          >
                            History
                          </button>
                          <FileActionButtons item={item} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </Table>
              </div>

              <PaginationBar
                page={allPage}
                total={allHistoryQuery.data?.total || 0}
                perPage={perPage}
                onPageChange={setAllPage}
              />
            </>
          )}
        </div>
      )}

      {/* TAB 2: Individual History */}
      {subTab === 'individual' && (
        <div className="grid grid-cols-1 xl:grid-cols-[270px_minmax(0,1fr)] 2xl:grid-cols-[300px_minmax(0,1fr)] gap-4 items-stretch">
          {/* Left Panel: User Directory Picker */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-4 flex flex-col gap-3 xl:h-full">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-500" />
                <span>Individuals ({usersListQuery.data?.total ?? userRows.length})</span>
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center xl:flex-col xl:items-stretch gap-2 shrink-0">
              <div className="relative w-full sm:flex-1 sm:min-w-[160px] xl:flex-none xl:w-full min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search individual users"
                  placeholder="Search user name or email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full min-h-[38px] h-[38px] pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                />
              </div>

              <select
                aria-label="Filter users by plan"
                value={userPlanFilter}
                onChange={(e) => setUserPlanFilter(e.target.value)}
                className="w-full sm:!w-36 xl:!w-full shrink-0 !min-h-[38px] h-[38px] pl-3 pr-9 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Plans</option>
                <option value="free">Free</option>
                <option value="student">Student</option>
                <option value="pro">Pro</option>
                <option value="business">Business</option>
                <option value="enterprise">Enterprise</option>
                <option value="guest">Guest Sessions</option>
              </select>
            </div>

            <div className="relative xl:flex-1 xl:min-h-[520px]">
              <div className="space-y-2 max-h-[420px] xl:max-h-none xl:absolute xl:inset-0 overflow-y-auto pr-1">
              {usersListQuery.isLoading ? (
                <p className="text-xs text-slate-400 py-6 text-center">Loading users...</p>
              ) : userRows.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No matching users found</p>
              ) : (
                userRows.map((u) => {
                  const isSelected = selectedUserId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleInspectUser(u.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-brand-50/70 dark:bg-brand-950/40 border-brand-300 dark:border-brand-700 shadow-2xs'
                          : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {u.full_name || u.username}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {u.email || u.id}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 shrink-0">
                          {u.plan}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <span>
                          <strong>{u.total_records}</strong> items · {formatBytes(u.total_bytes || u.storage_used_bytes)}
                        </span>
                        <span className="text-slate-400 truncate">
                          {formatDateCompact(u.last_activity_at)}
                        </span>
                      </div>

                      {u.tools_used.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {u.tools_used.slice(0, 3).map((t) => (
                            <span
                              key={t.tool_type}
                              className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                            >
                              {humanizeToolLabel(t.tool_type)} ({t.count})
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
              </div>
            </div>
          </div>

          {/* Right Panel: Selected Individual History & Breakdown */}
          <div className="space-y-4 min-w-0 w-full">
            {!selectedUserId ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
                <UserIcon className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Select an individual user to view their history</p>
              </div>
            ) : individualQuery.isLoading && !individualQuery.data ? (
              <Loading />
            ) : individualQuery.data ? (
              <>
                {/* Individual Profile Banner */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                          {individualQuery.data.user.full_name || individualQuery.data.user.user_name}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
                          {individualQuery.data.user.user_plan}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                            individualQuery.data.user.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                              : 'bg-rose-50 text-rose-700 border border-rose-200/70'
                          }`}
                        >
                          {individualQuery.data.user.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                        @{individualQuery.data.user.username} · {individualQuery.data.user.user_email || individualQuery.data.user.id}
                      </p>
                    </div>
                    <div className="text-left sm:text-right text-xs text-slate-500 dark:text-slate-400 shrink-0 space-y-0.5">
                      <p className="whitespace-nowrap">Last activity: <strong className="text-slate-800 dark:text-slate-200">{formatDateCompact(individualQuery.data.user.last_login_at)}</strong></p>
                      <p className="whitespace-nowrap">ID: <span className="font-mono text-slate-600 dark:text-slate-300">{individualQuery.data.user.id.slice(0, 12)}</span></p>
                    </div>
                  </div>

                  {/* Individual Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-2.5 text-center">
                    {[
                      { label: 'Total Items', value: individualQuery.data.stats.total_records },
                      { label: 'Uploads', value: individualQuery.data.stats.input_uploads },
                      { label: 'Outputs', value: individualQuery.data.stats.output_files },
                      { label: 'Jobs', value: individualQuery.data.stats.jobs_count },
                      { label: 'Social / AI', value: `${individualQuery.data.stats.social_downloads} / ${individualQuery.data.stats.ai_runs}` },
                      { label: 'Total Data', value: formatBytes(individualQuery.data.stats.total_storage_bytes) },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 px-3 py-2.5 min-w-0"
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 whitespace-nowrap">{stat.label}</p>
                        <p className="text-sm font-black tabular-nums text-slate-900 dark:text-white mt-0.5 whitespace-nowrap">{stat.value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Per-Tool Breakdown Pills */}
                  {individualQuery.data.tool_breakdown.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Tools Used by Individual (click to filter)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIndToolFilter('all');
                            setIndPage(1);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                            indToolFilter === 'all'
                              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          All Tools
                        </button>
                        {individualQuery.data.tool_breakdown.map((t) => (
                          <button
                            key={t.tool_type}
                            type="button"
                            onClick={() => {
                              setIndToolFilter(t.tool_type);
                              setIndPage(1);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                              indToolFilter === t.tool_type
                                ? 'bg-brand-600 text-white border-brand-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {humanizeToolLabel(t.tool_type)} ({t.count})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Individual Timeline Filters */}
                <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                  <div className="relative w-full sm:flex-1 sm:min-w-[180px] min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      aria-label="Search selected user history"
                      placeholder="Filter this user's uploads, jobs, or outputs..."
                      value={indSearch}
                      onChange={(e) => {
                        setIndSearch(e.target.value);
                        setIndPage(1);
                      }}
                      className="w-full min-h-[38px] h-[38px] pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                    />
                  </div>
                  <select
                    aria-label="Filter individual record type"
                    value={indKindFilter}
                    onChange={(e) => {
                      setIndKindFilter(e.target.value as 'all' | 'input' | 'output' | 'social' | 'ai' | 'job');
                      setIndPage(1);
                    }}
                    className="w-full sm:!w-auto sm:min-w-[170px] shrink-0 !min-h-[38px] h-[38px] pl-3 pr-9 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <option value="all">All Activity Types</option>
                    <option value="input">Input Uploads</option>
                    <option value="output">Processed Outputs</option>
                    <option value="job">Processing Jobs</option>
                    <option value="social">Social Downloads</option>
                    <option value="ai">AI Runs</option>
                  </select>
                </div>

                {individualQuery.data.items.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center">
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No uploads or tool activity found for this user</p>
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards (< md) */}
                    <div className="md:hidden space-y-2.5">
                      {individualQuery.data.items.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-3.5 shadow-2xs space-y-2 overflow-hidden"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.filename}</p>
                              {item.subtitle && (
                                <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                              )}
                            </div>
                            <KindBadge kind={item.record_kind} />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5">
                              <CategoryPill category={item.category} />
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {humanizeToolLabel(item.tool_type)}
                              </span>
                            </div>
                            <span className="font-mono text-slate-500 whitespace-nowrap">
                              {item.file_size > 0 ? formatBytes(item.file_size) : '—'} · {formatDateCompact(item.created_at)}
                            </span>
                          </div>
                          {item.download_url && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-1.5">
                              <FileActionButtons item={item} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Desktop/Tablet Table (>= md) */}
                    <div className="hidden md:block">
                      <Table compact headers={['File / Event', 'Tool & Category', 'Type & Status', 'Size', 'Date', 'Actions']}>
                        {individualQuery.data.items.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                            <td className="px-2 lg:px-2.5 py-2.5 max-w-[150px]">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate" title={item.filename}>
                                {item.filename}
                              </p>
                              {item.subtitle && (
                                <p className="text-[11px] text-slate-400 truncate" title={item.subtitle}>
                                  {item.subtitle}
                                </p>
                              )}
                            </td>
                            <td className="px-2 lg:px-2.5 py-2.5 whitespace-nowrap">
                              <div className="inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
                                <CategoryPill category={item.category} />
                                <span
                                  className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[130px]"
                                  title={humanizeToolLabel(item.tool_type)}
                                >
                                  {humanizeToolLabel(item.tool_type)}
                                </span>
                              </div>
                            </td>
                            <td className="px-2 lg:px-2.5 py-2.5 whitespace-nowrap">
                              <TypeStatusBadges kind={item.record_kind} status={item.status} />
                            </td>
                            <td className="px-2 lg:px-2.5 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {item.file_size > 0 ? formatBytes(item.file_size) : '—'}
                            </td>
                            <td className="px-2 lg:px-2.5 py-2.5 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatDateCompact(item.created_at)}
                            </td>
                            <td className="px-2 lg:px-2.5 py-2.5 text-right whitespace-nowrap">
                              <FileActionButtons item={item} />
                            </td>
                          </tr>
                        ))}
                      </Table>
                    </div>

                    <PaginationBar
                      page={indPage}
                      total={individualQuery.data.total || 0}
                      perPage={perPage}
                      onPageChange={setIndPage}
                    />
                  </>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminUploadHistoryView;
