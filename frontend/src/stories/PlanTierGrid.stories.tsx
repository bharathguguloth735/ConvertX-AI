import type { Meta, StoryObj } from '@storybook/react';
import { PlanTierGrid } from '../components/subscription/PlanTierGrid';

const meta: Meta<typeof PlanTierGrid> = {
  title: 'Subscription/PlanTierGrid',
  component: PlanTierGrid,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="max-w-6xl mx-auto p-4">
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Responsive 5-tier pricing card grid (Free, Student, Pro, Business, Enterprise) with current-plan and recommended-upgrade callouts.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof PlanTierGrid>;

export const FreeTierUser: Story = {
  args: {
    activePlanId: 'free',
    activeTierIndex: 0,
    currentPlanName: 'free',
    nextPlan: { id: 'pro', name: 'Pro Plan', price: 499 },
    studentStatus: { is_eligible_for_9_rupees: false },
    handleSelectPlan: () => {},
  },
};

export const StudentEligibleUser: Story = {
  args: {
    activePlanId: 'free',
    activeTierIndex: 0,
    currentPlanName: 'free',
    nextPlan: { id: 'student', name: 'Student Plan', price: 99 },
    studentStatus: { is_eligible_for_9_rupees: true },
    handleSelectPlan: () => {},
  },
};
