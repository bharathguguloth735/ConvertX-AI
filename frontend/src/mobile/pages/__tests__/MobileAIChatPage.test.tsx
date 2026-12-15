import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MobileAIChatPage from '../MobileAIChatPage';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn(),
  },
}));

vi.mock('@/store/authStore', () => ({
  useAuthStore: () => ({
    user: { id: 'u1', email: 'test@example.com', full_name: 'Test User' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

describe('MobileAIChatPage XSS hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('escapes HTML tags and event handlers in chat responses while preserving bold formatting', async () => {
    const postMock = apiClient.post as ReturnType<typeof vi.fn>;
    postMock
      .mockResolvedValueOnce({ data: { file_id: 'doc-1' } })
      .mockResolvedValueOnce({
        data: {
          answer: '**Safe Bold** <script>window.__xss=true</script><img src=x onerror="alert(1)" />',
        },
      });

    const { container } = render(
      <MemoryRouter>
        <MobileAIChatPage />
      </MemoryRouter>
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new File(['hello'], 'contract.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith('/files/upload', expect.any(FormData));
    });

    const input = screen.getByPlaceholderText('Ask a question...');
    fireEvent.change(input, { target: { value: '<svg onload=alert(1)>' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('Safe Bold')).toBeInTheDocument();
    });

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[onerror]')).toBeNull();
    expect(container.querySelector('svg[onload]')).toBeNull();
    expect(screen.getByText(/<script>window\.__xss=true<\/script>/)).toBeInTheDocument();
  });
});
