import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';
import { Crown, Shield, GraduationCap } from 'lucide-react';

/**
 * Props accepted by the `Badge` metadata chip component.
 */
interface BadgeProps {
  /**
   * The text label displayed inside the badge capsule.
   */
  label: string;

  /**
   * Semantic tier or feature category styling.
   * @default 'free'
   */
  variant?: 'free' | 'pro' | 'student' | 'enterprise' | 'admin' | 'new';

  /**
   * Size scale of the badge.
   * @default 'md'
   */
  size?: 'sm' | 'md';
}

/**
 * `Badge` Component
 *
 * Compact pill-shaped metadata indicator used across tool cards, pricing tiers,
 * and user profile headers to highlight status, role tiers, or novelty.
 *
 * ### Accessibility & Contrast
 * - Meets WCAG 2.1 AA text contrast specifications ($\ge 4.5:1$) across both dark and light modes.
 * - Uses SVG icon accents with paired text labels so meaning is not conveyed by color alone.
 */
const Badge: React.FC<BadgeProps> = ({ label, variant = 'free', size = 'md' }) => {
  const configs = {
    free: {
      bg: 'bg-slate-800 text-slate-300 border-slate-700',
      icon: null,
    },
    pro: {
      bg: 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-400 border-amber-500/30',
      icon: <Crown className="w-3.5 h-3.5" />,
    },
    student: {
      bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
      icon: <GraduationCap className="w-3.5 h-3.5" />,
    },
    enterprise: {
      bg: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30',
      icon: <Shield className="w-3.5 h-3.5" />,
    },
    admin: {
      bg: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
      icon: <Shield className="w-3.5 h-3.5" />,
    },
    new: {
      bg: 'bg-pink-500/20 text-pink-400 border-pink-500/30 animate-pulse',
      icon: null,
    },
  }[variant];

  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs font-semibold';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border shadow-sm ${sizeClasses} ${configs.bg}`}
    >
      {configs.icon}
      <span>{label}</span>
    </span>
  );
};

const meta: Meta<typeof Badge> = {
  title: 'Design System/Badge',
  component: Badge,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Informational pill component for displaying plan tiers, access rights, and feature highlights.',
      },
    },
  },
  argTypes: {
    label: {
      control: 'text',
      description: 'Text string displayed within the badge capsule.',
    },
    variant: {
      control: 'select',
      options: ['free', 'pro', 'student', 'enterprise', 'admin', 'new'],
      description: 'Color theme and optional semantic icon pairing.',
      table: {
        defaultValue: { summary: 'free' },
      },
    },
    size: {
      control: 'select',
      options: ['sm', 'md'],
      description: 'Padding and font size sizing tier.',
      table: {
        defaultValue: { summary: 'md' },
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof Badge>;

/**
 * Pro Plan subscription tier badge with crown icon accent.
 */
export const ProPlan: Story = {
  args: {
    label: 'PRO PLAN',
    variant: 'pro',
  },
};

/**
 * Student discount verification badge with graduation cap icon.
 */
export const StudentDiscount: Story = {
  args: {
    label: 'STUDENT (₹99)',
    variant: 'student',
  },
};

/**
 * Enterprise organization tier badge.
 */
export const Enterprise: Story = {
  args: {
    label: 'ENTERPRISE',
    variant: 'enterprise',
  },
};

/**
 * Administrative role badge with shield icon.
 */
export const AdminBadge: Story = {
  args: {
    label: 'SUPERADMIN',
    variant: 'admin',
  },
};

/**
 * Animated pulse badge highlighting newly launched tools or models.
 */
export const NewFeature: Story = {
  args: {
    label: 'NEW TOOL',
    variant: 'new',
  },
};
