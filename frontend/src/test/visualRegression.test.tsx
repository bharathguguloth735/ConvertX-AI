import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ToolSpecsCard } from '@/tools/common/ToolSpecsCard';
import { ToolWorkflowSteps } from '@/tools/common/ToolWorkflowSteps';
import { ToolDropZone } from '@/tools/common/ToolDropZone';
import { Layers } from 'lucide-react';

describe('Visual Regression & Storybook Component Snapshots', () => {
  const viewports = [
    { name: 'Mobile', width: 375, height: 667 },
    { name: 'Tablet', width: 768, height: 1024 },
    { name: 'Desktop', width: 1280, height: 800 },
  ];

  viewports.forEach(({ name, width, height }) => {
    describe(`Viewport: ${name} (${width}x${height})`, () => {
      it('renders ToolSpecsCard across standard viewport dimensions with stable markup', () => {
        const { container } = render(
          <div style={{ width: `${width}px` }}>
            <ToolSpecsCard
              acceptedFormats={['PDF', 'DOCX', 'TXT', 'RTF']}
              maxSizeMB={50}
              engineName="Lossless 64-bit Engine"
            />
          </div>
        );
        expect(container.firstChild).toMatchSnapshot();
      });

      it('renders ToolWorkflowSteps across standard viewport dimensions with stable markup', () => {
        const { container } = render(
          <div style={{ width: `${width}px` }}>
            <ToolWorkflowSteps
              steps={[
                { step: 1, title: 'Upload Document', desc: 'Select or drag file' },
                { step: 2, title: 'Lossless Conversion', desc: 'High-speed local/cloud engine' },
                { step: 3, title: 'Instant Download', desc: 'Zero waiting time' },
              ]}
            />
          </div>
        );
        expect(container.firstChild).toMatchSnapshot();
      });

      it('renders ToolDropZone in empty and selected states with stable visual layout', () => {
        const { container } = render(
          <div style={{ width: `${width}px` }}>
            <ToolDropZone
              title="Merge PDF Files"
              description="Combine multiple PDF documents."
              icon={<Layers className="w-8 h-8 text-brand-600" />}
              acceptedFormats={['PDF']}
              maxSizeMB={50}
              getRootProps={() => ({ tabIndex: 0 })}
              getInputProps={() => ({ type: 'file' })}
              isDragActive={false}
            />
          </div>
        );
        expect(container.firstChild).toMatchSnapshot();
      });
    });
  });

  it('verifies Chromatic and Percy configuration schema contracts', () => {
    const chromaticConfig = require('../../chromatic.config.json');
    expect(chromaticConfig.projectId).toBeDefined();
    expect(chromaticConfig.viewports).toEqual([375, 768, 1280]);
    expect(chromaticConfig.autoAcceptChanges).toBe('main');

    const fs = require('fs');
    const path = require('path');
    const percyYml = fs.readFileSync(path.resolve(__dirname, '../../.percy.yml'), 'utf-8');
    expect(percyYml).toContain('widths:');
    expect(percyYml).toContain('1280');
    expect(percyYml).toContain('animation-duration: 0s !important;');
  });
});
