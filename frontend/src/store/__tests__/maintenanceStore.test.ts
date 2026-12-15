import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useMaintenanceStore } from '../maintenanceStore';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('maintenanceStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches maintenance status and populates global and tool states', async () => {
    (apiClient.get as any).mockResolvedValueOnce({
      data: {
        maintenance_mode: true,
        summary: 'Database upgrade in progress',
        estimated_end: '2026-11-14T06:00:00Z',
        eta_minutes: 45,
        apology_message: 'We regret any disruption.',
        banner_message: 'Maintenance ongoing',
        tools: {
          'pdf-merge': {
            id: 'pdf-merge',
            name: 'PDF Merge',
            category: 'pdf',
            enabled: true,
            maintenance_mode: true,
            reason: 'Engine upgrade',
            eta: '10 mins',
          },
          'pdf-split': {
            id: 'pdf-split',
            name: 'PDF Split',
            category: 'pdf',
            enabled: true,
            maintenance_mode: false,
          },
        },
      },
    });

    await useMaintenanceStore.getState().fetchMaintenanceStatus();

    const state = useMaintenanceStore.getState();
    expect(state.maintenanceMode).toBe(true);
    expect(state.summary).toBe('Database upgrade in progress');
    expect(state.etaMinutes).toBe(45);
    expect(state.isToolInMaintenance('pdf-merge')).toBe(true);
    expect(state.isToolInMaintenance('pdf-split')).toBe(false);

    const info = state.getToolMaintenanceInfo('pdf-merge');
    expect(info.inMaintenance).toBe(true);
    expect(info.reason).toBe('Engine upgrade');
    expect(info.eta).toBe('10 mins');
  });

  it('handles offline / error gracefully by preserving state', async () => {
    (apiClient.get as any).mockRejectedValueOnce(new Error('Network error'));
    await useMaintenanceStore.getState().fetchMaintenanceStatus();
    expect(useMaintenanceStore.getState().isLoading).toBe(false);
  });

  it('correctly determines tool minimum plan requirement and user access permissions', () => {
    useMaintenanceStore.setState({
      tools: {
        'pdf-merge': {
          id: 'pdf-merge',
          name: 'PDF Merge',
          category: 'pdf',
          enabled: true,
          min_plan: 'free',
          maintenance_mode: false,
        },
        'batch-converter': {
          id: 'batch-converter',
          name: 'Batch Converter',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
        'student-id-generator': {
          id: 'student-id-generator',
          name: 'Student ID Generator',
          category: 'pdf',
          enabled: true,
          min_plan: 'student',
          maintenance_mode: false,
        },
        'enterprise-suite': {
          id: 'enterprise-suite',
          name: 'Enterprise Suite',
          category: 'pdf',
          enabled: true,
          min_plan: 'enterprise',
          maintenance_mode: false,
        },
      },
    });

    const store = useMaintenanceStore.getState();

    // 1. Minimum plan detection
    expect(store.getToolMinPlan('pdf-merge')).toBe('free');
    expect(store.getToolMinPlan('batch-converter')).toBe('pro');
    expect(store.getToolMinPlan('student-id-generator')).toBe('student');
    expect(store.getToolMinPlan('enterprise-suite')).toBe('enterprise');
    expect(store.getToolMinPlan('unknown-tool')).toBe('free');

    // 2. Free user permissions
    expect(store.isToolAllowedForPlan('pdf-merge', 'free', false)).toBe(true);
    expect(store.isToolAllowedForPlan('student-id-generator', 'free', false)).toBe(false);
    expect(store.isToolAllowedForPlan('batch-converter', 'free', false)).toBe(false);

    // 3. Student user permissions
    expect(store.isToolAllowedForPlan('pdf-merge', 'student', false)).toBe(true);
    expect(store.isToolAllowedForPlan('student-id-generator', 'student', false)).toBe(true);
    expect(store.isToolAllowedForPlan('batch-converter', 'student', false)).toBe(false);

    // 4. Pro user permissions
    expect(store.isToolAllowedForPlan('pdf-merge', 'pro', false)).toBe(true);
    expect(store.isToolAllowedForPlan('student-id-generator', 'pro', false)).toBe(true);
    expect(store.isToolAllowedForPlan('batch-converter', 'pro', false)).toBe(true);
    expect(store.isToolAllowedForPlan('enterprise-suite', 'pro', false)).toBe(false);

    // 5. Admin bypass permissions (admins have access to ALL tools)
    expect(store.isToolAllowedForPlan('batch-converter', 'free', true)).toBe(true);
    expect(store.isToolAllowedForPlan('enterprise-suite', 'free', true)).toBe(true);

    // 6. Canonical alias resolution & enabled status tracking
    useMaintenanceStore.setState({
      tools: {
        'ask-document': {
          id: 'ask-document',
          name: 'Ask Your Document',
          category: 'ai',
          enabled: false,
          min_plan: 'pro',
          maintenance_mode: false,
        },
      },
    });
    const updatedStore = useMaintenanceStore.getState();
    expect(updatedStore.getToolMinPlan('ai-ask-document')).toBe('pro');
    expect(updatedStore.isToolEnabled('ask-document')).toBe(false);
    expect(updatedStore.isToolEnabled('ai-ask-document')).toBe(false);
  });
});
