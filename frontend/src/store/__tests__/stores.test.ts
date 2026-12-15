import { describe, it, expect, beforeEach } from 'vitest';
import { useAuthStore } from '../authStore';
import { useFavoritesStore } from '../favoritesStore';
import { useThemeStore } from '../themeStore';
import { useConversionStore } from '../conversionStore';
import { useMaintenanceStore } from '../maintenanceStore';
import { User } from '@/types';

describe('Zustand Stores Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
    useFavoritesStore.getState().clearFavorites();
    useConversionStore.getState().clearAll();
  });

  describe('useAuthStore', () => {
    const mockUser: User = {
      id: 'usr_test_123',
      email: 'test@convertxai.com',
      username: 'testuser',
      role: 'user',
      plan: 'free',
      is_active: true,
      is_email_verified: true,
      created_at: new Date().toISOString(),
    };

    it('initial state starts unauthenticated', () => {
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.accessToken).toBeNull();
      expect(state.refreshToken).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });

    it('setAuth sets user, tokens, and marks authenticated', () => {
      useAuthStore.getState().setAuth(mockUser, 'access_token_123', 'refresh_token_456');
      const state = useAuthStore.getState();
      expect(state.user?.id).toBe('usr_test_123');
      expect(state.accessToken).toBe('access_token_123');
      expect(state.refreshToken).toBe('refresh_token_456');
      expect(state.isAuthenticated).toBe(true);
    });

    it('setTokens updates token credentials', () => {
      useAuthStore.getState().setTokens('new_acc_tok', 'new_ref_tok');
      const state = useAuthStore.getState();
      expect(state.accessToken).toBe('new_acc_tok');
      expect(state.refreshToken).toBe('new_ref_tok');
    });

    it('setUser updates user data', () => {
      const updatedUser = { ...mockUser, full_name: 'Bharath G' };
      useAuthStore.getState().setUser(updatedUser);
      expect(useAuthStore.getState().user?.full_name).toBe('Bharath G');
    });

    it('logout resets all auth attributes to initial null states', () => {
      useAuthStore.getState().setAuth(mockUser, 'access', 'refresh');
      expect(useAuthStore.getState().isAuthenticated).toBe(true);

      useAuthStore.getState().logout();
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.accessToken).toBeNull();
      expect(state.refreshToken).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });
  });

  describe('useFavoritesStore', () => {
    it('initial favorites list can be cleared and queried', () => {
      useFavoritesStore.getState().clearFavorites();
      expect(useFavoritesStore.getState().favoriteIds).toEqual([]);
      expect(useFavoritesStore.getState().isFavorite('pdf-merge')).toBe(false);
    });

    it('addFavorite appends new tool and prevents duplicates', () => {
      useFavoritesStore.getState().addFavorite('image-crop');
      expect(useFavoritesStore.getState().favoriteIds).toContain('image-crop');
      expect(useFavoritesStore.getState().isFavorite('image-crop')).toBe(true);

      // Duplicate add
      useFavoritesStore.getState().addFavorite('image-crop');
      const count = useFavoritesStore.getState().favoriteIds.filter(id => id === 'image-crop').length;
      expect(count).toBe(1);
    });

    it('removeFavorite removes designated tool', () => {
      useFavoritesStore.getState().addFavorite('video-trim');
      expect(useFavoritesStore.getState().isFavorite('video-trim')).toBe(true);

      useFavoritesStore.getState().removeFavorite('video-trim');
      expect(useFavoritesStore.getState().isFavorite('video-trim')).toBe(false);
    });

    it('toggleFavorite switches status between favorite and unfavorite', () => {
      expect(useFavoritesStore.getState().isFavorite('audio-cutter')).toBe(false);

      useFavoritesStore.getState().toggleFavorite('audio-cutter');
      expect(useFavoritesStore.getState().isFavorite('audio-cutter')).toBe(true);

      useFavoritesStore.getState().toggleFavorite('audio-cutter');
      expect(useFavoritesStore.getState().isFavorite('audio-cutter')).toBe(false);
    });
  });

  describe('useThemeStore', () => {
    it('setTheme updates theme mode', () => {
      useThemeStore.getState().setTheme('dark');
      expect(useThemeStore.getState().theme).toBe('dark');
      expect(useThemeStore.getState().isDark).toBe(true);

      useThemeStore.getState().setTheme('light');
      expect(useThemeStore.getState().theme).toBe('light');
      expect(useThemeStore.getState().isDark).toBe(false);
    });

    it('toggleTheme switches between dark and light', () => {
      useThemeStore.getState().setTheme('light');
      useThemeStore.getState().toggleTheme();
      expect(useThemeStore.getState().theme).toBe('dark');

      useThemeStore.getState().toggleTheme();
      expect(useThemeStore.getState().theme).toBe('light');
    });

    it('setFontSize and setZoom adjust scaling parameters', () => {
      useThemeStore.getState().setFontSize('large');
      expect(useThemeStore.getState().fontSize).toBe('large');

      useThemeStore.getState().setZoom(120);
      expect(useThemeStore.getState().zoom).toBe(120);
    });

    it('accessibility toggles modify preference states', () => {
      useThemeStore.getState().setHighContrast(true);
      expect(useThemeStore.getState().highContrast).toBe(true);

      useThemeStore.getState().setReducedMotion(true);
      expect(useThemeStore.getState().reducedMotion).toBe(true);
    });
  });

  describe('useConversionStore', () => {
    it('addJob creates a new conversion job in queued state', () => {
      const jobId = useConversionStore.getState().addJob({
        fileName: 'contract.pdf',
        fileSize: 10240,
        toolId: 'pdf-compress',
      });

      expect(jobId).toBeDefined();
      const job = useConversionStore.getState().getJob(jobId);
      expect(job).toBeDefined();
      expect(job?.fileName).toBe('contract.pdf');
      expect(job?.status).toBe('queued');
      expect(job?.progress).toBe(0);
    });

    it('startJob transitions status to processing', () => {
      const jobId = useConversionStore.getState().addJob({
        fileName: 'image.png',
        fileSize: 5000,
        toolId: 'image-convert',
      });

      useConversionStore.getState().startJob(jobId);
      const job = useConversionStore.getState().getJob(jobId);
      expect(job?.status).toBe('processing');
      expect(job?.progress).toBeGreaterThanOrEqual(5);
    });

    it('updateProgress modifies progress percent and handles completion boundary', () => {
      const jobId = useConversionStore.getState().addJob({
        fileName: 'audio.wav',
        fileSize: 20480,
        toolId: 'audio-convert',
      });

      useConversionStore.getState().updateProgress(jobId, 65);
      expect(useConversionStore.getState().getJob(jobId)?.progress).toBe(65);
      expect(useConversionStore.getState().getJob(jobId)?.status).toBe('processing');

      useConversionStore.getState().updateProgress(jobId, 100);
      expect(useConversionStore.getState().getJob(jobId)?.status).toBe('completed');
    });

    it('completeJob stores download URL and records completion timestamp', () => {
      const jobId = useConversionStore.getState().addJob({
        fileName: 'report.docx',
        fileSize: 8192,
        toolId: 'word-to-pdf',
      });

      useConversionStore.getState().completeJob(jobId, '/api/files/download/result_123.pdf');
      const job = useConversionStore.getState().getJob(jobId);
      expect(job?.status).toBe('completed');
      expect(job?.downloadUrl).toBe('/api/files/download/result_123.pdf');
      expect(job?.completedAt).toBeDefined();
    });

    it('failJob records error state and reason', () => {
      const jobId = useConversionStore.getState().addJob({
        fileName: 'corrupt.pdf',
        fileSize: 1024,
        toolId: 'pdf-to-text',
      });

      useConversionStore.getState().failJob(jobId, 'Corrupted PDF stream');
      const job = useConversionStore.getState().getJob(jobId);
      expect(job?.status).toBe('error');
      expect(job?.error).toBe('Corrupted PDF stream');
    });

    it('clearCompleted removes only completed and error jobs', () => {
      const j1 = useConversionStore.getState().addJob({ fileName: '1.pdf', fileSize: 100, toolId: 't1' });
      const j2 = useConversionStore.getState().addJob({ fileName: '2.pdf', fileSize: 200, toolId: 't2' });
      useConversionStore.getState().completeJob(j1, 'url');

      useConversionStore.getState().clearCompleted();
      expect(useConversionStore.getState().getJob(j1)).toBeUndefined();
      expect(useConversionStore.getState().getJob(j2)).toBeDefined();
    });
  });

  describe('useMaintenanceStore', () => {
    it('adminBypass flag can be toggled', () => {
      useMaintenanceStore.getState().setAdminBypass(false);
      expect(useMaintenanceStore.getState().adminBypass).toBe(false);

      useMaintenanceStore.getState().setAdminBypass(true);
      expect(useMaintenanceStore.getState().adminBypass).toBe(true);
    });

    it('isToolInMaintenance returns false when no tool is under maintenance', () => {
      expect(useMaintenanceStore.getState().isToolInMaintenance('pdf-merge')).toBe(false);
    });
  });
});
