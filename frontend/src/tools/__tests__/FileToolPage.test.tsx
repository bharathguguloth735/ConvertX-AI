import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FileToolPage from '../FileToolPage';
import { useAuthStore } from '@/store/authStore';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn().mockResolvedValue({ data: {} }),
    get: vi.fn().mockResolvedValue({ data: {} }),
  },
  uploadWithProgress: vi.fn(),
  getUserFriendlyErrorMessage: (e: any) => e?.message || 'Error',
}));

vi.mock('@/utils/clientPdfEngine', () => ({
  inspectPDFLocally: vi.fn().mockResolvedValue({ pageCount: 1 }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

describe('FileToolPage Security Footer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: null,
      accessToken: null,
      isAuthenticated: false,
    });
  });

  const renderPage = () =>
    render(
      <MemoryRouter>
        <FileToolPage
          title="Compress PDF"
          description="Reduce PDF file size while keeping visual clarity."
          icon="📄"
          acceptedFormats={['png']}
          endpoint="/image/compress"
          previewType="image"
        />
      </MemoryRouter>
    );

  it('shows only two security guarantee items for guest users', async () => {
    const { container } = renderPage();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const sample = new File(['png-bytes'], 'certificate.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [sample] } });

    const footer = await waitFor(() => screen.getByTestId('file-tool-security-footer'));
    expect(footer).toHaveTextContent('256-bit SSL Encrypted');
    expect(footer).toHaveTextContent('Zero-Retention Policy');
    expect(footer).not.toHaveTextContent('Auto-deletes in 2 hours');
    expect(footer).not.toHaveTextContent('•');
  });

  it('shows only two security guarantee items for authenticated users', async () => {
    useAuthStore.setState({
      user: {
        id: 'u_pro',
        email: 'pro@example.com',
        username: 'prouser',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      } as any,
      accessToken: 'tok_123',
      isAuthenticated: true,
    });

    const { container } = renderPage();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const sample = new File(['png-bytes'], 'certificate.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [sample] } });

    const footer = await waitFor(() => screen.getByTestId('file-tool-security-footer'));
    expect(footer).toHaveTextContent('256-bit SSL Encrypted');
    expect(footer).toHaveTextContent('Zero-Retention Policy');
    expect(footer).not.toHaveTextContent('Auto-deletes in 2 hours');
    expect(footer).not.toHaveTextContent('•');
    expect(screen.queryByRole('button', { name: /^Open certificate\.png$/i })).toBeNull();
  });

  it('shows Open verification preview modal for uploaded video tools and closes only modal on Escape', async () => {
    const createObjectUrlMock = vi.fn(() => 'blob:mock-video');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectUrlMock });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectUrlMock });

    const { container } = render(
      <MemoryRouter>
        <FileToolPage
          title="Video Converter"
          description="Convert video between formats"
          icon="🎬"
          acceptedFormats={['mp4', 'mov']}
          endpoint="/video/convert"
          previewType="video"
        />
      </MemoryRouter>
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const videoFile = new File(['mp4-bytes'], 'demo_clip.mp4', { type: 'video/mp4' });
    fireEvent.change(input, { target: { files: [videoFile] } });

    const openBtn = await waitFor(() => screen.getByRole('button', { name: /^Open demo_clip\.mp4$/i }));
    expect(screen.getByRole('button', { name: /^Open demo_clip\.mp4 in new tab$/i })).toBeInTheDocument();

    fireEvent.click(openBtn);
    expect(await screen.findByRole('dialog', { name: /Video Preview: demo_clip\.mp4/i })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByText('demo_clip.mp4')).toBeInTheDocument();
  });

  it('shows Open verification preview modal for uploaded audio tools and closes only modal on Escape', async () => {
    const createObjectUrlMock = vi.fn(() => 'blob:mock-audio');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectUrlMock });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectUrlMock });

    const { container } = render(
      <MemoryRouter>
        <FileToolPage
          title="Audio Converter"
          description="Convert audio between formats"
          icon="🎧"
          acceptedFormats={['mp3', 'wav']}
          endpoint="/audio/convert"
          previewType="audio"
        />
      </MemoryRouter>
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const audioFile = new File(['mp3-bytes'], 'podcast_intro.mp3', { type: 'audio/mpeg' });
    fireEvent.change(input, { target: { files: [audioFile] } });

    const openBtn = await waitFor(() => screen.getByRole('button', { name: /^Open podcast_intro\.mp3$/i }));
    expect(screen.getByRole('button', { name: /^Open podcast_intro\.mp3 in new tab$/i })).toBeInTheDocument();

    fireEvent.click(openBtn);
    expect(await screen.findByRole('dialog', { name: /Audio Preview: podcast_intro\.mp3/i })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getAllByText('podcast_intro.mp3').length).toBeGreaterThan(0);
  });
});
