import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { SubscriptionDownloadGate } from '../components/SubscriptionDownloadGate';
import type { ToolSubscriptionGateState } from '../hooks/useToolSubscriptionGate';

const meta: Meta<typeof SubscriptionDownloadGate> = {
  title: 'Subscription/SubscriptionDownloadGate',
  component: SubscriptionDownloadGate,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="max-w-lg mx-auto p-4">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Download-time tier gate allowing users to preview conversion progress freely while prompting plan upgrades when required.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof SubscriptionDownloadGate>;

const createGate = (plan: ToolSubscriptionGateState['normalizedRequiredPlan']): ToolSubscriptionGateState => ({
  toolId: 'batch-converter',
  toolName: 'Batch File Converter',
  requiredPlan: plan,
  normalizedRequiredPlan: plan,
  shortPlanLabel: plan.charAt(0).toUpperCase() + plan.slice(1),
  planLabel: `${plan.charAt(0).toUpperCase() + plan.slice(1)} Plan`,
  userPlan: 'free',
  isAuthenticated: true,
  isAdmin: false,
  isSubscriptionLocked: plan !== 'free',
  pricingUrl: `/pricing?tier=${plan}`,
});

export const ProLocked: Story = {
  args: {
    gate: createGate('pro'),
    children: <button type="button">Download Result</button>,
  },
};

export const StudentLocked: Story = {
  args: {
    gate: createGate('student'),
    children: <button type="button">Download Result</button>,
  },
};

export const UnlockedPassThrough: Story = {
  args: {
    gate: createGate('free'),
    children: (
      <button
        type="button"
        className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-sm"
      >
        Download Converted PDF
      </button>
    ),
  },
};
