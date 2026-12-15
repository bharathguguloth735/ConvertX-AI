import type { Meta, StoryObj } from '@storybook/react';
import { useRef, useState } from 'react';
import { EmptyStateView, type AIModel } from '../components/ai/EmptyStateView';

const meta: Meta<typeof EmptyStateView> = {
  title: 'AI/EmptyStateView',
  component: EmptyStateView,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Initial landing panel for the AI Document Studio featuring interactive LLM engine selection before uploading.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof EmptyStateView>;

const MODELS: AIModel[] = [
  {
    id: 'qwen/qwen3.8-27b',
    name: 'Qwen 3.8 27B',
    icon: '⚡',
    tag: 'Fast',
    desc: 'High-throughput technical reasoning',
    speed: 'Ultra-Fast',
    context: '128K',
  },
  {
    id: 'gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    icon: '⚡',
    tag: 'Multimodal',
    desc: 'Long-context structured synthesis',
    speed: 'Instant',
    context: '1M',
  },
];

export const InteractiveModelSelection: Story = {
  render: () => {
    const fileRef = useRef<HTMLInputElement | null>(null);
    const [model, setModel] = useState(MODELS[0].id);
    return (
      <div className="max-w-2xl bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <EmptyStateView
          theme="light"
          fileInputRef={fileRef}
          processUploadedFile={() => {}}
          selectedModel={model}
          setSelectedModel={setModel}
          AI_MODELS={MODELS}
        />
      </div>
    );
  },
};
