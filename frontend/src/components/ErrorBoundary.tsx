import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home, ArrowLeft } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  sectionName?: string;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`ConvertX AI ErrorBoundary [${this.props.sectionName || 'Global'}] caught error:`, error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      if (this.props.compact) {
        return (
          <div className="p-6 rounded-2xl bg-amber-50/80 border border-amber-200/80 my-4 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-slate-900">
              {this.props.sectionName ? `${this.props.sectionName} Encountered an Issue` : 'Component Error'}
            </h3>
            <p className="text-xs text-slate-600 max-w-sm mx-auto">
              This module had a problem rendering. Other sections of the app remain operational.
            </p>
            <button
              onClick={this.handleReset}
              className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition"
            >
              Retry Section
            </button>
          </div>
        );
      }

      return (
        <div className="min-h-[85vh] pt-28 sm:pt-32 pb-20 flex flex-col items-center justify-center relative z-10 px-4 sm:px-6">
          <div className="max-w-xl w-full bg-white border border-slate-200/90 rounded-3xl p-8 sm:p-10 shadow-2xl text-center space-y-6">
            
            {/* Warning Icon Centerpiece */}
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shadow-xs">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-100/60 border border-amber-200 mb-3">
                <span>{this.props.sectionName ? `${this.props.sectionName} Safe Recovery` : 'Rendering Safe Recovery'}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-2">
                Something went wrong
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto font-medium leading-relaxed">
                An unexpected hiccup occurred while rendering {this.props.sectionName ? `the ${this.props.sectionName}` : 'this page'}. You can reload the page, reset the view, or head back to all tools.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Tool</span>
              </button>
              
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition cursor-pointer"
              >
                <span>Try Resetting</span>
              </button>

              <a
                href="/tools"
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-200 transition flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Tools</span>
              </a>

              <a
                href="/"
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-200 transition flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </a>
            </div>

            {/* Collapsible Error Technical Details */}
            {this.state.error && (
              <details className="text-left bg-slate-50 rounded-2xl p-4 border border-slate-200/80 mt-4">
                <summary className="text-xs text-slate-500 font-mono font-semibold cursor-pointer hover:text-slate-800 transition">
                  ► Technical error details
                </summary>
                <p className="mt-2 text-xs font-mono text-rose-600 break-all bg-white p-3 rounded-xl border border-rose-200/60 max-h-36 overflow-y-auto">
                  {this.state.error.toString()}
                </p>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
