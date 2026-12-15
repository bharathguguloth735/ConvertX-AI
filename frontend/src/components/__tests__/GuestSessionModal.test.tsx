import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { GuestSessionModal } from '../GuestSessionModal';

describe('GuestSessionModal', () => {
  it('should render nothing (disabled modal)', () => {
    const { container } = render(<GuestSessionModal />);
    expect(container.innerHTML).toBe('');
  });

  it('should return null child elements', () => {
    const { container } = render(<GuestSessionModal />);
    expect(container.childElementCount).toBe(0);
  });
});
