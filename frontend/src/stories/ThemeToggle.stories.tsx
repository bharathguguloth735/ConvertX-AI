import type { Meta, StoryObj } from '@storybook/react';
import { ThemeToggle } from '../components/ThemeToggle';

const meta: Meta<typeof ThemeToggle> = {
  title: 'Components/ThemeToggle',
  component: ThemeToggle,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Accessible dark/light mode toggle button integrating with Zustand themeStore.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ThemeToggle>;

export const Default: Story = {
  render: () => (
    <div className="flex items-center gap-4 p-6 bg-white dark:bg-slate-900 rounded-2xl border">
      <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Theme:</span>
      <ThemeToggle />
    </div>
  ),
};

export const CustomStyled: Story = {
  args: {
    className: 'scale-125 shadow-lg',
  },
};

export const MultipleSynced: Story = {
  render: () => (
    <div className="flex items-center gap-6 p-6 bg-slate-50 rounded-2xl">
      <ThemeToggle />
      <ThemeToggle />
      <ThemeToggle />
      <span className="text-xs text-slate-500">All three share the same Zustand store</span>
    </div>
  ),
};
