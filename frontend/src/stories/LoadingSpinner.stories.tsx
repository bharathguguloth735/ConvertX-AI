import type { Meta, StoryObj } from '@storybook/react';
import {
  Spinner,
  PageLoading,
  SkeletonCard,
  SkeletonList,
  LoadingButton,
} from '../components/LoadingSpinner';

const meta: Meta<typeof Spinner> = {
  title: 'Components/LoadingSpinner',
  component: Spinner,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Accessible loading indicators including inline spinners, full-page branded loading screens, skeleton placeholders, and loading button states.',
      },
    },
  },
  argTypes: {
    size: {
      control: 'select',
      options: ['xs', 'sm', 'md', 'lg', 'xl'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof Spinner>;

export const Default: Story = {
  args: {
    size: 'md',
  },
};

export const SpinnerSizes: Story = {
  render: () => (
    <div className="flex items-center gap-6 p-6">
      <div className="text-center">
        <Spinner size="xs" />
        <p className="text-xs mt-2 text-slate-500">xs</p>
      </div>
      <div className="text-center">
        <Spinner size="sm" />
        <p className="text-xs mt-2 text-slate-500">sm</p>
      </div>
      <div className="text-center">
        <Spinner size="md" />
        <p className="text-xs mt-2 text-slate-500">md</p>
      </div>
      <div className="text-center">
        <Spinner size="lg" />
        <p className="text-xs mt-2 text-slate-500">lg</p>
      </div>
      <div className="text-center">
        <Spinner size="xl" />
        <p className="text-xs mt-2 text-slate-500">xl</p>
      </div>
    </div>
  ),
};

export const FullPageLoading: Story = {
  render: () => (
    <div className="bg-slate-50 rounded-2xl p-4">
      <PageLoading message="Preparing your workspace…" />
    </div>
  ),
};

export const SkeletonCards: Story = {
  render: () => (
    <div className="grid grid-cols-2 gap-4 max-w-md p-4">
      <SkeletonCard />
      <SkeletonCard />
    </div>
  ),
};

export const SkeletonRows: Story = {
  render: () => (
    <div className="max-w-md p-4">
      <SkeletonList rows={5} />
    </div>
  ),
};

export const LoadingButtons: Story = {
  render: () => (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex gap-4">
        <LoadingButton loading={false} variant="primary">Convert PDF</LoadingButton>
        <LoadingButton loading={true} loadingText="Converting…" variant="primary">Convert PDF</LoadingButton>
      </div>
      <div className="flex gap-4">
        <LoadingButton loading={false} variant="secondary">Download</LoadingButton>
        <LoadingButton loading={true} loadingText="Downloading…" variant="secondary">Download</LoadingButton>
      </div>
      <div className="flex gap-4">
        <LoadingButton loading={false} variant="danger">Delete</LoadingButton>
        <LoadingButton loading={true} loadingText="Deleting…" variant="danger">Delete</LoadingButton>
      </div>
    </div>
  ),
};
