import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { AudioMergerTool } from '../audio/AudioMergerTool';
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

describe('AudioMergerTool Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <AudioMergerTool />
      </BrowserRouter>
    );

  it('renders initial drop zone with Audio Merger title', () => {
    renderComponent();
    expect(screen.getAllByText(/Merge Audio Files/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Combine multiple audio tracks into a seamless single audio file/i).length).toBeGreaterThan(0);
  });

  it('keeps Back to Tools and compact Studio badge in a single non-wrapping row', () => {
    renderComponent();
    const backLink = screen.getByRole('link', { name: /Back to Tools/i });
    const headerRow = backLink.parentElement;
    expect(headerRow).not.toBeNull();
    expect(headerRow?.className).toContain('flex items-center justify-between');
    expect(headerRow?.className).not.toContain('flex-wrap');
    expect(backLink.className).toContain('whitespace-nowrap');

    expect(screen.getByText('ConvertX Audio Studio')).toBeDefined();
    const compactLabel = screen.getByText('Audio Studio');
    expect(compactLabel).toBeDefined();
    expect(compactLabel.parentElement?.className).toContain('whitespace-nowrap');
    expect(compactLabel.parentElement?.className).toContain('bg-brand-50');
  });

  it('handles audio files drop and displays track sequence list', async () => {
    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    const track1 = new File(['mock audio 1'], 'intro.mp3', { type: 'audio/mpeg' });
    const track2 = new File(['mock audio 2'], 'outro.wav', { type: 'audio/wav' });

    fireEvent.change(dropInput, { target: { files: [track1, track2] } });

    await waitFor(() => {
      expect(screen.getByText('intro.mp3')).toBeDefined();
      expect(screen.getByText('outro.wav')).toBeDefined();
      expect(screen.getByText(/Audio Track Timeline/i)).toBeDefined();
    });

    const trackMeta = screen.getAllByText(/MB • Audio Track/i)[0];
    expect(trackMeta.className).toContain('whitespace-nowrap');
    const studioGrid = screen.getByText(/Audio Track Timeline/i).closest('.grid');
    expect(studioGrid?.className).toContain('gap-3');
  });

  it('initiates audio merge upload and renders success download card', async () => {
    (client.uploadWithProgress as any).mockResolvedValue({
      data: {
        output_file_id: 'out_audio_123',
        filename: 'merged_audio.mp3',
        download_url: '/api/files/download/out_audio_123',
      },
    });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const track1 = new File(['mock audio 1'], 'track1.mp3', { type: 'audio/mpeg' });
    const track2 = new File(['mock audio 2'], 'track2.mp3', { type: 'audio/mpeg' });
    fireEvent.change(dropInput, { target: { files: [track1, track2] } });

    await waitFor(() => {
      expect(screen.getByText(/Merge 2 Audio Tracks/i)).toBeDefined();
    });

    const mergeBtn = screen.getByRole('button', { name: /Merge 2 Audio Tracks/i });
    fireEvent.click(mergeBtn);

    await waitFor(() => {
      expect(screen.getByText(/Audio Merged Successfully!/i)).toBeDefined();
      expect(screen.getByText(/Download Merged Audio/i)).toBeDefined();
    });
  });

  it('opens audio track in verification modal, navigates tracks, and closes only modal on Escape', async () => {
    const createObjectUrlMock = vi.fn(() => 'blob:mock-audio-url');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectUrlMock });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectUrlMock });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const track1 = new File(['mock audio 1'], 'track1.mp3', { type: 'audio/mpeg' });
    const track2 = new File(['mock audio 2'], 'track2.wav', { type: 'audio/wav' });
    fireEvent.change(dropInput, { target: { files: [track1, track2] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Open track1\.mp3$/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Open track1\.mp3$/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Audio Preview: track1\.mp3/i })).toBeDefined();
      expect(screen.getByText('Track 1 of 2')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /Next Track/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Audio Preview: track2\.wav/i })).toBeDefined();
      expect(screen.getByText('Track 2 of 2')).toBeDefined();
    });

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    expect(screen.getByText('track1.mp3')).toBeDefined();
    expect(screen.getByText('track2.wav')).toBeDefined();
  });
});
