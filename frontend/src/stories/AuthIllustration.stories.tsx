import type { Meta, StoryObj } from '@storybook/react';
import { AuthIllustration } from '../components/auth/AuthIllustration';

const meta: Meta<typeof AuthIllustration> = {
  title: 'Auth/AuthIllustration',
  component: AuthIllustration,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Vector workspace illustration displayed alongside login and account registration panels.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof AuthIllustration>;

export const Default: Story = {};
