import type { Meta, StoryObj } from '@storybook/react';
import { StudentBanner } from '../components/subscription/StudentBanner';

const meta: Meta<typeof StudentBanner> = {
  title: 'Subscription/StudentBanner',
  component: StudentBanner,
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
          'Promotional student verification banner for Free users and verified student tier status banner.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof StudentBanner>;

export const EligibleFreeUserPrompt: Story = {
  args: {
    activePlanId: 'free',
    studentStatus: { is_eligible_for_9_rupees: false },
    nextPlan: { id: 'pro', name: 'Pro Plan', price: 499 },
    handleSelectPlan: () => {},
    setIsStudentModalOpen: () => {},
  },
};

export const VerifiedStudentStrip: Story = {
  args: {
    activePlanId: 'student',
    studentStatus: { is_eligible_for_9_rupees: true },
    nextPlan: { id: 'pro', name: 'Pro Plan', price: 499 },
    handleSelectPlan: () => {},
    setIsStudentModalOpen: () => {},
  },
};
