import { NavigateFunction } from 'react-router-dom';

const STORAGE_KEY = 'convertxai_history_stack';
const MAX_STACK_SIZE = 25;

/**
 * Records the current location (pathname + search) into session storage
 * to guarantee robust back navigation even across page refreshes or external tabs.
 */
export function recordNavigation(currentPath: string): void {
  if (typeof window === 'undefined' || !currentPath) return;

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const stack: string[] = raw ? JSON.parse(raw) : [];

    // Avoid pushing consecutive duplicates
    if (stack.length > 0 && stack[stack.length - 1] === currentPath) {
      return;
    }

    // If navigating back to previous route in stack, pop current to avoid loop/duplicates
    if (stack.length >= 2 && stack[stack.length - 2] === currentPath) {
      stack.pop();
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stack));
      return;
    }

    stack.push(currentPath);

    // Bound memory size
    if (stack.length > MAX_STACK_SIZE) {
      stack.shift();
    }

    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stack));
  } catch {
    // Non-fatal if sessionStorage is blocked
  }
}

/**
 * Retrieves the previous internal route if available.
 */
export function getPreviousRoute(): string | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stack: string[] = JSON.parse(raw);

    // stack[stack.length - 1] is current route, stack[stack.length - 2] is previous route
    if (stack.length >= 2) {
      const prev = stack[stack.length - 2];
      const curr = stack[stack.length - 1];
      if (prev && prev !== curr) {
        return prev;
      }
    }
  } catch {}

  return null;
}

/**
 * Returns true if the given route belongs to the `/tools` catalog or a `/tools/...` tool route.
 */
export function isToolsRoute(route: string | null | undefined): boolean {
  if (!route) return false;
  const clean = route.split('?')[0].toLowerCase();
  return clean === '/tools' || clean === '/tools/' || clean.startsWith('/tools/');
}

/**
 * Finds the most recent visited route outside the `/tools` subtree (e.g. `/`, `/dashboard`, `/pricing`).
 * Keeps `/tools` catalog back navigation from self-looping or bouncing back into a recently exited tool.
 */
export function getPreviousNonToolsRoute(): string | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stack: string[] = JSON.parse(raw);

    for (let i = stack.length - 1; i >= 0; i--) {
      const entry = stack[i];
      if (entry && !isToolsRoute(entry)) {
        return entry;
      }
    }
  } catch {}

  return null;
}

/**
 * Checks if the browser currently has an in-app history entry to go back to.
 * React Router v6 assigns `window.history.state.idx` starting from 0.
 * An idx > 0 strictly guarantees the previous history entry was inside this React app session.
 */
export function hasInAppHistory(): boolean {
  if (typeof window === 'undefined') return false;

  const state = window.history.state;
  return Boolean(state && typeof state.idx === 'number' && state.idx > 0);
}

/**
 * Intelligently computes a human-friendly back label based on the previous destination.
 */
export function getInferredBackLabel(previousRoute: string | null): string {
  if (!previousRoute) return 'Back';

  const clean = previousRoute.split('?')[0].toLowerCase();

  if (clean === '/' || clean === '') {
    return 'Back to Home';
  }
  if (clean.startsWith('/dashboard')) {
    return 'Back to Dashboard';
  }
  if (clean.startsWith('/tools')) {
    return 'Back to Tools';
  }
  if (clean.startsWith('/admin')) {
    return 'Back to Admin';
  }
  if (clean.startsWith('/pricing')) {
    return 'Back to Pricing';
  }

  return 'Back';
}

/**
 * Executes a smart, reliable back navigation that never drops the user out to an external site.
 */
export function executeSmartBack(
  navigate: NavigateFunction,
  options?: {
    fallbackUrl?: string;
    onBack?: () => boolean | void;
    locationState?: any;
  }
): void {
  // Synchronously reset scroll position to prevent browser footer restore glitches
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }

  // 1. If custom onBack provided, execute it first. If it returns true, action was handled.
  if (options?.onBack) {
    const handled = options.onBack();
    if (handled === true) return;
  }

  // 2. Intra-app browser history exists (window.history.state.idx > 0)
  // Calling navigate(-1) returns to the exact previous page (Home, Tools, Dashboard, etc.)
  if (hasInAppHistory()) {
    navigate(-1);
    return;
  }

  const currentPath = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '';

  // 3. Explicit 'from' location state from React Router Link/navigate
  if (options?.locationState && typeof options.locationState.from === 'string') {
    const fromPath = options.locationState.from;
    if (fromPath && fromPath !== currentPath) {
      navigate(fromPath);
      return;
    }
  }

  // 4. Session storage route tracker
  const prevRoute = getPreviousRoute();
  if (prevRoute && prevRoute !== currentPath) {
    navigate(prevRoute);
    return;
  }

  // 5. Safe ultimate fallback: tool's fallbackUrl or tools catalog
  navigate(options?.fallbackUrl || '/tools');
}
