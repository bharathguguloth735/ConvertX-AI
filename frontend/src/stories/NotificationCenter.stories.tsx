import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { NotificationCenter } from '../components/NotificationCenter';

const meta: Meta<typeof NotificationCenter> = {
  title: 'Components/NotificationCenter',
  component: NotificationCenter,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="relative p-4">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Notification center bell and popover subscribing to real-time WebSocket job completion alerts.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof NotificationCenter>;

export const Default: Story = {};
