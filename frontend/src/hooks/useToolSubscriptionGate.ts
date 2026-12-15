import { useContext, useMemo } from 'react';
import { UNSAFE_LocationContext } from 'react-router-dom';
import { findToolForPath } from '@/components/MaintenanceGatekeeper';
import { useAuthStore } from '@/store/authStore';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { ALL_TOOLS } from '@/utils/tools';

export interface ToolSubscriptionGateState {
  toolId: string;
  toolName: string;
  requiredPlan: string;
  normalizedRequiredPlan: 'free' | 'student' | 'pro' | 'business' | 'enterprise';
  shortPlanLabel: string;
  planLabel: string;
  userPlan: string;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isSubscriptionLocked: boolean;
  pricingUrl: string;
}

const PLAN_ALIAS_MAP: Record<string, 'free' | 'student' | 'pro' | 'business' | 'enterprise'> = {
  free: 'free',
  student: 'student',
  pro: 'pro',
  paid: 'pro',
  business: 'business',
  enterprise: 'enterprise',
};

const TOOL_KEY_ALIASES: Record<string, string> = {
  batch_convert: 'batch-converter',
  pdf_compress: 'pdf-compress',
  image_compress: 'image-compress',
  image_convert: 'image-convert',
  pdf_to_word: 'pdf-to-word',
  pdf_to_jpg: 'pdf-to-jpg',
  pdf_to_pdfa: 'pdf-to-pdfa',
  'ai-ask-document': 'ask-document',
  'ai-invoice': 'invoice-ai',
  'ai-resume': 'resume-ai',
  'social-downloader': 'social-media-downloader',
};

const AI_CREDIT_TOOL_IDS = new Set([
  'ai-analyzer',
  'ask-document',
  'invoice-ai',
  'resume-ai',
  'ai-translate',
  'ai-classify',
  'transcribe',
]);

export function useToolSubscriptionGate(explicitToolId?: string, explicitToolName?: string): ToolSubscriptionGateState {
  const locationContext = useContext(UNSAFE_LocationContext) as {
    location?: { pathname?: string; search?: string };
  } | null;
  const pathname = locationContext?.location?.pathname || (typeof window !== 'undefined' ? window.location.pathname : '/');
  const search = locationContext?.location?.search || (typeof window !== 'undefined' ? window.location.search : '');

  const { user, isAuthenticated } = useAuthStore();
  const getToolMinPlan = useMaintenanceStore((s) => s.getToolMinPlan);
  const isToolAllowedForPlan = useMaintenanceStore((s) => s.isToolAllowedForPlan);

  return useMemo(() => {
    const normalizedExplicit = explicitToolId
      ? TOOL_KEY_ALIASES[explicitToolId.toLowerCase()] || explicitToolId
      : undefined;

    const matchedByExplicit = normalizedExplicit
      ? ALL_TOOLS.find((t) => t.id === normalizedExplicit)
      : undefined;

    const matchedTool = matchedByExplicit || findToolForPath(pathname, search);
    const toolId = normalizedExplicit || matchedTool?.id || '';
    const toolName = explicitToolName || matchedTool?.title || 'this tool';
    const isAiTool = matchedTool?.category === 'ai' || AI_CREDIT_TOOL_IDS.has(toolId);

    const rawRequiredPlan = isAiTool ? 'free' : toolId ? getToolMinPlan(toolId) : 'free';
    const requiredPlan = (rawRequiredPlan || 'free').toLowerCase();
    const normalizedRequiredPlan = PLAN_ALIAS_MAP[requiredPlan] || 'free';

    const userPlan = (user?.plan || 'free').toLowerCase();
    const isAdmin = user?.role === 'admin';
    const isAllowed = isAiTool ? true : toolId ? isToolAllowedForPlan(toolId, userPlan, isAdmin) : true;
    const isSubscriptionLocked = !isAiTool && !isAdmin && !isAllowed && normalizedRequiredPlan !== 'free';

    const shortPlanLabel =
      normalizedRequiredPlan === 'student'
        ? 'Student'
        : normalizedRequiredPlan === 'enterprise'
          ? 'Enterprise'
          : normalizedRequiredPlan === 'business'
            ? 'Business'
            : normalizedRequiredPlan === 'pro'
              ? 'Pro'
              : 'Free';

    const planLabel =
      normalizedRequiredPlan === 'student'
        ? 'Student Plan'
        : normalizedRequiredPlan === 'enterprise'
          ? 'Enterprise Plan'
          : normalizedRequiredPlan === 'business'
            ? 'Business Plan'
            : normalizedRequiredPlan === 'pro'
              ? 'Pro Subscription'
              : 'Free Plan';

    return {
      toolId,
      toolName,
      requiredPlan,
      normalizedRequiredPlan,
      shortPlanLabel,
      planLabel,
      userPlan,
      isAuthenticated,
      isAdmin,
      isSubscriptionLocked,
      pricingUrl: `/pricing?tier=${normalizedRequiredPlan}`,
    };
  }, [explicitToolId, explicitToolName, pathname, search, user, isAuthenticated, getToolMinPlan, isToolAllowedForPlan]);
}
