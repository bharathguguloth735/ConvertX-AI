import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/authStore';
import {
  AICreditGateReason,
  AICreditSummaryPayload,
  DEFAULT_AI_PROCESS_COSTS,
  useAICreditStore,
} from '@/store/aiCreditStore';

export interface UseAICreditsOptions {
  primaryProcess: string;
  secondaryProcess?: string;
  processLabel?: string;
  secondaryLabel?: string;
}

export function useAICredits(options: UseAICreditsOptions) {
  const { isAuthenticated, user } = useAuthStore();
  const {
    isGuest,
    plan,
    planName,
    isUnlimited,
    creditsUsed,
    creditsLimit,
    creditsRemaining,
    nextRecommendedPlan,
    freeCreditsOnSignup,
    guestTrial,
    processCosts,
    recentActivity,
    loading,
    lastFetchedAt,
    fetchCredits,
    applyServerCredits,
    extractGateError,
  } = useAICreditStore();

  const [gateReason, setGateReason] = useState<AICreditGateReason | null>(null);

  useEffect(() => {
    fetchCredits();
  }, [isAuthenticated, user?.id, user?.plan, fetchCredits]);

  const primaryCost =
    processCosts[options.primaryProcess] ??
    DEFAULT_AI_PROCESS_COSTS[options.primaryProcess] ??
    1;
  const secondaryCost = options.secondaryProcess
    ? processCosts[options.secondaryProcess] ??
      DEFAULT_AI_PROCESS_COSTS[options.secondaryProcess] ??
      1
    : undefined;

  const syncCredits = useCallback(
    (payload?: Partial<AICreditSummaryPayload> | null) => {
      if (payload) {
        applyServerCredits(payload);
      } else {
        fetchCredits();
      }
    },
    [applyServerCredits, fetchCredits]
  );

  const handleAIError = useCallback(
    (err: unknown, fallbackMessage?: string): boolean => {
      const reason = extractGateError(err);
      if (reason) {
        setGateReason(reason);
        toast.error(
          reason.kind === 'guest_login_required'
            ? 'Free 1-time guest trial used — login to claim 20 free AI credits!'
            : 'Not enough AI credits remaining. Please upgrade your plan.'
        );
        return true;
      }
      if (fallbackMessage) {
        toast.error(fallbackMessage);
      }
      return false;
    },
    [extractGateError]
  );

  const clearGateReason = useCallback(() => setGateReason(null), []);

  // Derive authoritative credit view for signed-in users immediately from authStore if store hasn't synced yet
  const effectiveIsGuest = !isAuthenticated;
  const fallbackLimit =
    user?.role === 'admin'
      ? -1
      : user?.ai_credits_limit ??
        (plan === 'enterprise' || plan === 'business'
          ? -1
          : plan === 'pro'
            ? 500
            : plan === 'student'
              ? 100
              : 20);
  const effectiveUsed = effectiveIsGuest
    ? creditsUsed
    : isGuest
      ? user?.ai_requests_used ?? 0
      : Math.max(creditsUsed, user?.ai_requests_used ?? 0);
  const effectiveLimit = effectiveIsGuest ? 1 : creditsLimit > 0 || creditsLimit === -1 ? creditsLimit : fallbackLimit;
  const effectiveUnlimited = !effectiveIsGuest && (user?.role === 'admin' || isUnlimited || effectiveLimit === -1);
  const effectiveRemaining = effectiveUnlimited
    ? -1
    : effectiveIsGuest
      ? creditsRemaining
      : Math.max(0, effectiveLimit - effectiveUsed);

  const isProcessBlocked = useCallback(
    (processType: string = options.primaryProcess): boolean => {
      const cost = processCosts[processType] ?? DEFAULT_AI_PROCESS_COSTS[processType] ?? 1;
      if (effectiveIsGuest) {
        const isQuestionProcess = processType === 'ask_document' || processType === 'ask_document_stream';
        if (isQuestionProcess) {
          return guestTrial.exhausted || guestTrial.questions_used >= 1;
        }
        return guestTrial.exhausted || guestTrial.upload_used || creditsRemaining <= 0;
      }
      if (effectiveUnlimited) return false;
      const hasAuthoritativeBalance = !isGuest || lastFetchedAt !== null || typeof user?.ai_requests_used === 'number';
      return hasAuthoritativeBalance && effectiveRemaining < cost;
    },
    [
      options.primaryProcess,
      processCosts,
      effectiveIsGuest,
      guestTrial.exhausted,
      guestTrial.questions_used,
      guestTrial.upload_used,
      creditsRemaining,
      effectiveUnlimited,
      isGuest,
      lastFetchedAt,
      user?.ai_requests_used,
      effectiveRemaining,
    ]
  );

  const ensureCanRun = useCallback(
    (processType: string = options.primaryProcess, processLabel: string = options.processLabel || 'AI Process'): boolean => {
      if (!isProcessBlocked(processType)) {
        return true;
      }
      const cost = processCosts[processType] ?? DEFAULT_AI_PROCESS_COSTS[processType] ?? 1;
      if (effectiveIsGuest) {
        setGateReason({
          kind: 'guest_login_required',
          message:
            'Your 1-time free Guest AI trial is complete. ' +
            `Sign in or create a free account to receive ${freeCreditsOnSignup} Free AI Starter Credits.`,
          process: processType,
          processLabel,
          requiredCredits: cost,
          freeCreditsOnSignup,
        });
        toast.error('Free 1-time guest trial used — login to claim 20 free AI credits!');
        return false;
      }

      const recommendedPlan = nextRecommendedPlan || 'pro';
      setGateReason({
        kind: 'upgrade_required',
        message:
          `Not enough AI credits for ${processLabel} (requires ${cost} credit${cost === 1 ? '' : 's'}, ` +
          `${effectiveRemaining} remaining of ${effectiveLimit} on ${planName} plan). ` +
          `Upgrade to ${recommendedPlan.charAt(0).toUpperCase() + recommendedPlan.slice(1)} to continue using AI Intelligence tools.`,
        process: processType,
        processLabel,
        requiredCredits: cost,
        creditsUsed: effectiveUsed,
        creditsLimit: effectiveLimit,
        creditsRemaining: effectiveRemaining,
        currentPlan: user?.plan || plan,
        recommendedPlan,
      });
      toast.error('Not enough AI credits remaining. Please upgrade your plan.');
      return false;
    },
    [
      isProcessBlocked,
      options.primaryProcess,
      options.processLabel,
      processCosts,
      effectiveIsGuest,
      freeCreditsOnSignup,
      nextRecommendedPlan,
      effectiveRemaining,
      effectiveLimit,
      planName,
      effectiveUsed,
      user?.plan,
      plan,
    ]
  );

  return {
    isAuthenticated,
    isGuest: effectiveIsGuest,
    plan: effectiveIsGuest ? 'guest' : user?.plan || plan,
    planName: effectiveIsGuest ? 'Guest 1-Time Trial' : planName,
    isUnlimited: effectiveUnlimited,
    creditsUsed: effectiveUsed,
    creditsLimit: effectiveLimit,
    creditsRemaining: effectiveRemaining,
    nextRecommendedPlan,
    freeCreditsOnSignup,
    guestTrial,
    primaryCost,
    secondaryCost,
    processLabel: options.processLabel,
    secondaryLabel: options.secondaryLabel,
    recentActivity,
    loading,
    isPrimaryBlocked: isProcessBlocked(options.primaryProcess),
    gateReason,
    setGateReason,
    clearGateReason,
    ensureCanRun,
    isProcessBlocked,
    syncCredits,
    handleAIError,
    refreshCredits: fetchCredits,
  };
}
