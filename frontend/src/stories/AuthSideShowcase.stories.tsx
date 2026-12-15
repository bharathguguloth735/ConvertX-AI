import type { Meta, StoryObj } from '@storybook/react';
import { AuthSideShowcase } from '../components/auth/AuthSideShowcase';

const meta: Meta<typeof AuthSideShowcase> = {
  title: 'Auth/AuthSideShowcase',
  component: AuthSideShowcase,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Branded feature showcase column paired with authentication forms on desktop viewports.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof AuthSideShowcase>;

export const Default: Story = {};
