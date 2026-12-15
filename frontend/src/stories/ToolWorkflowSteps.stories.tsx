import type { Meta, StoryObj } from '@storybook/react';
import { ToolWorkflowSteps } from '../tools/common/ToolWorkflowSteps';

const meta: Meta<typeof ToolWorkflowSteps> = {
  title: 'Tools/Common/ToolWorkflowSteps',
  component: ToolWorkflowSteps,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Three-step visual workflow guide demonstrating tool operation to reduce user friction and enhance conversion clarity.',
      },
    },
  },
  argTypes: {
    steps: {
      control: 'object',
      description:
        'Array of workflow steps with numeric index, step title, and descriptive explanation.',
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolWorkflowSteps>;

/**
 * Default standard 3-step document conversion workflow.
 */
export const DefaultWorkflow: Story = {
  args: {},
};

/**
 * Custom PDF merge process steps with drag-and-drop sequencing guidance.
 */
export const CustomPDFMergeWorkflow: Story = {
  args: {
    steps: [
      { step: 1, title: 'Add Multiple PDFs', desc: 'Select or drag up to 20 documents' },
      { step: 2, title: 'Arrange & Reorder', desc: 'Sort pages and select compression preset' },
      { step: 3, title: 'Instant Download', desc: 'Download combined PDF with lossless quality' },
    ],
  },
};

/**
 * Multi-stage AI intelligence workflow (upload, Gemini neural extraction, structured export).
 */
export const AIIntelligenceWorkflow: Story = {
  args: {
    steps: [
      { step: 1, title: 'Upload Source Document', desc: 'Financial reports, PDFs, or contracts' },
      { step: 2, title: 'Gemini Deep Extraction', desc: 'Structured analysis & OCR parsing' },
      { step: 3, title: 'Interactive Export', desc: 'Download structured JSON, CSV, or Markdown' },
    ],
  },
};
