import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { WatermarkPreviewControls, WatermarkSettings } from '../components/WatermarkPreviewControls';

const meta: Meta<typeof WatermarkPreviewControls> = {
  title: 'Tools/Preview/WatermarkPreviewControls',
  component: WatermarkPreviewControls,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Interactive PDF watermark configuration panel supporting single/dense/continuous stamps, colors, opacity, and rotation.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof WatermarkPreviewControls>;

const INITIAL_SETTINGS: WatermarkSettings = {
  text: 'CONFIDENTIAL',
  mode: 'continuous',
  fontSize: 36,
  fontColor: '#64748b',
  opacity: 0.35,
  rotation: 45,
  hSpacing: 120,
  vSpacing: 120,
  layer: 'foreground',
};

export const InteractiveSettings: Story = {
  render: () => {
    const [settings, setSettings] = useState<WatermarkSettings>(INITIAL_SETTINGS);
    const handleChange = (key: keyof WatermarkSettings, value: unknown) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    };
    return (
      <div className="w-[520px] max-w-full bg-white p-6 rounded-2xl border border-slate-200">
        <WatermarkPreviewControls file={null} settings={settings} onChange={handleChange} onlyControls />
      </div>
    );
  },
};
