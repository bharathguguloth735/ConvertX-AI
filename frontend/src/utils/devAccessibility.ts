/**
 * ConvertXAI — Development-Time Global Accessibility (a11y) Layer
 * Runs lightweight WCAG 2.1 AA DOM checks in development mode and emits actionable
 * console warnings on DOM mutations without adding production bundle weight.
 */

export interface A11yViolation {
  rule: string;
  severity: 'serious' | 'moderate';
  message: string;
  elementTag: string;
}

const _reportedSignatures = new Set<string>();

function getAccessibleLabel(el: Element): string {
  const ariaLabel = el.getAttribute('aria-label')?.trim();
  if (ariaLabel) return ariaLabel;

  const labelledBy = el.getAttribute('aria-labelledby')?.trim();
  if (labelledBy) return labelledBy;

  const title = el.getAttribute('title')?.trim();
  if (title) return title;

  return (el.textContent || '').trim();
}

/**
 * Audit a DOM root for high-impact WCAG 2.1 AA accessibility issues.
 */
export function auditDomAccessibility(root: ParentNode = document): A11yViolation[] {
  const violations: A11yViolation[] = [];

  if (typeof document !== 'undefined' && root === document) {
    const htmlLang = document.documentElement?.getAttribute('lang')?.trim();
    if (!htmlLang) {
      violations.push({
        rule: 'html-has-lang',
        severity: 'serious',
        message: 'Document <html> element must define a non-empty lang attribute.',
        elementTag: 'html',
      });
    }
  }

  root.querySelectorAll('img').forEach((img) => {
    if (img.getAttribute('aria-hidden') === 'true') return;
    if (!img.hasAttribute('alt')) {
      violations.push({
        rule: 'image-alt',
        severity: 'serious',
        message: `Image missing required alt attribute: ${img.getAttribute('src') || '<img>'}`,
        elementTag: 'img',
      });
    }
  });

  root.querySelectorAll('button, a[href]').forEach((interactive) => {
    if (interactive.getAttribute('aria-hidden') === 'true') return;
    if (!getAccessibleLabel(interactive)) {
      const tag = interactive.tagName.toLowerCase();
      violations.push({
        rule: tag === 'button' ? 'button-name' : 'link-name',
        severity: 'serious',
        message: `<${tag}> element lacks an accessible label or inner text.`,
        elementTag: tag,
      });
    }
  });

  root.querySelectorAll('input, select, textarea').forEach((field) => {
    const type = field.getAttribute('type')?.toLowerCase();
    if (type === 'hidden' || field.getAttribute('aria-hidden') === 'true') return;
    const id = field.getAttribute('id');
    const hasForLabel = Boolean(id && root.querySelector(`label[for="${CSS.escape ? CSS.escape(id) : id}"]`));
    const hasWrappedLabel = Boolean(field.closest('label'));
    const hasAriaOrPlaceholder = Boolean(
      field.getAttribute('aria-label')?.trim() ||
        field.getAttribute('aria-labelledby')?.trim() ||
        field.getAttribute('title')?.trim(),
    );
    if (!hasForLabel && !hasWrappedLabel && !hasAriaOrPlaceholder) {
      const tag = field.tagName.toLowerCase();
      violations.push({
        rule: 'label',
        severity: 'serious',
        message: `Form control <${tag}> missing associated <label> or aria-label.`,
        elementTag: tag,
      });
    }
  });

  const seenIds = new Set<string>();
  root.querySelectorAll('[id]').forEach((el) => {
    const id = el.getAttribute('id')?.trim();
    if (!id) return;
    if (seenIds.has(id)) {
      violations.push({
        rule: 'duplicate-id',
        severity: 'moderate',
        message: `Duplicate DOM id "${id}" breaks ARIA relationships.`,
        elementTag: el.tagName.toLowerCase(),
      });
    }
    seenIds.add(id);
  });

  return violations;
}

/**
 * Initialize continuous development-mode accessibility warnings via MutationObserver.
 */
export function initDevAccessibility(debounceMs = 1000): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let timer: ReturnType<typeof setTimeout> | null = null;

  const runCheck = () => {
    const violations = auditDomAccessibility(document);
    const fresh = violations.filter((v) => {
      const sig = `${v.rule}:${v.message}`;
      if (_reportedSignatures.has(sig)) return false;
      _reportedSignatures.add(sig);
      return true;
    });
    if (fresh.length > 0) {
      console.groupCollapsed(`[ConvertXAI A11Y] ${fresh.length} development accessibility warning(s)`);
      for (const item of fresh) {
        console.warn(`[${item.severity.toUpperCase()}][${item.rule}] ${item.message}`);
      }
      console.groupEnd();
    }
  };

  timer = setTimeout(runCheck, Math.min(debounceMs, 500));

  let observer: MutationObserver | null = null;
  if (typeof MutationObserver !== 'undefined' && document.body) {
    observer = new MutationObserver(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(runCheck, debounceMs);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  return () => {
    if (timer) clearTimeout(timer);
    observer?.disconnect();
  };
}
