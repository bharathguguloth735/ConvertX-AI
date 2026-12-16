import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Layers } from 'lucide-react';
import { ToolDropZone } from '../ToolDropZone';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : _key),
  }),
}));

describe('ToolDropZone header icon layout', () => {
  const baseProps = {
    title: 'PDF to WORD',
    description: 'Convert PDF files to editable Word (DOCX) documents',
    acceptedFormats: ['PDF'],
    maxSizeMB: 10,
    getRootProps: () => ({ tabIndex: 0 }),
    getInputProps: () => ({ type: 'file' }),
    isDragActive: false,
  };

  it('renders only one tool identity icon (no upper duplicate above mobile/tablet hero title)', () => {
    render(
      <ToolDropZone
        {...baseProps}
        icon={<Layers data-testid="tool-identity-icon" className="w-6 h-6" />}
      />
    );

    const h1 = screen.getByRole('heading', { level: 1, name: 'PDF to WORD' });
    const upperHero = h1.parentElement;
    expect(upperHero).toBeTruthy();
    expect(upperHero?.querySelector('[data-testid="tool-identity-icon"]')).toBeNull();

    expect(screen.getAllByTestId('tool-identity-icon')).toHaveLength(1);
    const h2 = screen.getByRole('heading', { level: 2, name: 'PDF to WORD' });
    const identityRow = h2.closest('.flex');
    expect(identityRow?.querySelector('[data-testid="tool-identity-icon"]')).not.toBeNull();
  });

  it('renders string emoji icon once in the details card without duplicating it above h1', () => {
    render(<ToolDropZone {...baseProps} icon="📄" />);

    const h1 = screen.getByRole('heading', { level: 1, name: 'PDF to WORD' });
    expect(h1.parentElement).not.toHaveTextContent('📄');
    expect(screen.getAllByText('📄')).toHaveLength(1);
  });

  it('keeps a single tool identity icon when a file is selected', () => {
    const file = new File(['hello'], 'sample.pdf', { type: 'application/pdf' });
    render(
      <ToolDropZone
        {...baseProps}
        icon={<Layers data-testid="tool-identity-icon" className="w-6 h-6" />}
        selectedFile={file}
      />
    );

    expect(screen.getAllByTestId('tool-identity-icon')).toHaveLength(1);
  });
});
