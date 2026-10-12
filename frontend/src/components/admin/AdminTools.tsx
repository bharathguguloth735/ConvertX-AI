import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Loading, Table } from './AdminCommon';

export interface ToolItem {
  id: string;
  name: string;
  category: string;
  enabled: boolean;
  min_plan: string;
  maintenance_mode: boolean;
  description?: string;
}

export function ToolsView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const { data, isLoading } = useQuery<{ items: ToolItem[]; total: number }>({
    queryKey: ['admin', 'tools'],
    queryFn: async () => (await apiClient.get('/admin/tools')).data,
    refetchInterval: 3000,
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<ToolItem> }) =>
      apiClient.patch(`/admin/tools/${id}`, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tools'] });
      toast.success('Tool configuration updated');
    },
    onError: () => toast.error('Failed to update tool'),
  });

  if (isLoading) return <Loading />;

  const filteredTools = (data?.items || []).filter((tool) => {
    const matchSearch =
      tool.name.toLowerCase().includes(search.toLowerCase()) ||
      tool.id.toLowerCase().includes(search.toLowerCase());
    const matchCategory = categoryFilter === 'all' || tool.category === categoryFilter;
    return matchSearch && matchCategory;
  });

  const categories = Array.from(new Set(data?.items.map((t) => t.category) || []));

  return (
    <div className="space-y-6">
      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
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
        <div className="flex gap-1.5 w-full sm:w-auto overflow-x-auto no-scrollbar">
          <button
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 ${categoryFilter === 'all'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategoryFilter(c)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 ${categoryFilter === c
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Tools Table */}
      <Table headers={['Tool Name & ID', 'Category', 'Required Plan', 'Status', 'Maintenance Mode']}>
        {filteredTools.map((tool) => (
          <tr key={tool.id} className="hover:bg-slate-50/70 transition-colors">
            <td className="px-4 py-3.5">
              <p className="text-slate-900 font-bold text-xs">{tool.name}</p>
              <p className="text-[11px] font-mono text-slate-500">{tool.id}</p>
            </td>
            <td className="px-4 py-3.5">
              <span className="badge badge-info text-[10px] uppercase font-bold">
                {tool.category}
              </span>
            </td>
            <td className="px-4 py-3.5">
              <select
                aria-label="Minimum Plan Requirement"
                value={tool.min_plan}
                onChange={(e) => updateMutation.mutate({ id: tool.id, updates: { min_plan: e.target.value } })}
                className="bg-white border border-slate-200 text-slate-800 rounded-lg text-xs py-1 px-2.5 font-semibold focus:border-brand-500 shadow-2xs"
              >
                <option value="free">Free</option>
                <option value="student">Student</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </td>
            <td className="px-4 py-3.5">
              <button
                disabled={updateMutation.isPending}
                onClick={() => updateMutation.mutate({ id: tool.id, updates: { enabled: !tool.enabled } })}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border ${tool.enabled
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                  }`}
              >
                {tool.enabled ? 'Active' : 'Disabled'}
              </button>
            </td>
            <td className="px-4 py-3.5">
              <button
                disabled={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({ id: tool.id, updates: { maintenance_mode: !tool.maintenance_mode } })
                }
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border ${tool.maintenance_mode
                    ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                    : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                {tool.maintenance_mode ? 'In Maintenance' : 'Normal'}
              </button>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
