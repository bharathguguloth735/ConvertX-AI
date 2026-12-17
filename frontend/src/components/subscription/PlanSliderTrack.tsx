import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const PLAN_SLIDER_CARD_WIDTH_CLASS =
  'w-[82vw] max-w-[300px] sm:w-[275px] md:w-[285px] lg:w-[295px] xl:w-[305px] shrink-0 snap-start';

export interface PlanSliderItemMeta {
  id: string;
  name: string;
}

interface PlanSliderTrackProps {
  items: readonly PlanSliderItemMeta[];
  activePlanId?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}

/** Shared horizontal snap-scrolling slider with arrow controls and tier quick-jump pills for plan cards. */
export const PlanSliderTrack: React.FC<PlanSliderTrackProps> = ({
  items,
  activePlanId,
  ariaLabel = 'Subscription plans slider',
  children,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(items.length > 1);

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 8);
    setCanScrollRight(scrollWidth - clientWidth - scrollLeft > 8);

    const cards = Array.from(el.children) as HTMLElement[];
    if (cards.length === 0) return;

    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;
    const baseOffset = cards[0].offsetLeft;
    cards.forEach((card, idx) => {
      const distance = Math.abs(card.offsetLeft - baseOffset - scrollLeft);
      if (distance < minDistance) {
        minDistance = distance;
        closestIdx = idx;
      }
    });
    setActiveIndex(closestIdx);
  }, []);

  useEffect(() => {
    syncScrollState();
    window.addEventListener('resize', syncScrollState, { passive: true });
    return () => window.removeEventListener('resize', syncScrollState);
  }, [syncScrollState, items.length]);

  const scrollToIndex = useCallback((index: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    const cards = Array.from(el.children) as HTMLElement[];
    const targetCard = cards[clamped];
    setActiveIndex(clamped);

    if (targetCard && typeof el.scrollTo === 'function') {
      const targetLeft = Math.max(0, targetCard.offsetLeft - cards[0].offsetLeft);
      el.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  }, [items.length]);

  const slideByStep = useCallback(
    (direction: -1 | 1) => {
      const el = trackRef.current;
      if (!el) return;
      const cards = Array.from(el.children) as HTMLElement[];
      const cardStep = cards[0] ? cards[0].offsetWidth + 16 : 300;
      const nextLeft = Math.max(0, el.scrollLeft + direction * cardStep);
      if (typeof el.scrollTo === 'function') {
        el.scrollTo({ left: nextLeft, behavior: 'smooth' });
      }
      setActiveIndex((prev) => Math.max(0, Math.min(items.length - 1, prev + direction)));
    },
    [items.length]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      slideByStep(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      slideByStep(-1);
    }
  };

  return (
    <div className="space-y-3">
      {/* Subtle slider hint + Prev/Next controls */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
          Swipe or use arrows to slide through all {items.length} plans
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => slideByStep(-1)}
            disabled={!canScrollLeft && activeIndex === 0}
            aria-label="Slide plans left"
            data-slider-control="prev"
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-brand-400 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center shadow-2xs transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => slideByStep(1)}
            disabled={!canScrollRight && activeIndex >= items.length - 1}
            aria-label="Slide plans right"
            data-slider-control="next"
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-brand-400 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center shadow-2xs transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontal snap-scrolling card track */}
      <div
        ref={trackRef}
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        data-testid="plan-slider-track"
        onScroll={syncScrollState}
        onKeyDown={handleKeyDown}
        className="flex items-stretch gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar px-1 py-1.5 -mx-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded-2xl"
      >
        {children}
      </div>

      {/* Interactive tier quick-jump pills */}
      <div className="flex items-center justify-center gap-1.5 flex-wrap pt-0.5" aria-label="Jump to plan tier">
        {items.map((item, idx) => {
          const isFocused = idx === activeIndex;
          const isCurrentPlan = activePlanId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-slider-control="pill"
              onClick={() => scrollToIndex(idx)}
              aria-label={`Jump to ${item.name} plan`}
              aria-pressed={isFocused}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                isFocused
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : isCurrentPlan
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {item.name}
            </button>
          );
        })}
      </div>
    </div>
  );
};
