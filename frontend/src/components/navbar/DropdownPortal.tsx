import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Computes and tracks the horizontal caret offset (in px relative to cardRef)
 * so viewport-centered mega-menus keep their pointer arrow centered on the trigger button.
 */
export function useDropdownCaretOffset(
  triggerRef: React.RefObject<HTMLElement | null>,
  cardRef: React.RefObject<HTMLElement | null>,
  isOpen: boolean,
  initialOffset = 360
): number {
  const [caretOffset, setCaretOffset] = useState<number>(initialOffset);

  useEffect(() => {
    if (!isOpen) return;
    const updateCaret = () => {
      if (triggerRef.current && cardRef.current) {
        const btnRect = triggerRef.current.getBoundingClientRect();
        const cardRect = cardRef.current.getBoundingClientRect();
        const rawOffset = btnRect.left + btnRect.width / 2 - cardRect.left;
        setCaretOffset(Math.max(28, Math.min(cardRect.width - 28, rawOffset)));
      }
    };
    updateCaret();
    const id = requestAnimationFrame(updateCaret);
    window.addEventListener('resize', updateCaret);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', updateCaret);
    };
  }, [isOpen, triggerRef, cardRef]);

  return caretOffset;
}

interface DropdownPortalProps {
  anchorRef: React.RefObject<HTMLElement | null>;
  isOpen: boolean;
  children: React.ReactNode;
  align?: 'center' | 'right' | 'viewport-center';
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

/**
 * Renders dropdown content into document.body via a portal.
 * This escapes the nav's backdrop-filter stacking context so the
 * dropdown always paints above all page content.
 */
export const DropdownPortal: React.FC<DropdownPortalProps> = ({
  anchorRef,
  isOpen,
  children,
  align = 'center',
  onMouseEnter,
  onMouseLeave,
}) => {
  const [style, setStyle] = useState<React.CSSProperties>({});
  const frameRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen) return;

    const update = () => {
      if (!anchorRef.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      const newStyle: React.CSSProperties = {
        position: 'fixed',
        top: rect.bottom,
        zIndex: 9999,
      };
      if (align === 'right') {
        if (window.innerWidth < 640) {
          newStyle.left = 10;
          newStyle.right = 10;
          newStyle.display = 'flex';
          newStyle.justifyContent = 'center';
          newStyle.pointerEvents = 'none';
        } else {
          newStyle.right = Math.max(12, window.innerWidth - rect.right);
        }
      } else if (align === 'viewport-center') {
        newStyle.left = 0;
        newStyle.right = 0;
        newStyle.display = 'flex';
        newStyle.justifyContent = 'center';
        newStyle.padding = '0 16px';
        newStyle.pointerEvents = 'none';
      } else {
        newStyle.left = rect.left + rect.width / 2;
        newStyle.transform = 'translateX(-50%)';
      }
      setStyle(newStyle);
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    frameRef.current = requestAnimationFrame(update);

    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      cancelAnimationFrame(frameRef.current);
    };
  }, [isOpen, anchorRef, align]);

  if (!isOpen) return null;

  return createPortal(
    <div
      data-dropdown-portal="true"
      style={style}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {children}
    </div>,
    document.body
  );
};
