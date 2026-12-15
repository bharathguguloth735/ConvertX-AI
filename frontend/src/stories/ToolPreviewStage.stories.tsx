import type { Meta, StoryObj } from '@storybook/react';
import { useRef } from 'react';
import { ToolPreviewStage } from '../tools/common/ToolPreviewStage';

const meta: Meta<typeof ToolPreviewStage> = {
  title: 'Tools/Common/ToolPreviewStage',
  component: ToolPreviewStage,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Interactive preview canvas supporting multi-page PDF navigation, grid thumbnails, and instant file replacement.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolPreviewStage>;

export const PDFDocumentPreview: Story = {
  render: () => {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const file = new File(['mock pdf'], 'architecture_spec.pdf', { type: 'application/pdf' });
    return (
      <div className="w-[540px] max-w-full">
        <ToolPreviewStage
          file={file}
          preview={null}
          activeFileType="pdf"
          pdfThumb={null}
          pdfPageCount={4}
          isLoadingThumb={false}
          replaceInputRef={inputRef}
          acceptedMimeTypes=".pdf"
          onReplaceFile={() => {}}
          onClear={() => {}}
        />
      </div>
    );
  },
};
