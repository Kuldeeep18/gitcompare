// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from './theme-toggle';

const mockSetTheme = vi.fn();
let mockThemeState: {
  theme?: string;
  resolvedTheme?: string;
  setTheme: (theme: string) => void;
} = {
  theme: 'system',
  resolvedTheme: 'light',
  setTheme: mockSetTheme,
};

vi.mock('next-themes', () => ({
  useTheme: () => mockThemeState,
}));

afterEach(() => {
  cleanup();
  mockSetTheme.mockReset();
});

describe('ThemeToggle', () => {
  it('renders a button with type="button" during SSR before mount', () => {
    const html = renderToStaticMarkup(createElement(ThemeToggle));
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Toggle theme"');
  });

  it('uses resolvedTheme when theme is system and toggles from dark to light', () => {
    mockThemeState = { theme: 'system', resolvedTheme: 'dark', setTheme: mockSetTheme };
    render(createElement(ThemeToggle));

    const button = screen.getByRole('button', { name: 'Switch to light mode' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(button);
    expect(mockSetTheme).toHaveBeenCalledWith('light');
  });

  it('falls back to theme when resolvedTheme is undefined and toggles to dark', () => {
    mockThemeState = { theme: 'light', resolvedTheme: undefined, setTheme: mockSetTheme };
    render(createElement(ThemeToggle));

    const button = screen.getByRole('button', { name: 'Switch to dark mode' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(button);
    expect(mockSetTheme).toHaveBeenCalledWith('dark');
  });
});
