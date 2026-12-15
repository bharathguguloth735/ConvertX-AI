import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { AICreditGateModal } from '../components/ai/AICreditGateModal';

const meta: Meta<typeof AICreditGateModal> = {
  title: 'AI/AICreditGateModal',
  component: AICreditGateModal,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Interactive gate dialog prompting guests to sign in for 20 free AI credits or logged-in users to upgrade exhausted credit quotas.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof AICreditGateModal>;

export const GuestTrialExhausted: Story = {
  args: {
    reason: {
      kind: 'guest_login_required',
      message: 'You have completed your 1-time free Guest AI evaluation. Sign in to receive 20 complimentary credits.',
      freeCreditsOnSignup: 20,
      recommendedPlan: 'pro',
    },
    onClose: () => {},
  },
};

export const UpgradeRequired: Story = {
  args: {
    reason: {
      kind: 'upgrade_required',
      message: 'Your monthly AI credits have been used up. Upgrade to Pro for 500 monthly AI Intelligence credits.',
      creditsUsed: 20,
      creditsLimit: 20,
      creditsRemaining: 0,
      currentPlan: 'free',
      recommendedPlan: 'pro',
    },
    onClose: () => {},
  },
};
