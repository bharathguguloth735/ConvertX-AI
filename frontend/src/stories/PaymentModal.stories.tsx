import type { Meta, StoryObj } from '@storybook/react';
import { PaymentModal } from '../components/payment/PaymentModal';

const meta: Meta<typeof PaymentModal> = {
  title: 'Payment/PaymentModal',
  component: PaymentModal,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Razorpay checkout modal displaying GST breakdown, billing inputs, and secure payment order initialization.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof PaymentModal>;

export const ProPlanCheckout: Story = {
  args: {
    isOpen: true,
    onClose: () => {},
    onPaymentSuccess: () => {},
    plan: {
      id: 'pro',
      name: 'Pro Plan',
      price: 499,
      period: 'month',
      features: [
        { label: '1,000 conversions/month', included: true },
        { label: '500 AI credits/month', included: true },
        { label: '25 GB encrypted storage', included: true },
      ],
    },
  },
};
