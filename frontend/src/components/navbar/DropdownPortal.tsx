import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface DropdownPortalProps {
  anchorRef: React.RefObject<HTMLElement>;
  isOpen: boolean;
  children: React.ReactNode;
  align?: 'center' | 'right';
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
        newStyle.right = window.innerWidth - rect.right;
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
