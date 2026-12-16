import { Component, ErrorInfo, Fragment, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home, ArrowLeft, ShieldCheck } from 'lucide-react';
import { clearLegacyCachesSafely, isChunkLoadError, reloadOnceSafely } from '@/utils/lazyImport';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  sectionName?: string;
  compact?: boolean;
  onReset?: () => void;
  resetKey?: string | number;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  resetVersion: number;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private lastResetAttemptAt = 0;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      resetVersion: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`ConvertXAI ErrorBoundary [${this.props.sectionName || 'Global'}] caught error:`, error, errorInfo);
    void import('@/utils/errorReporter').then(({ captureError }) => {
      captureError(error, {
        sectionName: this.props.sectionName || 'Global',
        componentStack: errorInfo.componentStack,
      });
    });

    // If user just clicked "Try Resetting" and the exact same subtree immediately threw again,
    // fall back to a safe single reload so stale chunk/HMR state recovers cleanly.
    if (this.lastResetAttemptAt > 0 && Date.now() - this.lastResetAttemptAt < 800) {
      this.lastResetAttemptAt = 0;
      if (reloadOnceSafely()) {
        return;
      }
    }

    this.setState({ errorInfo });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (
      this.state.hasError &&
      this.props.resetKey !== undefined &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.lastResetAttemptAt = 0;
      this.props.onReset?.();
      this.setState((prev) => ({
        hasError: false,
        error: null,
        errorInfo: null,
        resetVersion: prev.resetVersion + 1,
      }));
    }
  }

  handleReset = () => {
    if (isChunkLoadError(this.state.error)) {
      this.handleReload();
      return;
    }
    this.lastResetAttemptAt = Date.now();
    this.props.onReset?.();
    this.setState((prev) => ({
      hasError: false,
      error: null,
      errorInfo: null,
      resetVersion: prev.resetVersion + 1,
    }));
  };

  handleReload = () => {
    clearLegacyCachesSafely(true);
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      if (this.props.compact) {
        return (
          <div className="p-4 sm:p-6 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 my-4 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              {this.props.sectionName ? `${this.props.sectionName} Technical Error` : 'Technical Error Occurred'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm mx-auto leading-relaxed">
              A technical error happened in this section. For security and privacy, technical details are kept confidential. Other tools remain operational.
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
            >
              Retry Section
            </button>
          </div>
        );
      }

      return (
        <div className="min-h-[82vh] pt-20 sm:pt-28 pb-24 sm:pb-16 flex flex-col items-center justify-center relative z-10 px-3 sm:px-6">
          <div className="max-w-lg sm:max-w-xl w-full bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-5 sm:p-9 shadow-xl dark:shadow-black/40 text-center space-y-4 sm:space-y-5">

            {/* Warning Icon Centerpiece */}
            <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/90 dark:border-amber-800/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-2xs">
              <AlertTriangle className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>

            <div className="space-y-2 sm:space-y-2.5">
              <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/70 max-w-full leading-tight">
                <span className="truncate">{this.props.sectionName ? `${this.props.sectionName} Safe Recovery` : 'Security & Recovery'}</span>
              </div>
              <h2 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                A technical error occurred
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto font-medium leading-relaxed">
                Unable to display {this.props.sectionName ? `the ${this.props.sectionName}` : 'this page'} right now. Reload the page, reset the view, or return to all tools.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 sm:px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-md shadow-brand-500/20 transition flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>Reload Tool</span>
              </button>

              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition flex items-center justify-center cursor-pointer"
              >
                <span>Try Resetting</span>
              </button>

              <a
                href="/tools"
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>All Tools</span>
              </a>

              <a
                href="/"
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition flex items-center justify-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>Home</span>
              </a>
            </div>

            {/* Privacy-safe Diagnostics Notice (Zero exposed stack traces or raw errors) */}
            {this.state.error && (
              <div className="bg-slate-50/90 dark:bg-slate-800/60 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 border border-slate-200/90 dark:border-slate-700/80 text-center">
                <div className="flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Diagnostics logged privately — sensitive details stay protected.</span>
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    return <Fragment key={this.state.resetVersion}>{this.props.children}</Fragment>;
  }
}

export default ErrorBoundary;
