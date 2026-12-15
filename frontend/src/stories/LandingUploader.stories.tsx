import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { LandingUploader } from '../components/LandingUploader';

const meta: Meta<typeof LandingUploader> = {
  title: 'Components/LandingUploader',
  component: LandingUploader,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="max-w-2xl mx-auto p-4">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Hero drag-and-drop multi-format uploader auto-detecting file extensions and suggesting instant conversion actions.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof LandingUploader>;

export const Default: Story = {};
