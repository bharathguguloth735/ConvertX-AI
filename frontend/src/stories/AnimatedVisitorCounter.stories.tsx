import type { Meta, StoryObj } from '@storybook/react';
import { AnimatedVisitorCounter } from '../components/AnimatedVisitorCounter';

const meta: Meta<typeof AnimatedVisitorCounter> = {
  title: 'Components/AnimatedVisitorCounter',
  component: AnimatedVisitorCounter,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Real-time visitor counter pill switching between live active viewers and total all-time platform visits.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof AnimatedVisitorCounter>;

export const Default: Story = {
  args: {
    className: '',
  },
};
