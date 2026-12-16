import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { VideoMergerTool } from '../video/VideoMergerTool';
import * as client from '@/api/client';

vi.mock('@/api/client', () => ({
  uploadWithProgress: vi.fn(),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

describe('VideoMergerTool Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <VideoMergerTool />
      </BrowserRouter>
    );

  it('renders initial drop zone with Video Merger title', () => {
    renderComponent();
    expect(screen.getAllByText(/Merge Video Files/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Join multiple video clips into one continuous high-definition video/i).length).toBeGreaterThan(0);
  });

  it('keeps Back to Tools and compact Studio badge in a single non-wrapping row', () => {
    renderComponent();
    const backLink = screen.getByRole('link', { name: /Back to Tools/i });
    const headerRow = backLink.parentElement;
    expect(headerRow).not.toBeNull();
    expect(headerRow?.className).toContain('flex items-center justify-between');
    expect(headerRow?.className).not.toContain('flex-wrap');
    expect(backLink.className).toContain('whitespace-nowrap');

    expect(screen.getByText('ConvertX Video Studio')).toBeDefined();
    const compactLabel = screen.getByText('Video Studio');
    expect(compactLabel).toBeDefined();
    expect(compactLabel.parentElement?.className).toContain('whitespace-nowrap');
    expect(compactLabel.parentElement?.className).toContain('bg-brand-50');
  });

  it('handles video files drop and displays video sequence list', async () => {
    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    const clip1 = new File(['mock video 1'], 'scene1.mp4', { type: 'video/mp4' });
    const clip2 = new File(['mock video 2'], 'scene2.mp4', { type: 'video/mp4' });

    fireEvent.change(dropInput, { target: { files: [clip1, clip2] } });

    await waitFor(() => {
      expect(screen.getByText('scene1.mp4')).toBeDefined();
      expect(screen.getByText('scene2.mp4')).toBeDefined();
      expect(screen.getByText(/Video Clip Sequence/i)).toBeDefined();
    });
  });

  it('initiates video merge upload and renders success download card', async () => {
    (client.uploadWithProgress as any).mockResolvedValue({
      data: {
        output_file_id: 'out_video_456',
        filename: 'merged_video.mp4',
        download_url: '/api/files/download/out_video_456',
      },
    });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const clip1 = new File(['mock video 1'], 'clip1.mp4', { type: 'video/mp4' });
    const clip2 = new File(['mock video 2'], 'clip2.mp4', { type: 'video/mp4' });
    fireEvent.change(dropInput, { target: { files: [clip1, clip2] } });

    await waitFor(() => {
      expect(screen.getByText(/Merge 2 Video Clips/i)).toBeDefined();
    });

    const mergeBtn = screen.getByRole('button', { name: /Merge 2 Video Clips/i });
    fireEvent.click(mergeBtn);

    await waitFor(() => {
      expect(screen.getByText(/Video Merged Successfully!/i)).toBeDefined();
      expect(screen.getByText(/Download Merged Video/i)).toBeDefined();
    });
  });

  it('opens video clip in verification modal, navigates clips, and closes only modal on Escape', async () => {
    const createObjectUrlMock = vi.fn(() => 'blob:mock-video-url');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectUrlMock });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectUrlMock });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const clip1 = new File(['mock video 1'], 'clip1.mp4', { type: 'video/mp4' });
    const clip2 = new File(['mock video 2'], 'clip2.mp4', { type: 'video/mp4' });
    fireEvent.change(dropInput, { target: { files: [clip1, clip2] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Open clip1\.mp4$/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Open clip1\.mp4$/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Video Preview: clip1\.mp4/i })).toBeDefined();
      expect(screen.getByText('Clip 1 of 2')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /Next Clip/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Video Preview: clip2\.mp4/i })).toBeDefined();
      expect(screen.getByText('Clip 2 of 2')).toBeDefined();
    });

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    expect(screen.getByText('clip1.mp4')).toBeDefined();
    expect(screen.getByText('clip2.mp4')).toBeDefined();
  });
});
