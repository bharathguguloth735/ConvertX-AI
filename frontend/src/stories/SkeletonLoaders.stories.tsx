import type { Meta, StoryObj } from '@storybook/react';
import { ConvertXPageSkeleton, Skeleton } from '../components/SkeletonLoaders';

const meta: Meta<typeof ConvertXPageSkeleton> = {
  title: 'Components/SkeletonLoaders',
  component: ConvertXPageSkeleton,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Zero-CLS branded page skeleton and atomic shimmer primitives for route loading and low-bandwidth fallbacks.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof ConvertXPageSkeleton>;

export const FullPageSkeleton: Story = {};

export const ShimmerPrimitives: Story = {
  render: () => (
    <div className="max-w-md mx-auto p-6 space-y-3 bg-white rounded-2xl border border-slate-200">
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  ),
};
