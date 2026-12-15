import type { Meta, StoryObj } from '@storybook/react';
import { OfflineBanner } from '../components/OfflineBanner';

const meta: Meta<typeof OfflineBanner> = {
  title: 'Components/OfflineBanner',
  component: OfflineBanner,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Network status banner monitoring Navigator online/offline state and PWA installability prompts.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof OfflineBanner>;

export const Default: Story = {};

export const SimulatedOfflineBanner: Story = {
  render: () => {
    window.dispatchEvent(new Event('offline'));
    return (
      <div className="w-[640px]">
        <OfflineBanner />
      </div>
    );
  },
};
