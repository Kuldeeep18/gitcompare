
// @vitest-environment happy-dom

import { createElement } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from './theme-toggle';

const { mockSetTheme, mockState } = vi.hoisted(() => ({
  mockSetTheme: vi.fn(),
  mockState: {
    theme: 'light' as string,
    resolvedTheme: 'light' as string | undefined,
  },
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({
    theme: mockState.theme,
    resolvedTheme: mockState.resolvedTheme,
    setTheme: mockSetTheme,
  }),
}));

beforeEach(() => {
  mockState.theme = 'light';
  mockState.resolvedTheme = 'light';
  mockSetTheme.mockReset();
});

afterEach(() => {
  cleanup();
});

describe('ThemeToggle', () => {
  it('renders an accessible placeholder during SSR', () => {
    const html = renderToStaticMarkup(createElement(ThemeToggle));

    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Switch to dark mode"');
    expect(html).toContain('aria-pressed="false"');
  });

  it('uses resolvedTheme when the theme is system', () => {
    mockState.theme = 'system';
    mockState.resolvedTheme = 'dark';

    render(createElement(ThemeToggle));

    const button = screen.getByRole('button', {
      name: 'Switch to light mode',
    });

    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('type')).toBe('button');

    fireEvent.click(button);

    expect(mockSetTheme).toHaveBeenCalledWith('light');
  });

  it('falls back to theme when resolvedTheme is undefined', () => {
    mockState.theme = 'dark';
    mockState.resolvedTheme = undefined;

    render(createElement(ThemeToggle));

    const button = screen.getByRole('button', {
      name: 'Switch to light mode',
    });

    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('switches from light mode to dark mode and updates aria-label', () => {
    const { rerender } = render(createElement(ThemeToggle));

    const button = screen.getByRole('button', {
      name: 'Switch to dark mode',
    });

    expect(button.getAttribute('aria-pressed')).toBe('false');

    mockSetTheme.mockImplementation((nextTheme: string) => {
      mockState.theme = nextTheme;
      mockState.resolvedTheme = nextTheme;
    });

    fireEvent.click(button);

    expect(mockSetTheme).toHaveBeenCalledWith('dark');

    rerender(createElement(ThemeToggle));

    expect(
      screen.getByRole('button', { name: 'Switch to light mode' })
    ).toBeTruthy();
  });

  it('prefers resolvedTheme over the raw theme value', () => {
    mockState.theme = 'dark';
    mockState.resolvedTheme = 'light';

    render(createElement(ThemeToggle));

    const button = screen.getByRole('button', {
      name: 'Switch to dark mode',
    });

    expect(button.getAttribute('aria-pressed')).toBe('false');
  });
});
