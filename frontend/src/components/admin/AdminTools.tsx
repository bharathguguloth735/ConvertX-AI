import { useState, useMemo, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, ShieldCheck, Zap, GraduationCap, Building2, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Loading, Table } from './AdminCommon';
import { useMaintenanceStore } from '@/store/maintenanceStore';

export interface ToolItem {
  id: string;
  name: string;
  category: string;
  enabled: boolean;
  min_plan: string;
  maintenance_mode: boolean;
  description?: string;
}

export type PlanFilterType = 'all' | 'free' | 'student' | 'paid' | 'enterprise';

export function ToolsView() {
  const queryClient = useQueryClient();
  const globalMaintenanceMode = useMaintenanceStore((s) => s.maintenanceMode);
  const maintenanceToolsMap = useMaintenanceStore((s) => s.tools);
  const fetchMaintenanceStatus = useMaintenanceStore((s) => s.fetchMaintenanceStatus);

  useEffect(() => {
    void fetchMaintenanceStatus();
  }, [fetchMaintenanceStatus]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState<PlanFilterType>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data, isLoading } = useQuery<{ items: ToolItem[]; total: number }>({
    queryKey: ['admin', 'tools'],
    queryFn: async () => (await apiClient.get('/admin/tools')).data,
    refetchInterval: 5000,
  });

  const DEPRECATED_TOOL_IDS = useMemo(() => new Set(['pdf-sign', 'pdf-redact', 'pdf-forms']), []);
  const tools = useMemo(
    () => (data?.items || []).filter((t) => !DEPRECATED_TOOL_IDS.has(t.id)),
    [data?.items, DEPRECATED_TOOL_IDS]
  );

  // Single tool update mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<ToolItem> }) =>
      apiClient.patch(`/admin/tools/${id}`, updates),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tools'] });
      useMaintenanceStore.getState().fetchMaintenanceStatus();
      if (variables.updates.min_plan) {
        toast.success(`Updated tool requirement to ${variables.updates.min_plan.toUpperCase()}`);
      } else {
        toast.success('Tool configuration updated');
      }
    },
    onError: () => toast.error('Failed to update tool configuration'),
  });

  // Batch tools update mutation
  const batchMutation = useMutation({
    mutationFn: async ({ toolIds, updates }: { toolIds: string[]; updates: Partial<ToolItem> }) => {
      return apiClient.patch('/admin/tools/batch', {
        tool_ids: toolIds,
        min_plan: updates.min_plan,
        enabled: updates.enabled,
        maintenance_mode: updates.maintenance_mode,
      });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tools'] });
      useMaintenanceStore.getState().fetchMaintenanceStatus();
      setSelectedIds([]);
      const count = variables.toolIds.length;
      if (variables.updates.min_plan) {
        toast.success(`Successfully set ${count} tools to ${variables.updates.min_plan.toUpperCase()} plan`);
      } else if (variables.updates.enabled !== undefined) {
        toast.success(`${count} tools ${variables.updates.enabled ? 'activated' : 'disabled'}`);
      } else if (variables.updates.maintenance_mode !== undefined) {
        toast.success(
          variables.updates.maintenance_mode
            ? `Enabled maintenance mode on ${count} tools`
            : `Cleared maintenance mode on ${count} tools`
        );
      } else {
        toast.success(`Batch updated ${count} tools`);
      }
    },
    onError: () => toast.error('Batch update failed'),
  });

  // Plan counts for filter badges
  const planCounts = useMemo(() => {
    return {
      all: tools.length,
      free: tools.filter((t) => (t.min_plan || 'free').toLowerCase() === 'free').length,
      student: tools.filter((t) => (t.min_plan || '').toLowerCase() === 'student').length,
      paid: tools.filter((t) => {
        const p = (t.min_plan || '').toLowerCase();
        return p === 'pro' || p === 'paid' || p === 'business';
      }).length,
      enterprise: tools.filter((t) => (t.min_plan || '').toLowerCase() === 'enterprise').length,
    };
  }, [tools]);

  // Filtered tools by search, category, and preferred plan filter
  const filteredTools = useMemo(() => {
    return tools.filter((tool) => {
      const matchSearch =
        tool.name.toLowerCase().includes(search.toLowerCase()) ||
        tool.id.toLowerCase().includes(search.toLowerCase());
      const matchCategory = categoryFilter === 'all' || tool.category === categoryFilter;

      let matchPlan = true;
      const toolPlan = (tool.min_plan || 'free').toLowerCase();
      if (planFilter === 'free') {
        matchPlan = toolPlan === 'free';
      } else if (planFilter === 'student') {
        matchPlan = toolPlan === 'student';
      } else if (planFilter === 'paid') {
        matchPlan = toolPlan === 'pro' || toolPlan === 'paid' || toolPlan === 'business';
      } else if (planFilter === 'enterprise') {
        matchPlan = toolPlan === 'enterprise';
      }

      return matchSearch && matchCategory && matchPlan;
    });
  }, [tools, search, categoryFilter, planFilter]);

  // Categories list
  const categories = useMemo(() => {
    return Array.from(new Set(tools.map((t) => t.category) || []));
  }, [tools]);

  // Selection handlers
  const handleSelectAll = () => {
    if (selectedIds.length === filteredTools.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTools.map((t) => t.id));
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const isAllSelected = filteredTools.length > 0 && selectedIds.length === filteredTools.length;
  const isIndeterminate = selectedIds.length > 0 && selectedIds.length < filteredTools.length;

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-6">
      {/* ─── Top Filter Controls (Search + Category Pills) ────────────────────────── */}
      <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
        {/* Search Input */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search tools by name or id..."
            className="input w-full !pl-10 text-xs shadow-2xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Category Pills */}
        <div className="flex gap-1.5 w-full lg:w-auto overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            All Categories
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategoryFilter(c)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 cursor-pointer ${
                categoryFilter === c
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* ─── Plan Filter Tabs (Choose Preferred Option: Free, Paid, Student) ─────── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Filter by Required Plan:
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {/* All Plans */}
          <button
            type="button"
            onClick={() => setPlanFilter('all')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              planFilter === 'all'
                ? 'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <span>All Plans</span>
            <span className="px-1.5 py-0.2 rounded-md text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
              {planCounts.all}
            </span>
          </button>

          {/* Free Only */}
          <button
            type="button"
            onClick={() => setPlanFilter('free')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              planFilter === 'free'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Free Only</span>
            <span className="px-1.5 py-0.2 rounded-md text-[10px] bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
              {planCounts.free}
            </span>
          </button>

          {/* Paid / Pro Only */}
          <button
            type="button"
            onClick={() => setPlanFilter('paid')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              planFilter === 'paid'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Paid (Pro)</span>
            <span className="px-1.5 py-0.2 rounded-md text-[10px] bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
              {planCounts.paid}
            </span>
          </button>

          {/* Student Only */}
          <button
            type="button"
            onClick={() => setPlanFilter('student')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              planFilter === 'student'
                ? 'bg-purple-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-800 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-950/40'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Student Only</span>
            <span className="px-1.5 py-0.2 rounded-md text-[10px] bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200">
              {planCounts.student}
            </span>
          </button>

          {/* Enterprise Only */}
          <button
            type="button"
            onClick={() => setPlanFilter('enterprise')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              planFilter === 'enterprise'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Enterprise</span>
            <span className="px-1.5 py-0.2 rounded-md text-[10px] bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200">
              {planCounts.enterprise}
            </span>
          </button>
        </div>
      </div>

      {/* ─── Bulk Action Bar (Appears when tools are selected via checkboxes) ────── */}
      {selectedIds.length > 0 && (
        <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-3 animate-in fade-in sticky top-4 z-20">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center justify-center min-w-[1.75rem] h-7 px-2 rounded-full bg-brand-600 text-white text-xs font-black shadow-xs">
              {selectedIds.length}
            </span>
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
              {selectedIds.length} tool{selectedIds.length > 1 ? 's' : ''} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 underline cursor-pointer ml-1 whitespace-nowrap"
            >
              Deselect All
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mr-0.5 whitespace-nowrap">
                Apply Plan to Selected:
              </span>
              <button
                type="button"
                disabled={batchMutation.isPending}
                onClick={() => batchMutation.mutate({ toolIds: selectedIds, updates: { min_plan: 'free' } })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-2xs hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <span>Set Free</span>
              </button>
              <button
                type="button"
                disabled={batchMutation.isPending}
                onClick={() => batchMutation.mutate({ toolIds: selectedIds, updates: { min_plan: 'student' } })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold shadow-2xs hover:bg-purple-700 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <span>Set Student</span>
              </button>
              <button
                type="button"
                disabled={batchMutation.isPending}
                onClick={() => batchMutation.mutate({ toolIds: selectedIds, updates: { min_plan: 'pro' } })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold shadow-2xs hover:bg-amber-700 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <span>Set Paid (Pro)</span>
              </button>
              <button
                type="button"
                disabled={batchMutation.isPending}
                onClick={() => batchMutation.mutate({ toolIds: selectedIds, updates: { min_plan: 'enterprise' } })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-2xs hover:bg-indigo-700 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <span>Set Enterprise</span>
              </button>
            </div>

            <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Action group: Activate, Disable & Maintenance */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={batchMutation.isPending}
                onClick={() => batchMutation.mutate({ toolIds: selectedIds, updates: { enabled: true } })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <span>Activate</span>
              </button>
              <button
                type="button"
                disabled={batchMutation.isPending}
                onClick={() => batchMutation.mutate({ toolIds: selectedIds, updates: { enabled: false } })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <span>Disable</span>
              </button>
              <button
                type="button"
                disabled={batchMutation.isPending}
                onClick={() => batchMutation.mutate({ toolIds: selectedIds, updates: { maintenance_mode: false } })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <span>Clear Maint.</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Tools Table ─────────────────────────────────────────────────────────── */}
      <Table
        headers={[
          <div key="select-all" className="flex items-center gap-2">
            <input
              type="checkbox"
              aria-label="Select all displayed tools"
              checked={isAllSelected}
              ref={(el) => {
                if (el) el.indeterminate = isIndeterminate;
              }}
              onChange={handleSelectAll}
              className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
            />
            <span>Select</span>
          </div>,
          'Tool Name & ID',
          'Category',
          'Required Plan',
          'Status',
        ]}
      >
        {filteredTools.map((tool) => {
          const isSelected = selectedIds.includes(tool.id);
          const currentPlan = (tool.min_plan || 'free').toLowerCase();

          // Plan badge color helper
          const planSelectColor =
            currentPlan === 'free'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
              : currentPlan === 'student'
              ? 'bg-purple-50 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border-purple-300 dark:border-purple-700'
              : currentPlan === 'pro' || currentPlan === 'paid'
              ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
              : 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700';

          return (
            <tr
              key={tool.id}
              className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition-colors ${
                isSelected ? 'bg-brand-50/50 dark:bg-brand-950/30' : ''
              }`}
            >
              {/* Checkbox column */}
              <td className="px-4 py-3.5 w-12">
                <input
                  type="checkbox"
                  aria-label={`Select tool ${tool.name}`}
                  checked={isSelected}
                  onChange={() => handleToggleSelect(tool.id)}
                  className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                />
              </td>

              {/* Tool Name & ID */}
              <td className="px-4 py-3.5">
                <p className="text-slate-900 dark:text-white font-bold text-xs">{tool.name}</p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{tool.id}</p>
              </td>

              {/* Category */}
              <td className="px-4 py-3.5">
                <span className="badge badge-info text-[10px] uppercase font-bold">
                  {tool.category}
                </span>
              </td>

              {/* Required Plan Dropdown with single select option */}
              <td className="px-4 py-3.5 whitespace-nowrap">
                <div className="relative inline-block w-32">
                  <select
                    aria-label={`Required Plan for ${tool.name}`}
                    value={tool.min_plan || 'free'}
                    disabled={updateMutation.isPending}
                    onChange={(e) =>
                      updateMutation.mutate({ id: tool.id, updates: { min_plan: e.target.value } })
                    }
                    className={`border rounded-xl text-xs py-1.5 pl-3 pr-8 font-bold focus:outline-none focus:ring-2 focus:ring-brand-500 shadow-2xs cursor-pointer w-full transition ${planSelectColor}`}
                  >
                    <option value="free" className="text-slate-800 bg-white">Free</option>
                    <option value="student" className="text-slate-800 bg-white">Student</option>
                    <option value="pro" className="text-slate-800 bg-white">Paid</option>
                    <option value="enterprise" className="text-slate-800 bg-white">Enterprise</option>
                  </select>
                </div>
              </td>

              {/* Status Indicator (Read-only: Active, Maintenance, or Disabled) */}
              <td className="px-4 py-3.5 whitespace-nowrap">
                {(() => {
                  const storeToolMeta = maintenanceToolsMap[tool.id];
                  const isInMaintenance = Boolean(
                    globalMaintenanceMode || tool.maintenance_mode || storeToolMeta?.maintenance_mode
                  );
                  if (isInMaintenance) {
                    return (
                      <span
                        data-testid={`tool-status-${tool.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border bg-amber-50 dark:bg-amber-950/70 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 select-none"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        <span>Maintenance</span>
                      </span>
                    );
                  }
                  if (!tool.enabled) {
                    return (
                      <span
                        data-testid={`tool-status-${tool.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border bg-rose-50 dark:bg-rose-950/70 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 select-none"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span>Disabled</span>
                      </span>
                    );
                  }
                  return (
                    <span
                      data-testid={`tool-status-${tool.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 select-none"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>Active</span>
                    </span>
                  );
                })()}
              </td>
            </tr>
          );
        })}
      </Table>

      {/* Empty State */}
      {filteredTools.length === 0 && (
        <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-2">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            No tools found matching your search or plan filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('all');
              setPlanFilter('all');
            }}
            className="text-xs text-brand-600 dark:text-brand-400 font-bold hover:underline cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      )}
    </div>
  );
}
export default ToolsView;
