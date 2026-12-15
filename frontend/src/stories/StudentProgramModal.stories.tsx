import type { Meta, StoryObj } from '@storybook/react';
import { StudentProgramModal } from '../components/student/StudentProgramModal';

const meta: Meta<typeof StudentProgramModal> = {
  title: 'Student/StudentProgramModal',
  component: StudentProgramModal,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'AI-powered college ID verification modal unlocking the ₹99/month Student Plan tier.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof StudentProgramModal>;

export const OpenModal: Story = {
  args: {
    isOpen: true,
    onClose: () => {},
    onVerificationApproved: () => {},
    onProceedToPayment: () => {},
  },
};
