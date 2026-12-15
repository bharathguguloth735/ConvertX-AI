import type { Meta, StoryObj } from '@storybook/react';
import RatingModal from '../components/RatingModal';

const meta: Meta<typeof RatingModal> = {
  title: 'Components/RatingModal',
  component: RatingModal,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="w-[380px] p-4">
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Post-conversion user feedback modal with 5-star interactive rating picker, optional qualitative comment, and animated thank-you confirmation.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof RatingModal>;

export const PDFConversionRating: Story = {
  args: {
    toolType: 'pdf_merge',
    category: 'pdf',
    sessionId: 'story-session-001',
    onDismiss: () => {},
  },
};

export const AIStudioRating: Story = {
  args: {
    toolType: 'ai_summarize',
    category: 'ai',
    sessionId: 'story-session-002',
    onDismiss: () => {},
  },
};
