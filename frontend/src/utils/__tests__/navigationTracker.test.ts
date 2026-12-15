import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  recordNavigation,
  getPreviousRoute,
  hasInAppHistory,
  getInferredBackLabel,
  executeSmartBack,
} from '../navigationTracker';

const STORAGE_KEY = 'convertxai_history_stack';

describe('navigationTracker', () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  describe('recordNavigation', () => {
    it('should record a path into session storage', () => {
      recordNavigation('/tools');
      const stack = JSON.parse(sessionStorage.getItem(STORAGE_KEY)!);
      expect(stack).toEqual(['/tools']);
    });

    it('should not push consecutive duplicate paths', () => {
      recordNavigation('/tools');
      recordNavigation('/tools');
      const stack = JSON.parse(sessionStorage.getItem(STORAGE_KEY)!);
      expect(stack).toEqual(['/tools']);
    });

    it('should pop when navigating back to previous route in stack', () => {
      recordNavigation('/home');
      recordNavigation('/tools');
      recordNavigation('/home');
      const stack = JSON.parse(sessionStorage.getItem(STORAGE_KEY)!);
      expect(stack).toEqual(['/home']);
    });

    it('should respect MAX_STACK_SIZE of 25', () => {
      for (let i = 0; i < 30; i++) {
        recordNavigation(`/page-${i}`);
      }
      const stack = JSON.parse(sessionStorage.getItem(STORAGE_KEY)!);
      expect(stack.length).toBe(25);
      expect(stack[0]).toBe('/page-5');
    });

    it('should do nothing with empty path', () => {
      recordNavigation('');
      expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    });
  });

  describe('getPreviousRoute', () => {
    it('should return null when no history', () => {
      expect(getPreviousRoute()).toBeNull();
    });

    it('should return null when only one entry', () => {
      recordNavigation('/tools');
      expect(getPreviousRoute()).toBeNull();
    });

    it('should return the second-to-last entry', () => {
      recordNavigation('/home');
      recordNavigation('/tools');
      expect(getPreviousRoute()).toBe('/home');
    });

    it('should return null when prev equals current', () => {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(['/same', '/same']));
      expect(getPreviousRoute()).toBeNull();
    });
  });

  describe('hasInAppHistory', () => {
    it('should return false when no history state', () => {
      expect(hasInAppHistory()).toBe(false);
    });
  });

  describe('getInferredBackLabel', () => {
    it('should return "Back" for null route', () => {
      expect(getInferredBackLabel(null)).toBe('Back');
    });

    it('should return "Back to Home" for root route', () => {
      expect(getInferredBackLabel('/')).toBe('Back to Home');
    });

    it('should return "Back to Dashboard" for /dashboard routes', () => {
      expect(getInferredBackLabel('/dashboard/files')).toBe('Back to Dashboard');
    });

    it('should return "Back to Tools" for /tools routes', () => {
      expect(getInferredBackLabel('/tools/pdf/merge')).toBe('Back to Tools');
    });

    it('should return "Back to Admin" for /admin routes', () => {
      expect(getInferredBackLabel('/admin/users')).toBe('Back to Admin');
    });

    it('should return "Back to Pricing" for /pricing routes', () => {
      expect(getInferredBackLabel('/pricing?tier=pro')).toBe('Back to Pricing');
    });

    it('should return "Back" for unknown routes', () => {
      expect(getInferredBackLabel('/some/random/page')).toBe('Back');
    });
  });

  describe('executeSmartBack', () => {
    it('should navigate to fallbackUrl when no history', () => {
      const navigate = vi.fn();
      executeSmartBack(navigate, { fallbackUrl: '/tools' });
      expect(navigate).toHaveBeenCalledWith('/tools');
    });

    it('should use /tools as default fallback', () => {
      const navigate = vi.fn();
      executeSmartBack(navigate);
      expect(navigate).toHaveBeenCalledWith('/tools');
    });

    it('should call onBack and stop if it returns true', () => {
      const navigate = vi.fn();
      const onBack = vi.fn(() => true);
      executeSmartBack(navigate, { onBack });
      expect(onBack).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('should navigate to locationState.from if present and valid', () => {
      const navigate = vi.fn();
      executeSmartBack(navigate, { locationState: { from: '/dashboard' } });
      expect(navigate).toHaveBeenCalledWith('/dashboard');
    });

    it('should navigate to locationState.from even when root path when no history', () => {
      const navigate = vi.fn();
      window.history.replaceState(null, '', '/tools/ocr');
      executeSmartBack(navigate, { locationState: { from: '/' } });
      expect(navigate).toHaveBeenCalledWith('/');
    });

    it('should navigate back (-1) when intra-app history is present', () => {
      const navigate = vi.fn();
      // Simulate react-router history state idx > 0
      window.history.replaceState({ idx: 1 }, '', '/tools/ocr');
      executeSmartBack(navigate);
      expect(navigate).toHaveBeenCalledWith(-1);
    });
  });
});
