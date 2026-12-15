import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { ToolResultCard } from '../tools/common/ToolResultCard';

const meta: Meta<typeof ToolResultCard> = {
  title: 'Tools/Common/ToolResultCard',
  component: ToolResultCard,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="w-[480px] max-w-full">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Conversion result card showcasing output metadata, markdown/text preview pagination, download controls, and ephemeral security footer.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolResultCard>;

export const CompletedPDFResult: Story = {
  args: {
    result: {
      filename: 'contract_compressed.pdf',
      download_url: '/api/files/demo-id/download',
      compressed_size: 482000,
      original_size: 1940000,
      reduction_percent: 75,
    },
    onCopyLink: () => {},
    isCopied: false,
    onReset: () => {},
    targetExtension: 'pdf',
    toolId: 'pdf-compress',
    toolName: 'Compress PDF',
  },
};

export const MarkdownExtractionResult: Story = {
  args: {
    result: {
      filename: 'whitepaper.md',
      download_url: '/api/files/demo-md/download',
      text_preview: '## Page 1\n# ConvertX AI Specification\n- AES-256-GCM encryption\n- Multi-provider AI cascade',
    },
    onCopyLink: () => {},
    isCopied: true,
    onReset: () => {},
    targetExtension: 'md',
    toolId: 'pdf-to-md',
    toolName: 'PDF to Markdown',
  },
};
