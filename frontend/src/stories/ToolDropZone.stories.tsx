import type { Meta, StoryObj } from '@storybook/react';
import { ToolDropZone } from '../tools/common/ToolDropZone';
import { Layers, FileText } from 'lucide-react';

const meta: Meta<typeof ToolDropZone> = {
  title: 'Tools/Common/ToolDropZone',
  component: ToolDropZone,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Universal drag-and-drop file upload target used across all 72+ ConvertXAI tools. Supports drag states, format validation chips, file inspection, and keyboard file browsing.',
      },
    },
  },
  argTypes: {
    title: {
      control: 'text',
      description: 'Header text displayed above the upload dropzone.',
    },
    description: {
      control: 'text',
      description: 'Instructional subtext explaining file input constraints.',
    },
    acceptedFormats: {
      control: 'object',
      description: 'Array of accepted file extension strings (e.g., ["PDF", "DOCX"]).',
    },
    maxSizeMB: {
      control: 'number',
      description: 'Maximum permitted file weight in Megabytes.',
    },
    isDragActive: {
      control: 'boolean',
      description: 'Visual state indicating a file is currently hovering over the dropzone.',
    },
    uploadedFileName: {
      control: 'text',
      description: 'Name of the actively selected file.',
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolDropZone>;

/**
 * Standard empty state waiting for user interaction or file drag.
 */
export const EmptyState: Story = {
  args: {
    title: 'Merge PDF Files',
    description: 'Combine multiple PDF documents into a single unified file.',
    icon: <Layers className="w-8 h-8 text-brand-600" />,
    acceptedFormats: ['PDF', 'Up to 20 files'],
    maxSizeMB: 50,
    limitText: 'Max 50MB each • Lossless Quality',
    buttonText: 'Browse From Computer',
    getRootProps: () => ({ tabIndex: 0 }),
    getInputProps: () => ({ type: 'file' }),
    isDragActive: false,
  },
};

/**
 * Active dragging state showing border highlights and dashed drop container.
 */
export const DragActiveState: Story = {
  args: {
    title: 'Merge PDF Files',
    description: 'Combine multiple PDF documents into a single unified file.',
    icon: <Layers className="w-8 h-8 text-brand-600" />,
    acceptedFormats: ['PDF'],
    maxSizeMB: 50,
    getRootProps: () => ({ tabIndex: 0 }),
    getInputProps: () => ({ type: 'file' }),
    isDragActive: true,
  },
};

/**
 * Populated state showing selected file metrics, size badges, and replace button.
 */
export const FileSelectedState: Story = {
  args: {
    title: 'PDF to Word Converter',
    description: 'Extract editable Word document from PDF.',
    icon: <FileText className="w-8 h-8 text-indigo-600" />,
    acceptedFormats: ['PDF'],
    maxSizeMB: 25,
    getRootProps: () => ({ tabIndex: 0 }),
    getInputProps: () => ({ type: 'file' }),
    isDragActive: false,
    selectedFile: new File(['mock content'], 'quarterly_financials_2026.pdf', {
      type: 'application/pdf',
    }),
    uploadedFileName: 'quarterly_financials_2026.pdf',
    uploadedFileSize: 2450000,
    uploadedFileType: 'application/pdf',
  },
};
