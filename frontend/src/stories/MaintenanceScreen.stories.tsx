import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { MaintenanceScreen } from '../components/MaintenanceScreen';

const meta: Meta<typeof MaintenanceScreen> = {
  title: 'Components/MaintenanceScreen',
  component: MaintenanceScreen,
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
          'Full-page maintenance mode overlay displaying downtime countdown timer, platform status summary, and admin override login.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof MaintenanceScreen>;

export const Default: Story = {};
