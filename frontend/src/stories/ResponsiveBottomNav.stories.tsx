import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { ResponsiveBottomNav } from '../components/ResponsiveBottomNav';

const meta: Meta<typeof ResponsiveBottomNav> = {
  title: 'Layout/ResponsiveBottomNav',
  component: ResponsiveBottomNav,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={['/tools']}>
        <div className="min-h-[140px] w-full relative">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    viewport: { defaultViewport: 'mobile1' },
    docs: {
      description: {
        component:
          'Mobile sticky bottom navigation bar with Home, Tools, Quick Upload sheet trigger, AI Chat, and Profile tabs.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof ResponsiveBottomNav>;

export const MobileBottomNavigation: Story = {};
