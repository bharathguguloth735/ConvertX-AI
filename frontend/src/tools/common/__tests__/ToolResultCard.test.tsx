import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToolResultCard } from '../ToolResultCard';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => fallback || _key,
  }),
}));

const sampleResult = {
  filename: 'output.pdf',
  download_url: '/api/files/download/123/output.pdf',
  size: 20480,
  processing_time_sec: 0.5,
};

describe('ToolResultCard', () => {
  it('renders security footer by default when used standalone', () => {
    render(
      <MemoryRouter>
        <ToolResultCard
          result={sampleResult}
          onCopyLink={vi.fn()}
          isCopied={false}
          onReset={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('Auto-deletes in 2 hours')).toBeInTheDocument();
    expect(screen.getByText('Zero-Retention SSL')).toBeInTheDocument();
  });

  it('omits inner security footer when showSecurityFooter is false to prevent duplicate footers', () => {
    render(
      <MemoryRouter>
        <ToolResultCard
          result={sampleResult}
          onCopyLink={vi.fn()}
          isCopied={false}
          onReset={vi.fn()}
          showSecurityFooter={false}
        />
      </MemoryRouter>
    );
    expect(screen.queryByText('Auto-deletes in 2 hours')).not.toBeInTheDocument();
    expect(screen.queryByText('Zero-Retention SSL')).not.toBeInTheDocument();
  });

  it('displays page-filtered plain text preview with .txt download badge', () => {
    render(
      <MemoryRouter>
        <ToolResultCard
          result={{
            filename: 'paper_to_txt.txt',
            download_url: '/api/files/download/123/paper_to_txt.txt',
            size: 12288,
            processing_time_sec: 0.4,
            text_preview: '--- Page 1 ---\nIntro text on page one\n\n--- Page 2 ---\nConclusion text on page two',
          }}
          customFilename="research_paper.txt"
          targetExtension="txt"
          onCopyLink={vi.fn()}
          isCopied={false}
          onReset={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Extracted Text Preview')).toBeInTheDocument();
    expect(screen.getByText('research_paper.txt')).toBeInTheDocument();
    expect(screen.getByText('txt')).toBeInTheDocument();

    const pageSelect = screen.getByLabelText('Verify extracted page') as HTMLSelectElement;
    expect(pageSelect).toBeInTheDocument();
    expect(screen.getByText(/Intro text on page one/i)).toBeInTheDocument();

    pageSelect.value = '2';
    pageSelect.dispatchEvent(new Event('change', { bubbles: true }));
  });

  it('supports Markdown Raw/Formatted toggle and .md download badge', () => {
    render(
      <MemoryRouter>
        <ToolResultCard
          result={{
            filename: 'paper_to_md.md',
            download_url: '/api/files/download/456/paper_to_md.md',
            size: 8192,
            processing_time_sec: 0.3,
            text_preview: '## Page 1\n\n# Study Title\n\n- Key finding A',
          }}
          customFilename="study.md"
          targetExtension="md"
          onCopyLink={vi.fn()}
          isCopied={false}
          onReset={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Extracted Markdown Preview')).toBeInTheDocument();
    expect(screen.getByText('study.md')).toBeInTheDocument();
    expect(screen.getByText('md')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /formatted/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy markdown/i })).toBeInTheDocument();
  });

  it('shows subscription gate instead of download button for free users when tool requires Pro', async () => {
    const { useMaintenanceStore } = await import('@/store/maintenanceStore');
    const { useAuthStore } = await import('@/store/authStore');

    useMaintenanceStore.setState({
      tools: {
        'pdf-to-pdfa': {
          id: 'pdf-to-pdfa',
          name: 'PDF to Archival PDF/A',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
      },
    });
    useAuthStore.setState({
      user: {
        id: 'u1',
        email: 'free@example.com',
        username: 'free',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
        storage_used_bytes: 0,
        ai_requests_used: 0,
        conversions_used: 0,
      },
      isAuthenticated: true,
    });

    render(
      <MemoryRouter>
        <ToolResultCard
          result={sampleResult}
          toolId="pdf-to-pdfa"
          toolName="PDF to PDF/A"
          onCopyLink={vi.fn()}
          isCopied={false}
          onReset={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Processing Complete!')).toBeInTheDocument();
    expect(screen.getByTestId('subscription-download-gate')).toBeInTheDocument();
    expect(screen.getByText('Upgrade Required')).toBeInTheDocument();
    expect(screen.getByText('Upgrade to Download Your Files')).toBeInTheDocument();
    expect(document.getElementById('download-result-btn')).toBeNull();
  });

  it('allows download button when user has matching Pro plan or Admin role', async () => {
    const { useMaintenanceStore } = await import('@/store/maintenanceStore');
    const { useAuthStore } = await import('@/store/authStore');

    useMaintenanceStore.setState({
      tools: {
        'pdf-to-pdfa': {
          id: 'pdf-to-pdfa',
          name: 'PDF to Archival PDF/A',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
      },
    });
    useAuthStore.setState({
      user: {
        id: 'u2',
        email: 'pro@example.com',
        username: 'prouser',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
        storage_used_bytes: 0,
        ai_requests_used: 0,
        conversions_used: 0,
      },
      isAuthenticated: true,
    });

    render(
      <MemoryRouter>
        <ToolResultCard
          result={sampleResult}
          toolId="pdf-to-pdfa"
          toolName="PDF to PDF/A"
          onCopyLink={vi.fn()}
          isCopied={false}
          onReset={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(document.getElementById('download-result-btn')).toBeInTheDocument();
    expect(screen.queryByTestId('subscription-download-gate')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Open Output Video/i })).not.toBeInTheDocument();
  });

  it('shows Open Output Video verification modal for video outputs only', () => {
    render(
      <MemoryRouter>
        <ToolResultCard
          result={{
            filename: 'trimmed_clip.mp4',
            download_url: '/api/files/download/999/trimmed_clip.mp4',
            size: 5242880,
            processing_time_sec: 1.2,
          }}
          targetExtension="mp4"
          onCopyLink={vi.fn()}
          isCopied={false}
          onReset={vi.fn()}
        />
      </MemoryRouter>
    );

    const openBtn = screen.getByRole('button', { name: /^Open trimmed_clip\.mp4$/i });
    expect(openBtn).toHaveTextContent(/Open Output Video/i);
    expect(screen.getByRole('button', { name: /^Open trimmed_clip\.mp4 in new tab$/i })).toBeInTheDocument();

    fireEvent.click(openBtn);
    expect(screen.getByRole('dialog', { name: /Video Preview: trimmed_clip\.mp4/i })).toBeInTheDocument();
  });

  it('shows Open Output Audio verification modal for audio outputs only', () => {
    render(
      <MemoryRouter>
        <ToolResultCard
          result={{
            filename: 'compressed_song.mp3',
            download_url: '/api/files/download/888/compressed_song.mp3',
            size: 1048576,
            processing_time_sec: 0.7,
          }}
          targetExtension="mp3"
          onCopyLink={vi.fn()}
          isCopied={false}
          onReset={vi.fn()}
        />
      </MemoryRouter>
    );

    const openBtn = screen.getByRole('button', { name: /^Open compressed_song\.mp3$/i });
    expect(openBtn).toHaveTextContent(/Open Output Audio/i);
    expect(screen.getByRole('button', { name: /^Open compressed_song\.mp3 in new tab$/i })).toBeInTheDocument();

    fireEvent.click(openBtn);
    expect(screen.getByRole('dialog', { name: /Audio Preview: compressed_song\.mp3/i })).toBeInTheDocument();
  });
});
