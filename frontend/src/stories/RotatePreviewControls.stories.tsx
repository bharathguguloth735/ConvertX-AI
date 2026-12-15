import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { RotatePreviewControls } from '../components/RotatePreviewControls';

const meta: Meta<typeof RotatePreviewControls> = {
  title: 'Tools/Preview/RotatePreviewControls',
  component: RotatePreviewControls,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Interactive rotation controls for 90°/180°/270° document and image orientation adjustments.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof RotatePreviewControls>;

export const InteractiveRotation: Story = {
  render: () => {
    const [angle, setAngle] = useState(90);
    return (
      <div className="w-[460px] max-w-full bg-white p-6 rounded-2xl border border-slate-200">
        <RotatePreviewControls file={null} angle={angle} setAngle={setAngle} onlyControls />
      </div>
    );
  },
};
