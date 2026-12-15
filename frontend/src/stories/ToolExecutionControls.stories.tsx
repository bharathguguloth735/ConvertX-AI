import type { Meta, StoryObj } from '@storybook/react';
import { ToolExecutionControls } from '../tools/common/ToolExecutionControls';

const meta: Meta<typeof ToolExecutionControls> = {
  title: 'Tools/Common/ToolExecutionControls',
  component: ToolExecutionControls,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="w-[420px] p-4 bg-white rounded-2xl border border-slate-200">
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Unified conversion action button with multi-phase upload/processing progress bar and inline error alerts.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolExecutionControls>;

const sampleFile = new File(['sample'], 'annual_report.pdf', { type: 'application/pdf' });

export const ReadyToConvert: Story = {
  args: {
    file: sampleFile,
    uploading: false,
    uploadPercent: 0,
    defaultButtonText: 'Convert PDF to Word',
    onProcess: () => {},
    error: null,
  },
};

export const ProcessingProgress: Story = {
  args: {
    file: sampleFile,
    uploading: true,
    uploadPercent: 55,
    defaultButtonText: 'Convert PDF to Word',
    onProcess: () => {},
    error: null,
  },
};

export const DisabledNoFile: Story = {
  args: {
    file: null,
    uploading: false,
    uploadPercent: 0,
    defaultButtonText: 'Select a file first',
    onProcess: () => {},
    error: null,
  },
};
