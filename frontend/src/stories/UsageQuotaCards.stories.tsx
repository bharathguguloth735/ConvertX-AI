import type { Meta, StoryObj } from '@storybook/react';
import { UsageQuotaCards } from '../components/subscription/UsageQuotaCards';

const meta: Meta<typeof UsageQuotaCards> = {
  title: 'Subscription/UsageQuotaCards',
  component: UsageQuotaCards,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="max-w-4xl mx-auto p-4">
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Three-column quota progress visualizer for monthly file conversions, AI intelligence credits, and encrypted storage.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof UsageQuotaCards>;

export const ProPlanUsage: Story = {
  args: {
    conversionsUsed: 340,
    maxConversions: 1000,
    conversionsPct: 34,
    aiUsed: 185,
    maxAi: 500,
    aiPct: 37,
    storageUsedGb: 8.4,
    storageMaxGb: 25,
    storagePct: 33.6,
  },
};

export const UnlimitedEnterpriseUsage: Story = {
  args: {
    conversionsUsed: 2410,
    maxConversions: -1,
    conversionsPct: 100,
    aiUsed: 980,
    maxAi: -1,
    aiPct: 100,
    storageUsedGb: 64.2,
    storageMaxGb: 200,
    storagePct: 32.1,
  },
};
