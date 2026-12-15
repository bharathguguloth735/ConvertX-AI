import type { Meta, StoryObj } from '@storybook/react';
import { AdminAiAnalyticsView } from '../components/admin/AdminAiAnalyticsView';

const meta: Meta<typeof AdminAiAnalyticsView> = {
  title: 'Admin/AdminAiAnalyticsView',
  component: AdminAiAnalyticsView,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Admin telemetry console displaying AI token consumption, multi-provider circuit breaker health, and RAG retrieval benchmarks.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof AdminAiAnalyticsView>;

export const DefaultDashboard: Story = {};
