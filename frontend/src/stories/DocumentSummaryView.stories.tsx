import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { useRef, useState } from 'react';
import { DocumentSummaryView } from '../components/ai/DocumentSummaryView';

const meta: Meta<typeof DocumentSummaryView> = {
  title: 'AI/DocumentSummaryView',
  component: DocumentSummaryView,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="h-[620px] max-w-4xl mx-auto border border-slate-200 rounded-2xl overflow-hidden bg-white">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Split-panel AI executive summary & interactive RAG chat workspace supporting clickable page citations.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof DocumentSummaryView>;

export const ExecutiveSummaryWithCitations: Story = {
  render: () => {
    const endRef = useRef<HTMLDivElement | null>(null);
    const [question, setQuestion] = useState('');
    return (
      <DocumentSummaryView
        analyzedDoc={{
          documentId: 'doc_123',
          title: 'Q4 Security Architecture Review',
          filename: 'security_architecture_q4.pdf',
          bullets: [
            'AES-256-GCM envelope encryption protects all stored user artifacts [Page 2].',
            'Multi-provider AI cascade fails over seamlessly between Groq, Gemini, and OpenAI [Page 5].',
          ],
          rawSummary:
            '**Key Takeaway**: Zero-trust gateway enforcement verified across all routes [Page 1].\n\n- Redis sliding-window rate limits active\n- Single-use reset JTIs audited',
        }}
        theme="light"
        selectedModel="qwen/qwen3.8-27b"
        AI_MODELS={[{ id: 'qwen/qwen3.8-27b', name: 'Qwen 3.8 27B', icon: '⚡' }]}
        setActiveCitationPage={() => {}}
        messages={[
          {
            id: 'm1',
            role: 'user',
            content: 'How are encryption keys protected?',
            timestamp: '10:30 AM',
          },
          {
            id: 'm2',
            role: 'assistant',
            content: 'Keys use HKDF-derived envelope encryption with key rotation support [Page 2].',
            timestamp: '10:30 AM',
          },
        ]}
        isAsking={false}
        handleAsk={() => {}}
        inputQuestion={question}
        setInputQuestion={setQuestion}
        copied={false}
        handleCopySummary={() => {}}
        messagesEndRef={endRef}
      />
    );
  },
};
