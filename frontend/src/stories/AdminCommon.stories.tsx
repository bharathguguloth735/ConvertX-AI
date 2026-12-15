import type { Meta, StoryObj } from '@storybook/react';
import { DataCard, Table, Loading } from '../components/admin/AdminCommon';

const meta: Meta<typeof DataCard> = {
  title: 'Admin/AdminCommon',
  component: DataCard,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Shared admin dashboard building blocks including metric DataCard, styled Table, and skeleton Loading states.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof DataCard>;

export const MetricDataCard: Story = {
  args: {
    title: 'Conversions by Category',
    rows: [
      ['PDF Studio', 4820],
      ['AI Document Intelligence', 1940],
      ['Image Optimization', 3110],
    ],
  },
};

export const AdminDataTable: Story = {
  render: () => (
    <div className="w-[560px]">
      <Table headers={['Service', 'Status', 'Latency', 'Actions']}>
        <tr>
          <td className="px-4 py-3 font-bold">FastAPI Gateway</td>
          <td className="px-4 py-3 text-emerald-600 font-semibold">Healthy</td>
          <td className="px-4 py-3 font-mono text-xs">12ms</td>
          <td className="px-4 py-3 text-right text-xs font-semibold text-brand-600">Inspect</td>
        </tr>
        <tr>
          <td className="px-4 py-3 font-bold">Celery Worker Pool</td>
          <td className="px-4 py-3 text-emerald-600 font-semibold">Healthy</td>
          <td className="px-4 py-3 font-mono text-xs">28ms</td>
          <td className="px-4 py-3 text-right text-xs font-semibold text-brand-600">Inspect</td>
        </tr>
      </Table>
    </div>
  ),
};

export const SkeletonLoading: Story = {
  render: () => (
    <div className="w-[640px]">
      <Loading />
    </div>
  ),
};
