import type { Meta, StoryObj } from '@storybook/react';
import { OptimizedImage } from '../components/common/OptimizedImage';

const meta: Meta<typeof OptimizedImage> = {
  title: 'Components/OptimizedImage',
  component: OptimizedImage,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Zero-CLS multi-format picture wrapper serving AVIF/WebP candidates with fallback recovery and lazy decoding.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof OptimizedImage>;

export const Default: Story = {
  args: {
    src: '/logo.png',
    alt: 'ConvertXAI Brand Logo',
    width: 120,
    height: 120,
    priority: true,
    className: 'rounded-2xl border border-slate-200 p-2 bg-white shadow-xs',
  },
};
