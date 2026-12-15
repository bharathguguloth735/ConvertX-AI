import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import SocialMediaToolPage from '../SocialMediaToolPage';
import { socialApi } from '@/api/socialApi';
import { toast } from 'react-hot-toast';

vi.mock('@/api/socialApi', () => ({
  socialApi: {
    validateUrl: vi.fn(),
    analyzeUrl: vi.fn(),
    downloadMedia: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

describe('SocialMediaToolPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <SocialMediaToolPage />
      </BrowserRouter>
    );

  it('renders input field with platform download title and paste button', () => {
    renderComponent();
    expect(screen.getByText(/Instagram Media Downloader/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/Paste Instagram Reel or Post link/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /Paste/i })).toBeDefined();
  });

  it('analyzes entered video URL and renders download options', async () => {
    (socialApi.validateUrl as any).mockResolvedValue({
      valid: true,
      message: 'Valid link',
      platform: 'instagram',
    });

    (socialApi.analyzeUrl as any).mockResolvedValue({
      title: 'Trending Short Video #1',
      platform: 'instagram',
      media_type: 'video',
      author: 'CreatorStudio',
      thumbnail_url: 'https://images.unsplash.com/thumb.jpg',
      options: [
        { id: '1080p', label: '1080p Full HD', format: 'mp4', resolution: '1080p', is_audio: false, estimated_size: '25 MB' },
        { id: 'audio', label: 'Audio Only (MP3)', format: 'mp3', is_audio: true, estimated_size: '4.2 MB' },
      ],
    });

    renderComponent();
    const urlInput = screen.getByPlaceholderText(/Paste Instagram Reel or Post link/i) as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: 'https://www.instagram.com/reel/C12345678/' } });

    const downloadBtn = screen.getByRole('button', { name: /^Download$/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(screen.getByText('Trending Short Video #1')).toBeDefined();
      expect(screen.getByText('CreatorStudio')).toBeDefined();
    });
  });

  it('plays YouTube embed URLs via iframe and falls back to /api/social/proxy-preview on <video> error', async () => {
    (socialApi.validateUrl as any).mockResolvedValue({
      valid: true,
      message: 'Valid link',
      platform: 'video_url',
    });

    (socialApi.analyzeUrl as any).mockResolvedValue({
      id: 'yt_123',
      title: 'YouTube Demo Video',
      platform: 'youtube',
      source_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      media_type: 'video',
      author: 'DemoChannel',
      thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      video_preview_url: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      options: [
        { id: 'video_hd_mp4', label: '1080p MP4', format: 'mp4', quality: '1080p', media_type: 'video', downloadable: true },
      ],
    });

    renderComponent();
    const urlInput = screen.getByPlaceholderText(/Paste Instagram Reel or Post link/i) as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' } });
    fireEvent.click(screen.getByRole('button', { name: /^Download$/i }));

    await waitFor(() => {
      expect(screen.getByText('YouTube Demo Video')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /Watch Preview/i }));
    const iframe = screen.getByTitle('YouTube Demo Video') as HTMLIFrameElement;
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe.src).toContain('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1');

    // Now test direct MP4 URL with onError proxy fallback
    (socialApi.analyzeUrl as any).mockResolvedValue({
      id: 'mp4_456',
      title: 'Direct MP4 Clip',
      platform: 'instagram',
      source_url: 'https://www.instagram.com/reel/C8X9L0P1234/',
      media_type: 'reel',
      author: 'Creator',
      thumbnail_url: 'https://example.com/thumb.jpg',
      video_preview_url: 'https://example.com/clip.mp4',
      options: [
        { id: 'video_hd_1080', label: '1080p MP4', format: 'mp4', quality: '1080p', media_type: 'video', downloadable: true },
      ],
    });

    fireEvent.change(urlInput, { target: { value: 'https://www.instagram.com/reel/C8X9L0P1234/' } });
    fireEvent.click(screen.getByRole('button', { name: /^Download$/i }));

    await waitFor(() => {
      expect(screen.getByText('Direct MP4 Clip')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /Watch Preview/i }));
    const videoEl = document.querySelector('video') as HTMLVideoElement;
    expect(videoEl).toBeTruthy();
    expect(videoEl.getAttribute('src')).toBe('https://example.com/clip.mp4');

    // Trigger direct load failure -> switches to streaming proxy endpoint
    fireEvent.error(videoEl);
    await waitFor(() => {
      const proxiedVideo = document.querySelector('video') as HTMLVideoElement;
      expect(proxiedVideo.getAttribute('src')).toBe(
        '/api/social/proxy-preview?url=https%3A%2F%2Fexample.com%2Fclip.mp4'
      );
    });
  });

  it('renders single non-overlapping option badges, file size pills, and compact mobile tab labels', async () => {
    (socialApi.validateUrl as any).mockResolvedValue({
      valid: true,
      message: 'Valid link',
      platform: 'instagram',
    });

    (socialApi.analyzeUrl as any).mockResolvedValue({
      id: 'resp_1',
      title: 'Mobile & Tablet Responsive Clip',
      platform: 'instagram',
      source_url: 'https://www.instagram.com/reel/C8X9L0P9999/',
      media_type: 'reel',
      author: 'StudioAccount',
      options: [
        {
          id: 'opt_1080',
          label: 'Download 1080p MP4 Video',
          format: 'mp4',
          quality: '1080p HD',
          media_type: 'video',
          file_size_approx: 35022438,
          downloadable: true,
        },
      ],
    });

    renderComponent();

    // Platform switcher provides concise mobile labels marked aria-hidden so desktop button names stay unambiguous
    expect(screen.getByRole('button', { name: /Public Video URL/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /All Downloader/i })).toBeDefined();
    expect(screen.getByText('Video URL')).toBeDefined();
    expect(screen.getByText('All Media')).toBeDefined();

    // Feature badges stay on a single line cleanly with compact mobile text
    const shortBadge = screen.getByText('1080p HD');
    expect(shortBadge.parentElement?.className).toContain('whitespace-nowrap');
    expect(shortBadge.parentElement?.parentElement?.className).toContain('flex-nowrap');

    const urlInput = screen.getByPlaceholderText(/Paste Instagram Reel or Post link/i) as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: 'https://www.instagram.com/reel/C8X9L0P9999/' } });
    fireEvent.click(screen.getByRole('button', { name: /^Download$/i }));

    await waitFor(() => {
      expect(screen.getByText('1080p MP4 Video')).toBeDefined();
    });

    // Single unique size badge and quality badge inside a non-overlapping flex container
    const sizePill = screen.getByText('~33.4 MB');
    const qualityPill = screen.getByText('1080p HD', { selector: 'span.font-mono' });
    expect(sizePill).toBeDefined();
    expect(qualityPill).toBeDefined();
    expect(sizePill.parentElement?.className).toContain('flex-col');
    expect(sizePill.parentElement?.className).toContain('sm:flex-row');
  });

  it('auto-detects pasted YouTube links when starting on Instagram tab and passes video_url without stale platform error', async () => {
    const readTextMock = vi.fn().mockResolvedValue(
      'Check out this clip https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: readTextMock },
    });

    (socialApi.validateUrl as any).mockResolvedValue({
      valid: true,
      message: 'Valid public video URL',
      platform: 'video_url',
    });

    (socialApi.analyzeUrl as any).mockResolvedValue({
      id: 'yt_paste_1',
      title: 'Pasted YouTube Video',
      platform: 'youtube',
      source_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      media_type: 'video',
      author: 'ChannelName',
      thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
      video_preview_url: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      options: [
        {
          id: 'video_hd_mp4',
          label: 'Download Video (1080p MP4)',
          format: 'mp4',
          quality: '1080p HD',
          media_type: 'video',
          file_size_approx: 35000000,
          downloadable: true,
        },
      ],
    });

    const { container } = renderComponent();
    expect(container.querySelector('.max-w-5xl')).toBeInTheDocument();
    expect(container.querySelector('.pb-3')).toBeInTheDocument();

    const pasteBtn = screen.getByRole('button', { name: /Paste/i });
    fireEvent.click(pasteBtn);

    await waitFor(() => {
      expect(socialApi.validateUrl).toHaveBeenCalledWith('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      expect(socialApi.analyzeUrl).toHaveBeenCalledWith(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'video_url'
      );
      expect(screen.getByText('Pasted YouTube Video')).toBeDefined();
      expect(screen.getByText('HD Video')).toBeDefined();
    });
    expect(toast.success).not.toHaveBeenCalledWith('Pasted from clipboard!');
    expect(toast.success).not.toHaveBeenCalledWith('Media loaded successfully!');
  });

  it('shows empty clipboard warning toast when clicking Paste with empty clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: vi.fn().mockResolvedValue('   ') },
    });

    renderComponent();
    const pasteBtn = screen.getByRole('button', { name: /Paste/i });
    fireEvent.click(pasteBtn);
    fireEvent.click(pasteBtn);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Clipboard is empty. Please copy a video or post link first.',
        expect.objectContaining({ id: 'social-paste-feedback' })
      );
    });
    expect(toast.dismiss).not.toHaveBeenCalledWith('social-paste-feedback');
  });
});
