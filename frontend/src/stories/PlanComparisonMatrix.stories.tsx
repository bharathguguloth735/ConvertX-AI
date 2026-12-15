import type { Meta, StoryObj } from '@storybook/react';
import { PlanComparisonMatrix } from '../components/subscription/PlanComparisonMatrix';

const meta: Meta<typeof PlanComparisonMatrix> = {
  title: 'Subscription/PlanComparisonMatrix',
  component: PlanComparisonMatrix,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Side-by-side plan capability comparison matrix highlighting the user’s active subscription tier.',
      },
    },
  },
  argTypes: {
    activePlanId: {
      control: 'select',
      options: ['free', 'student', 'pro', 'business', 'enterprise'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof PlanComparisonMatrix>;

export const ProActive: Story = { args: { activePlanId: 'pro' } };
export const FreeActive: Story = { args: { activePlanId: 'free' } };
export const EnterpriseActive: Story = { args: { activePlanId: 'enterprise' } };
