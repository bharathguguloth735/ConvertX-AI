import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { EnterprisePlanCard } from '../components/subscription/EnterprisePlanCard';

const meta: Meta<typeof EnterprisePlanCard> = {
  title: 'Subscription/EnterprisePlanCard',
  component: EnterprisePlanCard,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="max-w-4xl mx-auto p-4">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Dedicated Enterprise VIP plan summary panel detailing SLA compute, 200 GB encrypted vault, and API access.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof EnterprisePlanCard>;

export const ActiveEnterpriseAccount: Story = {
  args: {
    conversionsUsed: 1482,
    storageUsedGb: 42.6,
    aiUsed: 910,
  },
};
