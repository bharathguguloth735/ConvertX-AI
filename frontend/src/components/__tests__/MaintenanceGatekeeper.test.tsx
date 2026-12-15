import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MaintenanceGatekeeper, findToolForPath } from '../MaintenanceGatekeeper';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { useAuthStore } from '@/store/authStore';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { maintenance_mode: false, tools: {} } }),
  },
}));

describe('MaintenanceGatekeeper & Tool Route Mapping', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: {
        id: 'u1',
        email: 'free@example.com',
        username: 'freeuser',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
        storage_used_bytes: 0,
        ai_requests_used: 0,
        conversions_used: 0,
      },
      isAuthenticated: true,
      accessToken: 'tok',
      refreshToken: 'ref',
    });
    useMaintenanceStore.setState({
      maintenanceMode: false,
      tools: {
        'pdf-compare': {
          id: 'pdf-compare',
          name: 'Compare PDF Differences',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
        'batch-converter': {
          id: 'batch-converter',
          name: 'Parallel Batch Converter (ZIP)',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
        'pdf-split': {
          id: 'pdf-split',
          name: 'PDF Split',
          category: 'pdf',
          enabled: false,
          min_plan: 'free',
          maintenance_mode: false,
        },
      },
    });
  });

  it('resolves routes and query aliases accurately to canonical tool IDs', () => {
    expect(findToolForPath('/tools/pdf/compare')?.id).toBe('pdf-compare');
    expect(findToolForPath('/tools/batch-converter')?.id).toBe('batch-converter');
    expect(findToolForPath('/tools/ai/ask')?.id).toBe('ask-document');
    expect(findToolForPath('/tools/ai/ask-document')?.id).toBe('ask-document');
    expect(findToolForPath('/tools/pdf/convert', '?op=to_docx')?.id).toBe('pdf-to-word');
    expect(findToolForPath('/tools/pdf/convert', '?op=pdf_to_pdfa')?.id).toBe('pdf-to-pdfa');
    expect(findToolForPath('/tools/image/exam-resizer')?.id).toBe('exam-photo-signature');
    expect(findToolForPath('/tools/social')?.id).toBe('social-media-downloader');
  });

  it('allows free users to open subscription-gated tools so upload and processing can run before download gating', () => {
    render(
      <MemoryRouter initialEntries={['/tools/pdf/compare']}>
        <MaintenanceGatekeeper>
          <div data-testid="tool-workspace">Compare PDF Uploader</div>
        </MaintenanceGatekeeper>
      </MemoryRouter>
    );

    expect(screen.getByTestId('tool-workspace')).toBeInTheDocument();
    expect(screen.queryByText(/Exclusive to/i)).not.toBeInTheDocument();
  });

  it('blocks tools disabled by admin in tool management', () => {
    render(
      <MemoryRouter initialEntries={['/tools/pdf/split']}>
        <MaintenanceGatekeeper>
          <div data-testid="tool-workspace">Split PDF Workspace</div>
        </MaintenanceGatekeeper>
      </MemoryRouter>
    );

    expect(screen.queryByTestId('tool-workspace')).not.toBeInTheDocument();
    expect(screen.getByText(/temporarily disabled by an administrator/i)).toBeInTheDocument();
  });
});
