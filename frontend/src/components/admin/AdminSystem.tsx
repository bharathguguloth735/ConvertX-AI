import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, CheckCircle, RefreshCw, Sliders } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { DataCard, Loading } from './AdminCommon';

// ─── System Telemetry Monitor ────────────────────────────────────────────────

export function SystemView() {
  const { data, isLoading, refetch } = useQuery<{
    backend: string;
    database: string;
    storage: string;
    queue: { pending: number; failed: number };
  }>({
    queryKey: ['admin', 'system'],
    queryFn: async () => (await apiClient.get('/admin/system')).data,
    refetchInterval: 3000,
  });

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button
          onClick={() => refetch()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-2xs"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Telemetry
        </button>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        {[
          ['Backend Server', data?.backend],
          ['Relational Database', data?.database],
          ['Cloud Storage', data?.storage],
        ].map(([name, status]) => (
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs" key={String(name)}>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{name}</p>
            <p className="text-emerald-700 uppercase mt-2 font-black text-lg flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {status}
            </p>
          </div>
        ))}
      </div>

      <DataCard
        title="Processing Queue Health"
        rows={[
          ['Pending / In-Progress Tasks', data?.queue.pending ?? 0],
          ['Failed / Errored Jobs', data?.queue.failed ?? 0],
        ]}
      />
    </div>
  );
}

// ─── System Settings ──────────────────────────────────────────────────────────

export interface SystemSettingsResponse {
  app_env: string;
  app_name: string;
  app_version: string;
  storage_provider: string;
  storage_path: string;
  storage_bucket: string | null;
  ai_provider: string;
  ai_model: string;
  stt_provider: string;
  smtp_configured: boolean;
  max_upload_size_mb: number;
  maintenance_mode: boolean;
  banner_message: string;
}

export function SystemSettingsView() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<SystemSettingsResponse>({
    queryKey: ['admin', 'system-settings'],
    queryFn: async () => (await apiClient.get('/admin/system/settings')).data,
    refetchInterval: 3000,
  });

  const [maxUpload, setMaxUpload] = useState<number>(100);
  const [maintenance, setMaintenance] = useState<boolean>(false);
  const [banner, setBanner] = useState<string>('');

  useEffect(() => {
    if (data) {
      setMaxUpload(data.max_upload_size_mb);
      setMaintenance(data.maintenance_mode);
      setBanner(data.banner_message || '');
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () =>
      apiClient.patch('/admin/system/settings', {
        max_upload_size_mb: maxUpload,
        maintenance_mode: maintenance,
        banner_message: banner,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'system-settings'] });
      toast.success('System runtime settings saved');
    },
    onError: () => toast.error('Failed to update system settings'),
  });

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Infrastructure Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
          <Activity className="w-4 h-4 text-brand-600" /> Platform Infrastructure
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">Environment</span>
            <span className="text-slate-900 font-bold uppercase">{data?.app_env}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">Storage Provider</span>
            <span className="text-slate-900 font-bold uppercase">{data?.storage_provider}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">AI Engine</span>
            <span className="text-slate-900 font-bold">{data?.ai_model}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">Audio Engine</span>
            <span className="text-slate-900 font-bold uppercase">{data?.stt_provider}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">SMTP Mail</span>
            <span className={`font-bold ${data?.smtp_configured ? 'text-emerald-700' : 'text-amber-700'}`}>
              {data?.smtp_configured ? 'Configured' : 'Offline / Mock'}
            </span>
          </div>
        </div>
      </div>

      {/* Runtime Configuration Controls */}
      <div className="bg-white rounded-2xl p-6 space-y-6 border border-slate-200/80 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
          Runtime Controls & File Limits
        </h2>

        {/* Max Upload Size */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
            Max File Upload Size (MB)
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Caps the maximum single file payload users can upload across tools.
          </p>
          <input
            type="number"
            min={1}
            max={2048}
            className="input w-48 text-sm"
            value={maxUpload}
            onChange={(e) => setMaxUpload(parseInt(e.target.value) || 100)}
          />
        </div>

        {/* Maintenance Mode Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-xs font-bold text-slate-900">Maintenance Mode</label>
            <p className="text-xs text-slate-500">
              When enabled, warns users and disables document processing operations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMaintenance(!maintenance)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer shrink-0 ${maintenance
              ? 'bg-amber-500 border-amber-600 text-white shadow-xs'
              : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/80'
              }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${maintenance ? 'bg-white animate-pulse' : 'bg-slate-400'
                }`}
            />
            <span>{maintenance ? 'Active (Maintenance On)' : 'Disabled (Operational)'}</span>
          </button>
        </div>

        {/* Global Announcement Banner */}
        <div className="pt-3 border-t border-slate-100">
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
            Global Announcement Banner
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Displays a broadcast alert banner across the platform to all active visitors.
          </p>
          <textarea
            rows={2}
            className="input w-full text-xs p-3"
            placeholder="e.g., Scheduled server maintenance on Sunday at 02:00 UTC."
            value={banner}
            onChange={(e) => setBanner(e.target.value)}
          />
        </div>

        {/* Action Button */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
          <button
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="btn-primary text-xs font-bold flex items-center gap-1.5"
          >
            <CheckCircle className="w-3.5 h-3.5" /> Save Runtime Settings
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── AI Model Configuration Settings ──────────────────────────────────────────

type RenderDpi = '150' | '300' | '600';
type AiDepth = 'fast' | 'balanced' | 'deep';
type ImageQuality = 'normal' | 'high' | 'lossless';
type BatchLimit = '10' | '25' | '50';

const SETTINGS_KEY = 'convertxai_admin_model_settings';

function getStoredSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw)
      return JSON.parse(raw) as {
        renderDpi: RenderDpi;
        aiDepth: AiDepth;
        imageQuality: ImageQuality;
        batchLimit: BatchLimit;
      };
  } catch { }
  return {
    renderDpi: '300' as RenderDpi,
    aiDepth: 'balanced' as AiDepth,
    imageQuality: 'high' as ImageQuality,
    batchLimit: '50' as BatchLimit,
  };
}

