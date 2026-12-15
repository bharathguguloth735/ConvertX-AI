import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { ErrorBoundary } from '../components/ErrorBoundary';

const meta: Meta<typeof ErrorBoundary> = {
  title: 'Components/ErrorBoundary',
  component: ErrorBoundary,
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
          'React Error Boundary component catching unhandled render crashes, reporting telemetry, and rendering a user recovery interface.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ErrorBoundary>;

export const HealthyState: Story = {
  render: () => (
    <ErrorBoundary sectionName="Storybook Demo">
      <div className="p-6 bg-green-50 rounded-xl border border-green-200">
        <p className="text-green-700 font-semibold">Everything is working smoothly.</p>
        <p className="text-sm text-green-600 mt-1">This section is protected by ErrorBoundary.</p>
      </div>
    </ErrorBoundary>
  ),
};

const BrokenComponent = () => {
  throw new Error('Storybook demonstration: Simulated render crash');
};

export const ErrorTriggered: Story = {
  render: () => (
    <ErrorBoundary sectionName="Storybook Crash Demo">
      <BrokenComponent />
    </ErrorBoundary>
  ),
};

export const CompactError: Story = {
  render: () => (
    <ErrorBoundary sectionName="Inline Section" compact>
      <BrokenComponent />
    </ErrorBoundary>
  ),
};

export const CustomFallback: Story = {
  render: () => (
    <ErrorBoundary
      sectionName="Custom Fallback"
      fallback={
        <div className="p-8 text-center bg-amber-50 rounded-xl border border-amber-200">
          <p className="text-amber-800 font-bold text-lg">Custom Recovery View</p>
          <p className="text-amber-600 mt-2">Custom fallback UI provided to ErrorBoundary.</p>
        </div>
      }
    >
      <BrokenComponent />
    </ErrorBoundary>
  ),
};
