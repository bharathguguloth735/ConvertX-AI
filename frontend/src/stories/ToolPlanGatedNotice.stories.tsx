import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { ToolPlanGatedNotice } from '../components/ToolPlanGatedNotice';

const meta: Meta<typeof ToolPlanGatedNotice> = {
  title: 'Tools/Common/ToolPlanGatedNotice',
  component: ToolPlanGatedNotice,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Full-section subscription gating prompt shown when accessing Student, Pro, or Enterprise restricted utilities.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolPlanGatedNotice>;

export const ProRequired: Story = {
  args: {
    toolName: 'PDF Digital Signature Studio',
    requiredPlan: 'pro',
    userPlan: 'free',
  },
};

export const StudentPlanRequired: Story = {
  args: {
    toolName: 'Exam Photo & Signature Resizer',
    requiredPlan: 'student',
    userPlan: 'free',
  },
};

export const AdminBypassPreview: Story = {
  args: {
    toolName: 'Enterprise Batch Engine',
    requiredPlan: 'enterprise',
    userPlan: 'free',
    isAdmin: true,
    onAdminBypass: () => {},
  },
};
