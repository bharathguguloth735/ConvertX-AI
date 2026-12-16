import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PlanTierGrid } from '../PlanTierGrid';

describe('PlanTierGrid responsive card & badge layout across all user plans', () => {
  it.each([
    { activePlanId: 'free', activeTierIndex: 0, nextPlan: { id: 'pro', name: 'Pro', price: 499 } },
    { activePlanId: 'student', activeTierIndex: 1, nextPlan: { id: 'pro', name: 'Pro', price: 499 } },
    { activePlanId: 'pro', activeTierIndex: 2, nextPlan: { id: 'business', name: 'Business', price: 1999 } },
    { activePlanId: 'business', activeTierIndex: 3, nextPlan: { id: 'enterprise', name: 'Enterprise', price: 4999 } },
    { activePlanId: 'enterprise', activeTierIndex: 4, nextPlan: null },
  ])('renders all tier cards safely without clipping badges or overflowing buttons for $activePlanId users', ({ activePlanId, activeTierIndex, nextPlan }) => {
    const { container } = render(
      <PlanTierGrid
        activePlanId={activePlanId}
        activeTierIndex={activeTierIndex}
        currentPlanName={activePlanId}
        nextPlan={nextPlan}
        studentStatus={{ verified: false, is_eligible_for_9_rupees: false }}
        handleSelectPlan={vi.fn()}
      />
    );

    // No overhanging -top-3 floating pills that clip inside scrollable containers
    expect(container.querySelector('[class*="-top-3"]')).toBeNull();

    // No .btn-secondary class (which forces px-6 whitespace-nowrap and overflows narrow 5-column cards)
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(5);
    for (const btn of buttons) {
      expect(btn.className).not.toContain('btn-secondary');
      expect(btn.className).toContain('whitespace-normal');
    }

    expect(screen.getByText(/Available Plans & Upgrades/i)).toBeInTheDocument();
  });
});
