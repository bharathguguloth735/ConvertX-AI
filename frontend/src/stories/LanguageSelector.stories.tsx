import type { Meta, StoryObj } from '@storybook/react';
import { LanguageSelector } from '../components/LanguageSelector';

const meta: Meta<typeof LanguageSelector> = {
  title: 'Components/LanguageSelector',
  component: LanguageSelector,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Accessible i18n language selector dropdown supporting global scripts and automatic RTL directionality switching.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof LanguageSelector>;

export const Default: Story = {
  args: {
    className: '',
  },
};
