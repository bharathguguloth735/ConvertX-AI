import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeToggle } from '../ThemeToggle';
import { useThemeStore } from '@/store/themeStore';

describe('ThemeToggle component', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    useThemeStore.setState({ theme: 'light', isDark: false });
  });

  it('renders button with accessible label and toggles dark mode on click', () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole('button', { name: /switch to dark mode/i });
    expect(btn).toBeInTheDocument();

    fireEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const sunBtn = screen.getByRole('button', { name: /switch to light mode/i });
    expect(sunBtn).toBeInTheDocument();
  });
});
