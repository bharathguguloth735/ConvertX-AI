import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';

export interface GuestTrialInfo {
  limit: number;
  used: number;
  remaining: number;
  upload_used: boolean;
  questions_used: number;
  can_ask_trial_question: boolean;
  exhausted: boolean;
  session_token?: string | null;
}

export interface AICreditActivityItem {
  id: string;
  process: string;
  label: string;
  tool_id: string;
  credits: number;
  prompt_preview?: string;
  created_at?: string | null;
}

export interface AICreditSummaryPayload {
  is_authenticated: boolean;
  is_guest: boolean;
  plan: string;
  plan_name: string;
  is_unlimited: boolean;
  credits_used: number;
  credits_limit: number;
  credits_remaining: number;
  next_recommended_plan?: string | null;
  free_credits_on_signup?: number;
  guest_trial?: GuestTrialInfo;
  process_costs?: Record<string, number>;
  recent_activity?: AICreditActivityItem[];
}

export const DEFAULT_AI_PROCESS_COSTS: Record<string, number> = {
  summarize: 1,
  summarize_stream: 1,
  summarize_file: 2,
  index_document: 2,
  index_bundle: 3,
  ask_document: 1,
  ask_document_stream: 1,
  extract_invoice: 2,
  analyze_resume: 2,
  translate: 1,
  translate_stream: 1,
  translate_file: 2,
  translate_transcript: 1,
  classify: 1,
  transcribe: 3,
  chat: 1,
  chat_stream: 1,
};

export interface AICreditGateReason {
  kind: 'guest_login_required' | 'upgrade_required';
  message: string;
  process?: string;
  processLabel?: string;
  requiredCredits?: number;
  creditsUsed?: number;
  creditsLimit?: number;
  creditsRemaining?: number;
  currentPlan?: string;
  recommendedPlan?: string;
  freeCreditsOnSignup?: number;
}

interface AICreditState {
  isGuest: boolean;
  plan: string;
  planName: string;
  isUnlimited: boolean;
  creditsUsed: number;
  creditsLimit: number;
  creditsRemaining: number;
  nextRecommendedPlan: string | null;
  freeCreditsOnSignup: number;
  guestTrial: GuestTrialInfo;
  guestSessionToken: string | null;
  processCosts: Record<string, number>;
  recentActivity: AICreditActivityItem[];
  loading: boolean;
  lastFetchedAt: number | null;

  fetchCredits: () => Promise<AICreditSummaryPayload | null>;
  applyServerCredits: (payload?: Partial<AICreditSummaryPayload> | null) => void;
  setGuestSessionToken: (token: string | null) => void;
  syncGuestHeaderMetadata: (headers?: Record<string, string>) => void;
  extractGateError: (err: unknown) => AICreditGateReason | null;
}

const DEFAULT_GUEST_TRIAL: GuestTrialInfo = {
  limit: 1,
  used: 0,
  remaining: 1,
  upload_used: false,
  questions_used: 0,
  can_ask_trial_question: false,
  exhausted: false,
  session_token: null,
};

