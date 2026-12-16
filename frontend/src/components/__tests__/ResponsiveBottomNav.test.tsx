import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ResponsiveBottomNav } from '../ResponsiveBottomNav';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    button: ({ children, ...props }: any) => <button {...props}>{children}</button>,
    span: ({ children, ...props }: any) => <span {...props}>{children}</span>,
    nav: ({ children, ...props }: any) => <nav {...props}>{children}</nav>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
  useAnimation: () => ({ start: vi.fn() }),
}));

describe('ResponsiveBottomNav', () => {
  it('should render Home, Tools, AI Chat, and Profile nav items', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ResponsiveBottomNav />
      </MemoryRouter>
    );
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Tools')).toBeInTheDocument();
    expect(screen.getByText('AI Chat')).toBeInTheDocument();
    expect(screen.getByText('Profile')).toBeInTheDocument();
    expect(screen.getByText('Profile').closest('a')).toHaveAttribute('href', '/dashboard/settings');
  });

  it('should return null on admin routes', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <ResponsiveBottomNav />
      </MemoryRouter>
    );
    expect(container.innerHTML).toBe('');
  });

  it('should render hidden file inputs for camera and browse', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ResponsiveBottomNav />
      </MemoryRouter>
    );
    expect(document.getElementById('mobile-camera-capture')).toBeInTheDocument();
    expect(document.getElementById('mobile-file-browse')).toBeInTheDocument();
  });

  it('opens upload sheet and shows quick jump actions', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ResponsiveBottomNav />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByLabelText('Upload and Scan Files'));
    expect(await screen.findByText('Upload & Create')).toBeInTheDocument();
    expect(screen.getByText('Take Photo / Scan')).toBeInTheDocument();

    const sheet = screen.getByTestId('mobile-quick-upload-sheet');
    expect(sheet.className).toContain('max-h-[calc(100dvh-6.5rem-var(--network-banner-height,0px))]');
    expect(sheet.className).toContain('pb-4');
    expect(sheet.className).not.toContain('max-h-[88vh]');

    const editCardLabel = screen.getByText('Edit & Sign PDF');
    const aiChatCardLabel = screen.getByText('AI Document Chat');
    expect(editCardLabel.className).toContain('whitespace-nowrap');
    expect(aiChatCardLabel.className).toContain('whitespace-nowrap');

    fireEvent.click(editCardLabel);
    expect(mockNavigate).toHaveBeenCalledWith('/tools/pdf/edit', expect.anything());
  });

  it('opens conversion options when a file is selected and handles camera fallback', async () => {
    render(
      <MemoryRouter initialEntries={['/tools']}>
        <ResponsiveBottomNav />
      </MemoryRouter>
    );

    const fileInput = document.getElementById('mobile-file-browse') as HTMLInputElement;
    const pdfFile = new File(['%PDF-1.4'], 'contract.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    expect(await screen.findByText('Convert File')).toBeInTheDocument();
    expect(screen.getByText('contract.pdf')).toBeInTheDocument();
    expect(screen.getByText('Microsoft Word')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Microsoft Word'));
    expect(mockNavigate).toHaveBeenCalledWith('/tools/pdf/to-word', expect.anything());

    const camInput = document.getElementById('mobile-camera-capture') as HTMLInputElement;
    const photoFile = new File(['img'], 'scan.jpg', { type: 'image/jpeg' });
    fireEvent.change(camInput, { target: { files: [photoFile] } });
    expect(mockNavigate).toHaveBeenCalledWith('/tools/pdf/scan', expect.anything());
  });
});
