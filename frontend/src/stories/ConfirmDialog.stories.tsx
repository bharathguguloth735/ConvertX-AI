import type { Meta, StoryObj } from '@storybook/react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

const meta: Meta<typeof ConfirmDialog> = {
  title: 'Components/ConfirmDialog',
  component: ConfirmDialog,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Accessible in-app confirmation modal dialog with Escape key handling and danger/warning variants.',
      },
    },
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof ConfirmDialog>;

export const DangerDelete: Story = {
  args: {
    isOpen: true,
    title: 'Delete Uploaded Document?',
    description: 'This permanently erases the encrypted file and conversion history. This cannot be undone.',
    confirmLabel: 'Delete Permanently',
    cancelLabel: 'Cancel',
    variant: 'danger',
    onConfirm: () => {},
    onCancel: () => {},
  },
};

export const WarningReset: Story = {
  args: {
    isOpen: true,
    title: 'Clear Session Queue?',
    description: 'All unsaved files currently queued in this browser tab will be cleared.',
    confirmLabel: 'Clear Queue',
    cancelLabel: 'Keep Files',
    variant: 'warning',
    onConfirm: () => {},
    onCancel: () => {},
  },
};
