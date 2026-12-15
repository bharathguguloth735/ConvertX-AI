import type { Meta, StoryObj } from '@storybook/react';
import { FileFlowBackground } from '../components/FileFlowBackground';

const meta: Meta<typeof FileFlowBackground> = {
  title: 'Layout/FileFlowBackground',
  component: FileFlowBackground,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Ambient background canvas supporting default dot-matrix, aurora, cyber grid, fluid mesh, and minimal wallpaper styles.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof FileFlowBackground>;

export const DefaultBackdrop: Story = {
  render: () => (
    <div className="relative w-full h-[320px] flex items-center justify-center">
      <FileFlowBackground />
      <div className="relative z-10 px-6 py-4 rounded-2xl bg-white/90 border border-slate-200 shadow-sm text-sm font-semibold text-slate-800">
        Ambient Workspace Canvas
      </div>
    </div>
  ),
};
