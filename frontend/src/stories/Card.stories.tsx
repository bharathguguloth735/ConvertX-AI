import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';
import { FileText, ArrowRight } from 'lucide-react';

/**
 * Props accepted by the `ToolCard` catalog item component.
 */
interface ToolCardProps {
  /**
   * Primary title of the tool or utility.
   */
  title: string;

  /**
   * Concise descriptive summary explaining what the tool does.
   */
  description: string;

  /**
   * Optional Lucide icon name for dynamic resolution.
   */
  iconName?: string;

  /**
   * Optional status badge text (e.g., 'POPULAR', 'NEW', 'AI').
   */
  badge?: string;

  /**
   * Category tag grouping (e.g., 'PDF Tools', 'AI Intelligence').
   * @default 'PDF Tools'
   */
  category?: string;
}

/**
 * `ToolCard` Component
 *
 * Primary interactive card in ConvertXAI's tools catalog. Features hover zoom effects,
 * gradient glow backdrops, category classification, and responsive layout scaling.
 *
 * ### Accessibility
 * - Semantic card container with high-contrast text ratios ($\ge 4.5:1$).
 * - Interactive hover states with visible affordances ("Use Tool" with directional arrow icon).
 */
const ToolCard: React.FC<ToolCardProps> = ({
  title,
  description,
  badge,
  category = 'PDF Tools',
}) => {
  return (
    <div
      role="article"
      tabIndex={0}
      className="w-80 group relative p-6 bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 hover:border-indigo-500/50 rounded-2xl transition-all duration-300 shadow-xl hover:shadow-indigo-500/10 cursor-pointer overflow-hidden focus:outline-none focus:ring-2 focus:ring-indigo-500"
    >
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 group-hover:bg-indigo-500/10 rounded-full blur-2xl transition-all" />
      <div className="flex items-start justify-between mb-4">
        <div className="p-3 bg-indigo-500/10 text-indigo-400 rounded-xl group-hover:scale-110 group-hover:bg-indigo-500 group-hover:text-white transition-all duration-300">
          <FileText className="w-6 h-6" />
        </div>
        {badge && (
          <span className="px-2.5 py-0.5 text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-full">
            {badge}
          </span>
        )}
      </div>
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
        {category}
      </p>
      <h3 className="text-lg font-bold text-white group-hover:text-indigo-400 transition-colors mb-2">
        {title}
      </h3>
      <p className="text-sm text-slate-400 leading-relaxed mb-4">{description}</p>
      <div className="flex items-center text-xs font-semibold text-indigo-400 group-hover:translate-x-1 transition-transform gap-1">
        <span>Use Tool</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </div>
    </div>
  );
};

const meta: Meta<typeof ToolCard> = {
  title: 'Design System/Cards',
  component: ToolCard,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Interactive catalog item card representing individual conversion and processing tools across ConvertXAI.',
      },
    },
  },
  argTypes: {
    title: {
      control: 'text',
      description: 'Human-readable title of the document or media utility.',
    },
    description: {
      control: 'text',
      description: 'One to two sentence summary of the tool capabilities.',
    },
    category: {
      control: 'text',
      description: 'Top-level category grouping to which the tool belongs.',
      table: {
        defaultValue: { summary: 'PDF Tools' },
      },
    },
    badge: {
      control: 'text',
      description: 'Optional promotional or classification badge text.',
    },
  },
};

export default meta;
type Story = StoryObj<typeof ToolCard>;

/**
 * Standard tool card representing a document utility (PDF Merger Studio).
 */
export const DefaultToolCard: Story = {
  args: {
    title: 'PDF Merger Studio',
    description:
      'Combine multiple PDF documents into a single organized file with instant drag-and-drop reordering.',
    category: 'PDF Tools',
    badge: 'POPULAR',
  },
};

/**
 * Highlighted AI intelligence tool card with neural capability indicator.
 */
export const AIFeatureCard: Story = {
  args: {
    title: 'AI Document Analyzer',
    description:
      'Extract executive summaries, key talking points, and action items in seconds using neural models.',
    category: 'AI Intelligence',
    badge: 'NEURAL',
  },
};
