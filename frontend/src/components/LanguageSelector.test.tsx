import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LanguageSelector } from './LanguageSelector';
import i18n from '@/i18n/config';

describe('LanguageSelector Component', () => {
  beforeEach(() => {
    i18n.changeLanguage('en');
    localStorage.clear();
  });

  it('renders language selector with English by default and exposes 8 global languages', () => {
    render(<LanguageSelector />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select).toBeInTheDocument();
    expect(select.value).toBe('en');
    expect(select.options.length).toBe(8);
  });

  it('changes language when Hindi is selected', () => {
    render(<LanguageSelector />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'hi' } });
    expect(i18n.language).toBe('hi');
    expect(localStorage.getItem('convertx_language')).toBe('hi');
  });

  it('switches back to English seamlessly', () => {
    render(<LanguageSelector />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'hi' } });
    expect(i18n.language).toBe('hi');

    fireEvent.change(select, { target: { value: 'en' } });
    expect(i18n.language).toBe('en');
    expect(localStorage.getItem('convertx_language')).toBe('en');
  });
});
