import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { BackToToolsButton } from '../components/BackToToolsButton';

const meta: Meta<typeof BackToToolsButton> = {
  title: 'Components/BackToToolsButton',
  component: BackToToolsButton,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={['/tools/pdf/merge']}>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Context-aware navigation button returning users cleanly to the tools catalog or previously filtered category.',
      },
    },
  },
  argTypes: {
    label: { control: 'text' },
    defaultCategory: { control: 'select', options: ['all', 'pdf', 'image', 'audio', 'video', 'ai'] },
    showIcon: { control: 'boolean' },
  },
};

export default meta;
type Story = StoryObj<typeof BackToToolsButton>;

export const Default: Story = {
  args: {
    label: 'Back to Tools',
    showIcon: true,
  },
};

export const PDFCategoryContext: Story = {
  args: {
    label: 'Back to PDF Studio',
    defaultCategory: 'pdf',
    showIcon: true,
  },
};
