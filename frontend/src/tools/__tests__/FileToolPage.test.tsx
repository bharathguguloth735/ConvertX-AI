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
  });
});
