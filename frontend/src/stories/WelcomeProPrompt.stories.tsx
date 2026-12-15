import type { Meta, StoryObj } from '@storybook/react';
import { WelcomeProPrompt } from '../components/payment/WelcomeProPrompt';

const meta: Meta<typeof WelcomeProPrompt> = {
  title: 'Payment/WelcomeProPrompt',
  component: WelcomeProPrompt,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Post-upgrade celebration slot kept lightweight for non-intrusive checkout completion.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof WelcomeProPrompt>;

export const Default: Story = {
  args: {
    isOpen: true,
    onClose: () => {},
  },
};
