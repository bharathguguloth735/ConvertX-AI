import type { Meta, StoryObj } from '@storybook/react';
import { ToolSpecsCard } from '../tools/common/ToolSpecsCard';

const meta: Meta<typeof ToolSpecsCard> = {
  title: 'Tools/Common/ToolSpecsCard',
  component: ToolSpecsCard,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Technical specifications panel displaying supported file extensions, payload limits, and underlying processing engine metadata.',
      },
    },
  },
  argTypes: {
    acceptedFormats: {
      control: 'object',
      description: 'Array of supported file formats displayed as pill badges.',
    },
    maxSizeMB: {
      control: 'number',
      description: 'Maximum individual file size ceiling in Megabytes.',
    },
    engineName: {
      control: 'text',
      description: 'Name of the backend or client-side conversion engine.',
    },
    limitText: {
      control: 'text',
      description: 'Custom override text for size limits or resolution specs.',
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolSpecsCard>;

/**
 * Standard PDF processing specifications card.
 */
export const DefaultPDF: Story = {
  args: {
    acceptedFormats: ['PDF', 'DOCX', 'TXT', 'RTF'],
    maxSizeMB: 50,
    engineName: 'Lossless 64-bit Engine',
  },
};

/**
 * High-capacity video transcoder specifications card.
 */
export const HighCapacityVideo: Story = {
  args: {
    acceptedFormats: ['MP4', 'MKV', 'AVI', 'MOV', 'WEBM'],
    maxSizeMB: 500,
    limitText: 'Max 500MB • 4K UHD Lossless Transcoder',
    engineName: 'Hardware Accelerated FFmpeg',
  },
};

/**
 * Client-side WebAssembly OCR engine specifications card.
 */
export const CustomEngine: Story = {
  args: {
    acceptedFormats: ['PNG', 'JPG', 'WEBP', 'TIFF'],
    maxSizeMB: 25,
    engineName: 'Wasm Tesseract OCR v5.3',
  },
};