export const useAICreditStore = create<AICreditState>()(
  persist(
    (set, get) => ({
      isGuest: true,
      plan: 'guest',
      planName: 'Guest Trial',
      isUnlimited: false,
      creditsUsed: 0,
      creditsLimit: 1,
      creditsRemaining: 1,
      nextRecommendedPlan: 'free',
      freeCreditsOnSignup: 20,
      guestTrial: DEFAULT_GUEST_TRIAL,
      guestSessionToken: null,
      processCosts: DEFAULT_AI_PROCESS_COSTS,
      recentActivity: [],
      loading: false,
      lastFetchedAt: null,

      setGuestSessionToken: (token) => {
        if (!token) return;
        set({ guestSessionToken: token });
      },

      syncGuestHeaderMetadata: (headers) => {
        if (!headers) return;
        const guestTok = headers['x-guest-ai-session'] || headers['X-Guest-AI-Session'];
        if (guestTok) {
          set({ guestSessionToken: guestTok });
        }
        const usedRaw = headers['x-ai-credits-used'] || headers['X-AI-Credits-Used'];
        const limitRaw = headers['x-ai-credits-limit'] || headers['X-AI-Credits-Limit'];
        const remRaw = headers['x-ai-credits-remaining'] || headers['X-AI-Credits-Remaining'];
        if (usedRaw !== undefined && limitRaw !== undefined && remRaw !== undefined) {
          const used = Number(usedRaw);
          const limit = Number(limitRaw);
          const remaining = Number(remRaw);
          const { isAuthenticated, user, setUser } = useAuthStore.getState();
          if (isAuthenticated && user && Number.isFinite(used)) {
            set({
              isGuest: false,
              creditsUsed: used,
              creditsLimit: limit,
              creditsRemaining: remaining,
              isUnlimited: limit === -1,
            });
            setUser({
              ...user,
              ai_requests_used: used,
              ai_credits_limit: limit,
              ai_credits_remaining: remaining,
            });
          }
        }
      },

      applyServerCredits: (payload) => {
        if (!payload) return;
        const current = get();
        const guestToken = payload.guest_trial?.session_token ?? current.guestSessionToken;
        const isUnlimited = Boolean(payload.is_unlimited ?? (payload.credits_limit === -1));
        const used = typeof payload.credits_used === 'number' ? payload.credits_used : current.creditsUsed;
        const limit = typeof payload.credits_limit === 'number' ? payload.credits_limit : current.creditsLimit;
        const remaining =
          typeof payload.credits_remaining === 'number'
            ? payload.credits_remaining
            : isUnlimited
              ? -1
              : Math.max(0, limit - used);

        set({
          isGuest: Boolean(payload.is_guest ?? current.isGuest),
          plan: payload.plan ?? current.plan,
          planName: payload.plan_name ?? current.planName,
          isUnlimited,
          creditsUsed: used,
          creditsLimit: limit,
          creditsRemaining: remaining,
          nextRecommendedPlan: payload.next_recommended_plan ?? current.nextRecommendedPlan,
          freeCreditsOnSignup: payload.free_credits_on_signup ?? current.freeCreditsOnSignup,
          guestTrial: payload.guest_trial ? { ...current.guestTrial, ...payload.guest_trial } : current.guestTrial,
          guestSessionToken: guestToken,
          processCosts: payload.process_costs ? { ...current.processCosts, ...payload.process_costs } : current.processCosts,
          recentActivity: Array.isArray(payload.recent_activity) ? payload.recent_activity : current.recentActivity,
          lastFetchedAt: Date.now(),
        });

        const { isAuthenticated, user, setUser } = useAuthStore.getState();
        if (!payload.is_guest && isAuthenticated && user) {
          setUser({
            ...user,
            ai_requests_used: used,
            ai_credits_limit: limit,
            ai_credits_remaining: remaining,
          });
        }
      },

      fetchCredits: async () => {
        set({ loading: true });
        try {
          const { data } = await apiClient.get<AICreditSummaryPayload>('/ai/credits');
          get().applyServerCredits(data);
          return data;
        } catch {
          return null;
        } finally {
          set({ loading: false });
        }
      },

      extractGateError: (err) => {
        const resp = (err as any)?.response;
        const data = resp?.data;
        if (!data) return null;

        const code = data.error_code || data?.detail?.error_code || data?.detail?.code;
        const details = data.details || (typeof data.detail === 'object' ? data.detail : {}) || {};
        const message =
          (typeof data.message === 'string' && data.message) ||
          (typeof data.detail === 'string' && data.detail) ||
          (typeof data?.detail?.message === 'string' && data.detail.message) ||
          '';

        if (code === 'AI_GUEST_TRIAL_EXHAUSTED' || details.requires_login === true) {
          set((s) => ({
            isGuest: true,
            creditsUsed: 1,
            creditsLimit: 1,
            creditsRemaining: 0,
            guestTrial: {
              ...s.guestTrial,
              used: 1,
              remaining: 0,
              exhausted: true,
              upload_used: true,
            },
          }));
          return {
            kind: 'guest_login_required',
            message:
              message ||
              'You completed your 1-time free Guest AI trial. Sign in or create a free account to receive 20 Free AI Starter Credits.',
            process: details.process,
            processLabel: details.process_label,
            requiredCredits: details.process_cost,
            freeCreditsOnSignup: details.free_credits_on_signup || 20,
          };
        }

        if (code === 'AI_CREDITS_EXHAUSTED' || details.requires_upgrade === true) {
          if (typeof details.credits_used === 'number' && typeof details.credits_limit === 'number') {
            set({
              isGuest: false,
              creditsUsed: details.credits_used,
              creditsLimit: details.credits_limit,
              creditsRemaining: typeof details.credits_remaining === 'number' ? details.credits_remaining : Math.max(0, details.credits_limit - details.credits_used),
            });
          }
          return {
            kind: 'upgrade_required',
            message:
              message ||
              'Your available AI credits are insufficient for this operation. Upgrade your plan for additional AI credits.',
            process: details.process,
            processLabel: details.process_label,
            requiredCredits: details.required_credits,
            creditsUsed: details.credits_used,
            creditsLimit: details.credits_limit,
            creditsRemaining: details.credits_remaining,
            currentPlan: details.current_plan,
            recommendedPlan: details.recommended_plan || 'pro',
          };
        }

        return null;
      },
    }),
    {
      name: 'convertxai_ai_credits_v1',
      partialize: (state) => ({
        guestSessionToken: state.guestSessionToken,
        guestTrial: state.guestTrial,
      }),
    }
  )
);
