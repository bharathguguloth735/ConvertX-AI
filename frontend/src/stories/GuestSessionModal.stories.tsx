import type { Meta, StoryObj } from '@storybook/react';
import { GuestSessionModal } from '../components/GuestSessionModal';

const meta: Meta<typeof GuestSessionModal> = {
  title: 'Components/GuestSessionModal',
  component: GuestSessionModal,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Optional guest session modal component (intentionally non-blocking so visitors explore and convert files immediately).',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof GuestSessionModal>;

export const Default: Story = {};
