import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { CropPreviewControls, CropMargins } from '../components/CropPreviewControls';

const meta: Meta<typeof CropPreviewControls> = {
  title: 'Tools/Preview/CropPreviewControls',
  component: CropPreviewControls,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Interactive margin, aspect-ratio preset, and target-KB size cropping controls for PDF and image documents.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CropPreviewControls>;

const INITIAL_MARGINS: CropMargins = {
  uniform: true,
  globalMargin: 24,
  top: 24,
  bottom: 24,
  left: 24,
  right: 24,
  enableTargetSize: false,
  targetSizeInput: '100',
  targetUnit: 'KB',
};

export const InteractiveControls: Story = {
  render: () => {
    const [margins, setMargins] = useState<CropMargins>(INITIAL_MARGINS);
    return (
      <div className="w-[720px] max-w-full bg-white p-6 rounded-2xl border border-slate-200">
        <CropPreviewControls file={null} margins={margins} onChange={setMargins} onlyControls />
      </div>
    );
  },
};
