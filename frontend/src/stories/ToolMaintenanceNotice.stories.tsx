import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { ToolMaintenanceNotice } from '../components/ToolMaintenanceNotice';

const meta: Meta<typeof ToolMaintenanceNotice> = {
  title: 'Tools/Common/ToolMaintenanceNotice',
  component: ToolMaintenanceNotice,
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
          'Informational maintenance notice card displayed when a single conversion tool is temporarily offline for calibration.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolMaintenanceNotice>;

export const Default: Story = {
  args: {
    toolName: 'Video Transcoder Studio',
    eta: '~20 minutes',
  },
};
