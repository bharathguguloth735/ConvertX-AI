import type { Meta, StoryObj } from '@storybook/react';
import { AdminRefundModal } from '../components/admin/AdminRefundModal';

const meta: Meta<typeof AdminRefundModal> = {
  title: 'Admin/AdminRefundModal',
  component: AdminRefundModal,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Administrative refund processing modal supporting full or partial reversals, audit notes, and automatic plan downgrade.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof AdminRefundModal>;

export const FullOrPartialRefund: Story = {
  args: {
    isOpen: true,
    isSubmitting: false,
    onClose: () => {},
    onConfirmRefund: async () => {},
    transaction: {
      id: 'pay_001',
      user_id: 'usr_981',
      transaction_id: 'pay_Rzp987654321',
      plan: 'pro',
      amount: 499,
      currency: 'INR',
      payment_method: 'upi',
      billing_name: 'Aarav Sharma',
      billing_email: 'aarav@example.com',
      status: 'captured',
    },
  },
};
