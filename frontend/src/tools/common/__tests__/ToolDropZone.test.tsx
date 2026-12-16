import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Layers } from 'lucide-react';
import { ToolDropZone } from '../ToolDropZone';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : _key),
  }),
}));

describe('ToolDropZone single identity header layout', () => {
  const baseProps = {
    title: 'PDF to WORD',
    description: 'Convert PDF files to editable Word (DOCX) documents',
    acceptedFormats: ['PDF'],
    maxSizeMB: 10,
    getRootProps: () => ({ tabIndex: 0 }),
    getInputProps: () => ({ type: 'file' }),
    isDragActive: false,
  };

  it('removes the upper mobile/tablet duplicate hero and renders title, description, and icon once in the details card', () => {
    const { container } = render(
      <ToolDropZone
        {...baseProps}
        icon={<Layers data-testid="tool-identity-icon" className="w-6 h-6" />}
      />
    );

    expect(container.querySelector('.lg\\:hidden')).toBeNull();
    expect(screen.getAllByText('PDF to WORD')).toHaveLength(1);
    expect(screen.getAllByText('Convert PDF files to editable Word (DOCX) documents')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'PDF to WORD' })).toBeInTheDocument();
    expect(screen.getAllByTestId('tool-identity-icon')).toHaveLength(1);
  });

  it('renders string emoji icon once without upper duplicate hero', () => {
    render(<ToolDropZone {...baseProps} icon="📄" />);

    expect(screen.getAllByText('PDF to WORD')).toHaveLength(1);
    expect(screen.getAllByText('Convert PDF files to editable Word (DOCX) documents')).toHaveLength(1);
    expect(screen.getAllByText('📄')).toHaveLength(1);
  });

  it('keeps single title and icon when a file is selected', () => {
    const file = new File(['hello'], 'sample.pdf', { type: 'application/pdf' });
    render(
      <ToolDropZone
        {...baseProps}
        icon={<Layers data-testid="tool-identity-icon" className="w-6 h-6" />}
        selectedFile={file}
      />
    );

    expect(screen.getAllByText('PDF to WORD')).toHaveLength(1);
    expect(screen.getAllByTestId('tool-identity-icon')).toHaveLength(1);
  });
});
