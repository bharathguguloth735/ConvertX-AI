import { describe, it, expect } from 'vitest';
import { findToolForPath } from '@/App';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { MAINTENANCE_TOPICS } from '@/components/admin/AdminMaintenanceView';

describe('Admin Maintenance & Tool Gating Tests', () => {
  it('correctly maps tool routes using findToolForPath', () => {
    const mergeTool = findToolForPath('/tools/pdf/merge', '');
    expect(mergeTool).toBeDefined();
    expect(mergeTool?.id).toBe('pdf-merge');
    expect(mergeTool?.title).toBe('Merge PDF');

    const splitTool = findToolForPath('/tools/pdf/split', '');
    expect(splitTool).toBeDefined();
    expect(splitTool?.id).toBe('pdf-split');

    const convertTool = findToolForPath('/tools/pdf/convert', '?op=jpg_to_pdf');
    expect(convertTool).toBeDefined();
    expect(convertTool?.id).toBe('jpg-to-pdf');
  });

  it('correctly detects individual tool maintenance in maintenanceStore', () => {
    useMaintenanceStore.setState({
      tools: {
        'pdf-merge': {
          id: 'pdf-merge',
          name: 'PDF Merge',
          category: 'pdf',
          enabled: true,
          maintenance_mode: true,
          reason: 'Scheduled tool engine upgrade',
          eta: '~30 mins',
        },
        'pdf-split': {
          id: 'pdf-split',
          name: 'PDF Split',
          category: 'pdf',
          enabled: true,
          maintenance_mode: false,
        },
      },
    });

    const store = useMaintenanceStore.getState();
    expect(store.isToolInMaintenance('pdf-merge')).toBe(true);
    expect(store.isToolInMaintenance('/tools/pdf/merge')).toBe(true);
    expect(store.isToolInMaintenance('pdf-split')).toBe(false);

    const info = store.getToolMaintenanceInfo('pdf-merge');
    expect(info.inMaintenance).toBe(true);
    expect(info.reason).toBe('Scheduled tool engine upgrade');
    expect(info.eta).toBe('~30 mins');
  });

  it('exports 5 rich maintenance topics with titles, summaries, and messages', () => {
    expect(MAINTENANCE_TOPICS).toHaveLength(5);
    MAINTENANCE_TOPICS.forEach((topic) => {
      expect(topic.title).toBeTruthy();
      expect(topic.summary).toBeTruthy();
      expect(topic.message).toBeTruthy();
      expect(topic.badge).toBeTruthy();
    });
  });
});
