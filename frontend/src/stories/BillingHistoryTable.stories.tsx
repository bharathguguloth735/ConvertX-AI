import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { BillingHistoryTable } from '../components/subscription/BillingHistoryTable';

const meta: Meta<typeof BillingHistoryTable> = {
  title: 'Subscription/BillingHistoryTable',
  component: BillingHistoryTable,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Interactive billing ledger table with row selection and one-click GST PDF tax invoice generation.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof BillingHistoryTable>;

export const WithTransactions: Story = {
  render: () => {
    const [selectedId, setSelectedId] = useState<string | null>('tx_1');
    return (
      <div className="w-[760px] max-w-full">
        <BillingHistoryTable
          selectedTxId={selectedId}
          onSelectTxId={setSelectedId}
          transactions={[
            {
              id: 'tx_1',
              invoice_number: 'INV-2026-0042',
              created_at: '2026-11-01T10:00:00Z',
              plan: 'pro',
              amount: 499,
              payment_method: 'UPI (Razorpay)',
              status: 'paid',
            },
            {
              id: 'tx_2',
              invoice_number: 'INV-2026-0018',
              created_at: '2026-10-01T10:00:00Z',
              plan: 'student',
              amount: 99,
              payment_method: 'Card',
              status: 'paid',
            },
          ]}
        />
      </div>
    );
  },
};

export const EmptyRecords: Story = {
  args: {
    transactions: [],
    selectedTxId: null,
    onSelectTxId: () => {},
  },
};
