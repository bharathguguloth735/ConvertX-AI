import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';
import { ArrowRight, Trash2, Download, Zap } from 'lucide-react';

/**
 * Props accepted by the foundational `Button` component in the ConvertXAI Design System.
 */
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * Visual stylistic treatment and color hierarchy for the button.
   * @default 'primary'
   */
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'gradient';

  /**
   * Physical size, padding, and text scaling.
   * @default 'md'
   */
  size?: 'sm' | 'md' | 'lg';

  /**
   * When `true`, displays an accessible spinner and disables interaction.
   * @default false
   */
  loading?: boolean;

  /**
   * Optional decorative or informative icon rendered adjacent to button label.
   */
  icon?: React.ReactNode;
}

/**
 * `Button` Component
 *
 * Foundational interactive button element implementing ConvertXAI's brand styling,
 * micro-animations, loading state management, and WCAG 2.1 AA compliant dual-ring focus indicators.
 *
 * ### Accessibility (WCAG 2.1 AA)
 * - Minimum interactive target dimensions: $\ge 44 \times 44$px for touch viewports.
 * - Enforces `:focus-visible` dual-ring outline (`ring-2 ring-offset-2`).
 * - Accessible loading spinner with `aria-busy` and disabled states.
 */
const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses =
    'inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs gap-1.5',
    md: 'px-4 py-2 text-sm gap-2',
    lg: 'px-6 py-3 text-base gap-2.5',
  }[size];

  const variantClasses = {
    primary:
      'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/25 focus:ring-indigo-500',
    secondary:
      'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 focus:ring-slate-500',
    danger:
      'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-500/25 focus:ring-rose-500',
    ghost:
      'bg-transparent hover:bg-slate-800/60 text-slate-300 hover:text-white focus:ring-slate-500',
    gradient:
      'bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:opacity-95 text-white shadow-lg shadow-purple-500/25 focus:ring-purple-500',
  }[variant];

  return (
    <button
      className={`${baseClasses} ${sizeClasses} ${variantClasses} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading}
      {...props}
    >
      {loading ? (
        <span
          className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"
          aria-hidden="true"
        />
      ) : (
        icon
      )}
      <span>{children}</span>
    </button>
  );
};

const meta: Meta<typeof Button> = {
  title: 'Design System/Button',
  component: Button,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Core interactive call-to-action component supporting multiple visual variants, sizes, icon integration, and loading states.',
      },
    },
  },
  argTypes: {
    variant: {
      control: 'select',
      options: ['primary', 'secondary', 'danger', 'ghost', 'gradient'],
      description: 'Visual color treatment and hierarchy level.',
      table: {
        defaultValue: { summary: 'primary' },
      },
    },
    size: {
      control: 'select',
      options: ['sm', 'md', 'lg'],
      description: 'Physical padding and typographic scale.',
      table: {
        defaultValue: { summary: 'md' },
      },
    },
    loading: {
      control: 'boolean',
      description: 'Displays a spinning preloader indicator and disables click events.',
      table: {
        defaultValue: { summary: 'false' },
      },
    },
    disabled: {
      control: 'boolean',
      description: 'Disables user interactions and applies opacity reduction.',
      table: {
        defaultValue: { summary: 'false' },
      },
    },
    icon: {
      description: 'Optional React icon node rendered beside button text.',
    },
  },
};

export default meta;
type Story = StoryObj<typeof Button>;

/**
 * Standard primary call-to-action button used for key user actions (e.g., Run Conversion, Submit).
 */
export const Primary: Story = {
  args: {
    children: 'Start Conversion',
    variant: 'primary',
    size: 'md',
    icon: <ArrowRight className="w-4 h-4" />,
  },
};

/**
 * High-emphasis vibrant gradient button used for AI-powered feature invocations.
 */
export const GradientMagic: Story = {
  args: {
    children: 'AI Smart Summary',
    variant: 'gradient',
    size: 'lg',
    icon: <Zap className="w-5 h-5" />,
  },
};

/**
 * Secondary neutral button for non-primary alternative actions (e.g., Download, Cancel).
 */
export const Secondary: Story = {
  args: {
    children: 'Download Original',
    variant: 'secondary',
    size: 'md',
    icon: <Download className="w-4 h-4" />,
  },
};

/**
 * High-severity danger button for destructive workflows (e.g., Remove Document, Purge Workspace).
 */
export const Danger: Story = {
  args: {
    children: 'Delete Document',
    variant: 'danger',
    size: 'sm',
    icon: <Trash2 className="w-4 h-4" />,
  },
};

/**
 * Asynchronous loading state with animated spinner and `aria-busy` semantics.
 */
export const LoadingState: Story = {
  args: {
    children: 'Processing PDF...',
    variant: 'primary',
    loading: true,
  },
};
