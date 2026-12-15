import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { Inbox, Search, FileText, Upload, Zap } from 'lucide-react';
import {
  EmptyState,
  EmptyFiles,
  EmptyFavorites,
  EmptyHistory,
  EmptySearchResults,
  EmptyAnalytics,
} from '../components/EmptyState';

const meta: Meta<typeof EmptyState> = {
  title: 'Components/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="max-w-lg mx-auto p-8 bg-white rounded-2xl shadow-sm">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Accessible empty state placeholder rendered when lists, search results, or dashboards have no content.',
      },
    },
  },
  argTypes: {
    size: { control: 'select', options: ['sm', 'md', 'lg'] },
    title: { control: 'text' },
    description: { control: 'text' },
  },
};

export default meta;
type Story = StoryObj<typeof EmptyState>;

export const Default: Story = {
  args: {
    icon: Inbox,
    title: 'No items found',
    description: 'Get started by creating your first item.',
    action: { label: 'Create Item', to: '/create', icon: Zap },
    size: 'md',
  },
};

export const NoFiles: Story = { render: () => <EmptyFiles /> };
export const NoFavorites: Story = { render: () => <EmptyFavorites /> };
export const NoHistory: Story = { render: () => <EmptyHistory /> };
export const NoSearchResults: Story = { render: () => <EmptySearchResults query="blockchain invoice" /> };
export const NoAnalytics: Story = { render: () => <EmptyAnalytics /> };

export const SmallSize: Story = {
  args: {
    icon: Search,
    title: 'No matches',
    description: 'Try a different search query.',
    size: 'sm',
  },
};

export const LargeSize: Story = {
  args: {
    icon: FileText,
    title: 'Welcome to ConvertX AI',
    description: 'Upload your first document to unlock powerful AI-driven conversions.',
    action: { label: 'Upload Document', to: '/tools', icon: Upload },
    secondaryAction: { label: 'Browse Tools', to: '/tools' },
    size: 'lg',
  },
};
