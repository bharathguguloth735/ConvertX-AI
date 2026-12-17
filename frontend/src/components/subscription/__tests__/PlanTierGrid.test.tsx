import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlanTierGrid } from '../PlanTierGrid';

describe('PlanTierGrid responsive sliding carousel & badge layout across all user plans', () => {
  it.each([
    { activePlanId: 'free', activeTierIndex: 0, nextPlan: { id: 'pro', name: 'Pro', price: 499 } },
    { activePlanId: 'student', activeTierIndex: 1, nextPlan: { id: 'pro', name: 'Pro', price: 499 } },
    { activePlanId: 'pro', activeTierIndex: 2, nextPlan: { id: 'business', name: 'Business', price: 1999 } },
    { activePlanId: 'business', activeTierIndex: 3, nextPlan: { id: 'enterprise', name: 'Enterprise', price: 4999 } },
    { activePlanId: 'enterprise', activeTierIndex: 4, nextPlan: null },
  ])('renders all tier cards inside a spacious horizontal sliding track for $activePlanId users', ({ activePlanId, activeTierIndex, nextPlan }) => {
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

    // Uses horizontal snap slider instead of cramped 5-column grid
    const track = screen.getByTestId('plan-slider-track');
    expect(track.className).toContain('overflow-x-auto');
    expect(track.className).toContain('snap-x');
    expect(track.className).not.toContain('xl:grid-cols-5');

    // No .btn-secondary class (which forces px-6 whitespace-nowrap and overflows cards)
    const ctaButtons = Array.from(container.querySelectorAll('[data-plan-cta]'));
    expect(ctaButtons.length).toBe(5);
    for (const btn of ctaButtons) {
      expect(btn.className).not.toContain('btn-secondary');
      expect(btn.className).toContain('whitespace-normal');
    }

    // Slider arrows & tier quick-jump controls render and respond smoothly
    const nextBtn = screen.getByRole('button', { name: /Slide plans right/i });
    const proPill = screen.getByRole('button', { name: /Jump to Pro plan/i });
    fireEvent.click(nextBtn);
    fireEvent.click(proPill);
    expect(proPill).toHaveAttribute('aria-pressed', 'true');

    expect(screen.getByText(/Available Plans & Upgrades/i)).toBeInTheDocument();
  });
});