export function ModelSettingsView() {
  const [settings, setSettings] = useState(getStoredSettings);
  const [saved, setSaved] = useState(false);

  const update = <K extends keyof typeof settings>(key: K, value: typeof settings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const save = () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    setSaved(true);
    toast.success('Model settings saved');
    setTimeout(() => setSaved(false), 3000);
  };

  const reset = () => {
    const defaults = {
      renderDpi: '300' as RenderDpi,
      aiDepth: 'balanced' as AiDepth,
      imageQuality: 'high' as ImageQuality,
      batchLimit: '50' as BatchLimit,
    };
    setSettings(defaults);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(defaults));
    toast.success('Reset to defaults');
    setSaved(true);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header Info */}
      <div className="bg-amber-50/70 rounded-2xl p-5 border border-amber-200/80 shadow-xs">
        <div className="flex items-center gap-3 mb-1">
          <span className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-700">
            <Sliders className="w-4 h-4" />
          </span>
          <h2 className="font-bold text-slate-900">AI Model Configuration</h2>
          <span className="ml-auto badge badge-info text-xs">Admin Exclusive</span>
        </div>
        <p className="text-slate-600 text-xs sm:text-sm mt-2 ml-11 leading-relaxed">
          These settings configure the processing parameters for <strong className="text-amber-800">Advanced Mode</strong> (administrators).<br />
          Standard users operate on <strong className="text-brand-700">Smart Mode</strong> (automated quality/speed balance).
        </p>
      </div>

      {/* Role Summary Grid */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-amber-200/80 shadow-xs">
          <p className="text-xs text-amber-700 font-bold uppercase tracking-wider mb-3">⚡ Admin — Advanced Mode</p>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">Render Quality</span><span className="text-slate-900 font-bold">{settings.renderDpi} DPI</span></div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">AI Depth</span><span className="text-slate-900 font-bold capitalize">{settings.aiDepth}</span></div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">Image Quality</span><span className="text-slate-900 font-bold capitalize">{settings.imageQuality}</span></div>
            <div className="flex justify-between py-1"><span className="text-slate-500 font-medium">Max Batch</span><span className="text-slate-900 font-bold">{settings.batchLimit} files</span></div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <p className="text-xs text-brand-700 font-bold uppercase tracking-wider mb-3">🚀 User — Smart Mode (Fixed)</p>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">Render Quality</span><span className="text-slate-700 font-semibold">150 DPI</span></div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">AI Depth</span><span className="text-slate-700 font-semibold">Balanced</span></div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">Image Quality</span><span className="text-slate-700 font-semibold">High</span></div>
            <div className="flex justify-between py-1"><span className="text-slate-500 font-medium">Max Batch</span><span className="text-slate-700 font-semibold">25 files</span></div>
          </div>
        </div>
      </div>

      {/* Controls Card */}
      <div className="bg-white rounded-2xl p-6 space-y-6 border border-slate-200/80 shadow-xs">
        <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-3">Advanced Mode Configuration Controls</h3>

        {/* Render DPI */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Render Quality (DPI)</label>
          <p className="text-xs text-slate-500 mb-3">Higher DPI renders finer details from documents and images but requires more processing time.</p>
          <div className="grid grid-cols-3 gap-2" id="render-dpi-controls">
            {(['150', '300', '600'] as RenderDpi[]).map(v => (
              <button
                key={v}
                onClick={() => update('renderDpi', v)}
                className={`py-2 rounded-xl text-xs font-bold transition-all border ${settings.renderDpi === v
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {v} DPI{v === '150' ? ' · Fast' : v === '300' ? ' · Balanced' : ' · Ultra'}
              </button>
            ))}
          </div>
        </div>

        {/* AI Depth */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">AI Summarization Depth</label>
          <p className="text-xs text-slate-500 mb-3">Controls how deeply the LLM synthesizes document analysis and insights.</p>
          <div className="grid grid-cols-3 gap-2" id="ai-depth-controls">
            {(['fast', 'balanced', 'deep'] as AiDepth[]).map(v => (
              <button
                key={v}
                onClick={() => update('aiDepth', v)}
                className={`py-2 rounded-xl text-xs font-bold capitalize transition-all border ${settings.aiDepth === v
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {v === 'fast' ? '⚡ Fast' : v === 'balanced' ? '⚖️ Balanced' : '🔬 Deep'}
              </button>
            ))}
          </div>
        </div>

        {/* Image Quality */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Image Processing Quality</label>
          <p className="text-xs text-slate-500 mb-3">Quality target applied during image transforms and PDF renders.</p>
          <div className="grid grid-cols-3 gap-2" id="image-quality-controls">
            {(['normal', 'high', 'lossless'] as ImageQuality[]).map(v => (
              <button
                key={v}
                onClick={() => update('imageQuality', v)}
                className={`py-2 rounded-xl text-xs font-bold capitalize transition-all border ${settings.imageQuality === v
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {v === 'normal' ? '🖼️ Normal' : v === 'high' ? '⚡ High' : '💎 Lossless'}
              </button>
            ))}
          </div>
        </div>

        {/* Batch Limit */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Batch Conversion Limit</label>
          <p className="text-xs text-slate-500 mb-3">Maximum batch ceiling for administrative bulk conversion operations.</p>
          <div className="grid grid-cols-3 gap-2" id="batch-limit-controls">
            {(['10', '25', '50'] as BatchLimit[]).map(v => (
              <button
                key={v}
                onClick={() => update('batchLimit', v)}
                className={`py-2 rounded-xl text-xs font-bold transition-all border ${settings.batchLimit === v
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {v} files
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
          <button
            onClick={save}
            className="btn-primary flex items-center gap-2 text-xs font-bold !bg-amber-500 hover:!bg-amber-600 text-white"
            id="save-model-settings"
          >
            {saved ? '✓ Settings Saved' : 'Save Runtime Configuration'}
          </button>
          <button
            onClick={reset}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-2 rounded-xl hover:bg-slate-100 transition-colors"
            id="reset-model-settings"
          >
            Reset to Defaults
          </button>
        </div>
      </div>
    </div>
  );
}
