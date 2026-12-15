import { create } from 'zustand';
import apiClient from '@/api/client';

export interface ToolMaintenanceMeta {
  id: string;
  name: string;
  category: string;
  enabled: boolean;
  min_plan?: string;
  maintenance_mode: boolean;
  reason?: string;
  eta?: string;
}

const TOOL_ID_ALIASES: Record<string, string> = {
  'ai-ask-document': 'ask-document',
  'ai-ask': 'ask-document',
  'ask-document': 'ask-document',
  'ai-chat': 'ask-document',
  'ai-invoice': 'invoice-ai',
  'invoice-ai': 'invoice-ai',
  'ai-resume': 'resume-ai',
  'resume-ai': 'resume-ai',
  'social-downloader': 'social-media-downloader',
  'social-media-downloader': 'social-media-downloader',
  'social': 'social-media-downloader',
  'batch': 'batch-converter',
  'image-exam-resizer': 'exam-photo-signature',
  'exam-resizer': 'exam-photo-signature',
  'pdf-images-to-pdf': 'convert-images-to-pdf',
  'pdf-remove-pages': 'pdf-remove',
  'pdf-extract-pages': 'pdf-extract',
  'audio-cut': 'mp3-cutter',
  'video-cut': 'video-cutter',
  'video-extract-audio': 'video-to-mp3',
  'pdf-to-docx': 'pdf-to-word',
  'to-docx': 'pdf-to-word',
  'to-jpg': 'pdf-to-jpg',
  'to-xlsx': 'pdf-to-excel',
  'to-pptx': 'pdf-to-powerpoint',
  'to-pdfa': 'pdf-to-pdfa',
  'to-md': 'pdf-to-md',
  'to-txt': 'pdf-to-txt',
};

function findToolMetaEntry(
  tools: Record<string, ToolMaintenanceMeta>,
  toolId: string
): ToolMaintenanceMeta | undefined {
  if (!toolId) return undefined;
  if (tools[toolId]) return tools[toolId];

  const cleanId = toolId.replace(/^\/tools\//, '').replace(/\//g, '-').toLowerCase();
  if (tools[cleanId]) return tools[cleanId];

  const canonicalId = TOOL_ID_ALIASES[cleanId] || TOOL_ID_ALIASES[toolId.toLowerCase()] || cleanId;
  if (tools[canonicalId]) return tools[canonicalId];

  return Object.values(tools).find((t) => {
    const tid = t.id.toLowerCase();
    const canonicalTid = TOOL_ID_ALIASES[tid] || tid;
    const tname = (t.name || '').toLowerCase();
    return (
      tid === cleanId ||
      canonicalTid === canonicalId ||
      tid === toolId.toLowerCase() ||
      tname === toolId.toLowerCase()
    );
  });
}

export interface MaintenanceState {
  maintenanceMode: boolean;
  summary: string;
  estimatedEnd: string | null;
  etaMinutes: number;
  apologyMessage: string;
  bannerMessage: string;
  lastUpdatedAt: string | null;
  tools: Record<string, ToolMaintenanceMeta>;
  isLoading: boolean;
  lastChecked: number | null;
  adminBypass: boolean;

  fetchMaintenanceStatus: () => Promise<void>;
  setAdminBypass: (bypass: boolean) => void;
  isToolInMaintenance: (toolId: string) => boolean;
  isToolEnabled: (toolId: string) => boolean;
  getToolMaintenanceInfo: (toolId: string) => { inMaintenance: boolean; enabled: boolean; reason: string; eta: string; name: string };
  getToolMinPlan: (toolId: string) => string;
  isToolAllowedForPlan: (toolId: string, userPlan?: string, isAdmin?: boolean) => boolean;
}

const DEFAULT_SUMMARY = 'Scheduled cloud infrastructure optimization and database maintenance.';
const DEFAULT_APOLOGY = 'We sincerely regret any inconvenience caused. Our engineering team is actively upgrading the system to bring you faster speeds and greater reliability.';

export const useMaintenanceStore = create<MaintenanceState>((set, get) => ({
  maintenanceMode: false,
  summary: DEFAULT_SUMMARY,
  estimatedEnd: null,
  etaMinutes: 60,
  apologyMessage: DEFAULT_APOLOGY,
  bannerMessage: '',
  lastUpdatedAt: null,
  tools: {},
  isLoading: false,
  lastChecked: null,
  adminBypass: true, // Default to true for authenticated admins so they aren't blocked

  fetchMaintenanceStatus: async () => {
    try {
      set({ isLoading: true });
      const { data } = await apiClient.get('/system/maintenance-status');
      set({
        maintenanceMode: Boolean(data.maintenance_mode),
        summary: data.summary || DEFAULT_SUMMARY,
        estimatedEnd: data.estimated_end || null,
        etaMinutes: data.eta_minutes || 60,
        apologyMessage: data.apology_message || DEFAULT_APOLOGY,
        bannerMessage: data.banner_message || '',
        lastUpdatedAt: data.last_updated_at || null,
        tools: data.tools || {},
        isLoading: false,
        lastChecked: Date.now(),
      });
    } catch {
      // Offline fallback: keep current state
      set({ isLoading: false, lastChecked: Date.now() });
    }
  },

  setAdminBypass: (bypass: boolean) => {
    set({ adminBypass: bypass });
  },

  isToolInMaintenance: (toolId: string): boolean => {
    if (!toolId) return false;
    const match = findToolMetaEntry(get().tools, toolId);
    return Boolean(match?.maintenance_mode);
  },

  isToolEnabled: (toolId: string): boolean => {
    if (!toolId) return true;
    const match = findToolMetaEntry(get().tools, toolId);
    if (!match) return true;
    return match.enabled !== false;
  },

  getToolMaintenanceInfo: (toolId: string) => {
    if (!toolId) {
      return { inMaintenance: false, enabled: true, reason: '', eta: '', name: '' };
    }
    const match = findToolMetaEntry(get().tools, toolId);

    if (match && match.maintenance_mode) {
      return {
        inMaintenance: true,
        enabled: match.enabled !== false,
        reason: match.reason || 'This tool is temporarily undergoing scheduled performance upgrades and calibration.',
        eta: match.eta || '~30 minutes',
        name: match.name || toolId.replace('-', ' ').toUpperCase(),
      };
    }
    if (match && match.enabled === false) {
      return {
        inMaintenance: false,
        enabled: false,
        reason: 'This tool has been temporarily disabled by platform administration.',
        eta: 'Unavailable',
        name: match.name || toolId,
      };
    }
    return {
      inMaintenance: false,
      enabled: true,
      reason: '',
      eta: '',
      name: match?.name || toolId,
    };
  },

  getToolMinPlan: (toolId: string): string => {
    if (!toolId) return 'free';
    const match = findToolMetaEntry(get().tools, toolId);
    return match?.min_plan || 'free';
  },

  isToolAllowedForPlan: (toolId: string, userPlan?: string, isAdmin?: boolean): boolean => {
    if (isAdmin) return true;
    const minPlan = get().getToolMinPlan(toolId).toLowerCase();
    if (minPlan === 'free') return true;

    const cleanUserPlan = (userPlan || 'free').toLowerCase();
    const RANKS: Record<string, number> = {
      free: 0,
      student: 1,
      pro: 2,
      paid: 2,
      business: 3,
      enterprise: 4,
    };

    return (RANKS[cleanUserPlan] ?? 0) >= (RANKS[minPlan] ?? 0);
  },
}));
