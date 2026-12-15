import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { AICreditHeaderBadge, AICreditTrackerBanner } from '../components/ai/AICreditTracker';

const meta: Meta<typeof AICreditTrackerBanner> = {
  title: 'AI/AICreditTrackerBanner',
  component: AICreditTrackerBanner,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="max-w-3xl mx-auto p-4 space-y-4">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Real-time AI credit balance banner and compact header badge tracking guest trial limits and authenticated credit allocations.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof AICreditTrackerBanner>;

export const AuthenticatedUserCredits: Story = {
  args: {
    isGuest: false,
    planName: 'Pro',
    isUnlimited: false,
    creditsUsed: 120,
    creditsLimit: 500,
    creditsRemaining: 380,
    primaryCost: 2,
    secondaryCost: 1,
    processLabel: 'Document RAG',
    secondaryLabel: 'Follow-up Q&A',
    guestTrial: {
      limit: 1,
      used: 0,
      remaining: 1,
      upload_used: false,
      questions_used: 0,
      can_ask_trial_question: false,
      exhausted: false,
    },
  },
};

export const GuestTrialActive: Story = {
  args: {
    isGuest: true,
    planName: 'Guest Trial',
    isUnlimited: false,
    creditsUsed: 0,
    creditsLimit: 1,
    creditsRemaining: 1,
    primaryCost: 1,
    guestTrial: {
      limit: 1,
      used: 0,
      remaining: 1,
      upload_used: false,
      questions_used: 0,
      can_ask_trial_question: true,
      exhausted: false,
    },
    supportsUploadAndQa: true,
  },
};

export const HeaderBadgeStates: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      <AICreditHeaderBadge
        isGuest={false}
        isUnlimited={true}
        creditsUsed={50}
        creditsLimit={-1}
        creditsRemaining={999}
        processCost={2}
        guestTrial={{
          limit: 1,
          used: 0,
          remaining: 1,
          upload_used: false,
          questions_used: 0,
          can_ask_trial_question: false,
          exhausted: false,
        }}
      />
      <AICreditHeaderBadge
        isGuest={true}
        isUnlimited={false}
        creditsUsed={0}
        creditsLimit={1}
        creditsRemaining={1}
        processCost={1}
        guestTrial={{
          limit: 1,
          used: 0,
          remaining: 1,
          upload_used: false,
          questions_used: 0,
          can_ask_trial_question: true,
          exhausted: false,
        }}
      />
    </div>
  ),
};
