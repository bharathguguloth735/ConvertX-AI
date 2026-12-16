import React, { useState, useEffect, useRef, useCallback } from 'react';
import { WifiOff, Wifi, AlertTriangle, RefreshCw, Download, X } from 'lucide-react';
import { LOW_NETWORK_LATENCY_MS, useNetworkStore } from '@/store/networkStore';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Global network health banner and background connectivity monitor.
 * Surfaces offline loss, low/slow connection warnings ("Your network is low"),
 * online recovery notifications, and PWA install prompts across all routes.
 */
export const OfflineBanner: React.FC = () => {
  const status = useNetworkStore((s) => s.status);
  const showReconnected = useNetworkStore((s) => s.showReconnected);
  const isChecking = useNetworkStore((s) => s.isChecking);
  const latencyMs = useNetworkStore((s) => s.latencyMs);
  const effectiveType = useNetworkStore((s) => s.effectiveType);
  const dismissedStatus = useNetworkStore((s) => s.dismissedStatus);
  const startMonitoring = useNetworkStore((s) => s.startMonitoring);
  const checkNetworkStatus = useNetworkStore((s) => s.checkNetworkStatus);
  const dismissBanner = useNetworkStore((s) => s.dismissBanner);
  const bannerHeight = useNetworkStore((s) => s.bannerHeight);
  const setBannerHeight = useNetworkStore((s) => s.setBannerHeight);

  const bannerRef = useRef<HTMLElement | null>(null);
  const hasWrittenVarRef = useRef(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallDismissed, setIsInstallDismissed] = useState<boolean>(false);

  useEffect(() => {
    const stopMonitoring = startMonitoring();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      stopMonitoring();
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, [startMonitoring]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } catch {
      // User cancelled or unsupported
    }
  };

  const signalDetail =
    effectiveType && effectiveType.toLowerCase() !== '4g'
      ? effectiveType.toUpperCase()
      : latencyMs !== null && latencyMs >= LOW_NETWORK_LATENCY_MS
        ? `${latencyMs}ms`
        : '';

  const alertConfig =
    status === 'offline' && dismissedStatus !== 'offline'
      ? {
          containerClass: 'bg-slate-900 text-white border-b border-slate-800',
          icon: <WifiOff className="w-4 h-4 shrink-0 text-rose-400 animate-pulse" aria-hidden="true" />,
          message: (
            <>
              <strong>No network connection. You are currently offline.</strong>{' '}
              <span className="sm:hidden">Offline PDF tools still work locally.</span>
              <span className="hidden sm:inline">
                Offline-ready tools (PDF Merge, Page Organizer, Split) continue to work locally in your browser.
              </span>
            </>
          ),
          retryClass: 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700',
          dismissClass: 'text-slate-400 hover:text-white',
          dismissLabel: 'Dismiss offline banner',
        }
      : status === 'low' && dismissedStatus !== 'low'
        ? {
            containerClass: 'bg-amber-500 text-slate-950 border-b border-amber-600/30',
            icon: <AlertTriangle className="w-4 h-4 shrink-0 text-slate-950" aria-hidden="true" />,
            message: (
              <>
                <strong>Your network is low.</strong> Slow connection
                {signalDetail ? ` (${signalDetail})` : ''}
                <span className="sm:hidden"> detected.</span>
                <span className="hidden sm:inline"> detected — uploads and AI processing may take longer.</span>
              </>
            ),
            retryClass: 'bg-amber-600/25 hover:bg-amber-600/40 text-slate-950 border-amber-700/30',
            dismissClass: 'text-slate-900/75 hover:text-slate-950',
            dismissLabel: 'Dismiss low network banner',
          }
        : null;

  const hasActiveBanner = Boolean(alertConfig || (status === 'online' && showReconnected));

  const syncBannerHeight = useCallback(() => {
    if (!hasActiveBanner || !bannerRef.current) {
      if (hasWrittenVarRef.current) {
        setBannerHeight(0);
        document.documentElement.style.setProperty('--network-banner-height', '0px');
        hasWrittenVarRef.current = false;
      }
      return;
    }
    hasWrittenVarRef.current = true;
    const measured =
      bannerRef.current.getBoundingClientRect().height || bannerRef.current.offsetHeight || 0;
    const nextHeight = Math.ceil(measured);
    setBannerHeight(nextHeight);
    document.documentElement.style.setProperty('--network-banner-height', `${nextHeight}px`);
  }, [hasActiveBanner, setBannerHeight]);

  useEffect(() => {
    if (!hasActiveBanner || !bannerRef.current) {
      syncBannerHeight();
      return;
    }
    syncBannerHeight();

    const el = bannerRef.current;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      try {
        const candidate = new ResizeObserver(() => syncBannerHeight());
        if (typeof candidate?.observe === 'function') {
          candidate.observe(el);
          observer = candidate;
        }
      } catch {
        // Fallback to window resize listener when ResizeObserver is unavailable
      }
    }
    window.addEventListener('resize', syncBannerHeight);

    return () => {
      if (typeof observer?.disconnect === 'function') {
        observer.disconnect();
      }
      window.removeEventListener('resize', syncBannerHeight);
      if (hasWrittenVarRef.current) {
        setBannerHeight(0);
        document.documentElement.style.setProperty('--network-banner-height', '0px');
        hasWrittenVarRef.current = false;
      }
    };
  }, [hasActiveBanner, syncBannerHeight, setBannerHeight, status, effectiveType, latencyMs, isChecking]);

  return (
    <>
      {alertConfig && (
        <aside
          ref={bannerRef}
          role="status"
          aria-live="polite"
          className={`fixed top-0 left-0 right-0 z-[100000] px-3 sm:px-5 py-2 sm:py-2.5 text-xs md:text-sm font-semibold shadow-md ${alertConfig.containerClass}`}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2 min-w-0 flex-1 lg:justify-center">
              <span className="shrink-0 flex items-center">{alertConfig.icon}</span>
              <span
                data-testid="network-banner-message"
                className="min-w-0 flex-1 lg:flex-initial text-left lg:text-center leading-snug whitespace-normal break-words"
              >
                {alertConfig.message}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void checkNetworkStatus()}
                disabled={isChecking}
                aria-label="Check network connection"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold border transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${alertConfig.retryClass}`}
              >
                <RefreshCw className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isChecking ? 'Checking...' : 'Retry'}</span>
              </button>
              <button
                type="button"
                onClick={dismissBanner}
                aria-label={alertConfig.dismissLabel}
                className={`p-1 sm:p-1.5 rounded-lg transition-colors cursor-pointer ${alertConfig.dismissClass}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {!alertConfig && status === 'online' && showReconnected && (
        <aside
          ref={bannerRef}
          role="status"
          aria-live="polite"
          className="fixed top-0 left-0 right-0 z-[100000] bg-emerald-600 text-white px-3 sm:px-5 py-2 sm:py-2.5 text-xs md:text-sm font-semibold shadow-md animate-fade-in transition-all"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-center">
            <Wifi className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-normal leading-snug">
              Connected back online! All cloud AI models and file services are ready.
            </span>
          </div>
        </aside>
      )}

      {hasActiveBanner && bannerHeight > 0 && (
        <div
          data-testid="network-banner-spacer"
          aria-hidden="true"
          style={{ height: `${bannerHeight}px` }}
          className="w-full shrink-0"
        />
      )}

      {deferredPrompt && !isInstallDismissed && (
        <div
          role="region"
          aria-label="Install App Prompt"
          className="fixed bottom-20 right-4 z-[9990] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl rounded-2xl p-3 flex items-center gap-3 animate-slideUp text-xs md:text-sm"
        >
          <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center text-white shrink-0">
            <Download className="w-4 h-4" />
          </div>
          <div className="flex flex-col pr-1">
            <span className="font-bold text-slate-900 dark:text-white">Install ConvertXAI</span>
            <span className="text-slate-500 dark:text-slate-400 text-xs">
              Run offline as a native desktop or mobile app
            </span>
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold text-xs shadow-sm transition-colors cursor-pointer"
          >
            Install
          </button>
          <button
            type="button"
            onClick={() => setIsInstallDismissed(true)}
            aria-label="Dismiss install prompt"
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
};
