import type { Meta, StoryObj } from '@storybook/react';
import { OnboardingModal } from '../components/OnboardingModal';

const meta: Meta<typeof OnboardingModal> = {
  title: 'Components/OnboardingModal',
  component: OnboardingModal,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Multi-step interactive onboarding walkthrough introducing PDF, AI intelligence, privacy guarantees, and mobile PWA features.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof OnboardingModal>;

export const ForceVisible: Story = {
  args: {
    forceShow: true,
    onDismiss: () => {},
  },
};
