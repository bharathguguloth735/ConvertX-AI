import type { Meta, StoryObj } from '@storybook/react';
import { OnboardingChecklist } from '../components/OnboardingChecklist';

const meta: Meta<typeof OnboardingChecklist> = {
  title: 'Components/OnboardingChecklist',
  component: OnboardingChecklist,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Floating setup checklist widget tracking workspace onboarding progress with radial completion ring.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof OnboardingChecklist>;

export const InProgress: Story = {
  args: {
    items: [
      { id: '1', label: 'Upload first PDF document', done: true, href: '/tools/pdf/merge' },
      { id: '2', label: 'Try AI Document Analyzer', done: true, href: '/tools/ai/analyzer' },
      { id: '3', label: 'Explore Batch Converter', done: false, href: '/tools/batch-converter' },
      { id: '4', label: 'Enable Workspace Dark Mode', done: false, href: '#' },
    ],
    onClose: () => {},
  },
};

export const Completed: Story = {
  args: {
    items: [
      { id: '1', label: 'Upload first PDF document', done: true },
      { id: '2', label: 'Try AI Document Analyzer', done: true },
      { id: '3', label: 'Explore Batch Converter', done: true },
    ],
    onClose: () => {},
  },
};
