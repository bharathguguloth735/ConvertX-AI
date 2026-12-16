import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import PDFSplitStudio from '../PDFSplitStudio';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : _key),
  }),
}));

describe('PDFSplitStudio Dropzone Layout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses the standard rectangular ToolDropZone box matching other tools instead of a tall square box', () => {
    render(
      <BrowserRouter>
        <PDFSplitStudio />
      </BrowserRouter>
    );

    const dropZone = document.getElementById('file-drop-zone');
    expect(dropZone).not.toBeNull();
    expect(dropZone?.className).toContain('min-h-[170px]');
    expect(dropZone?.className).not.toContain('min-h-[480px]');
    expect(dropZone?.className).toContain('rounded-lg');

    expect(screen.getByRole('heading', { level: 1, name: 'Split PDF Pages' })).toBeInTheDocument();
    expect(screen.getByText(/Lossless 64-bit Engine/i)).toBeInTheDocument();
    expect(screen.getByText(/Accepted Formats/i)).toBeInTheDocument();
    expect(screen.getByText(/Processing Workflow/i)).toBeInTheDocument();
  });
});
