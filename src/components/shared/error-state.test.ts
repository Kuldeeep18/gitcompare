import { createElement } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorState } from './error-state';

describe('ErrorState', () => {
  it('renders the default title and supplied error message', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorState, {
        message: 'Unable to fetch repositories.',
      }),
    );

    expect(html).toContain('Something went wrong</h3>');
    expect(html).toContain('Unable to fetch repositories.</p>');
  });

  it('renders a custom error title instead of the default title', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorState, {
        title: 'Rate limit exceeded',
        message: 'Please try again later.',
      }),
    );

    expect(html).toContain('Rate limit exceeded</h3>');
    expect(html).not.toContain('Something went wrong');
  });

  it('omits the retry button when no retry callback is provided', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorState, {
        message: 'Repository not found.',
      }),
    );

    expect(html).not.toMatch(/<button\b/);
    expect(html).not.toContain('Try Again');
  });

  it('renders the retry button without invoking the callback during rendering', () => {
    const onRetry = vi.fn();

    const html = renderToStaticMarkup(
      createElement(ErrorState, {
        message: 'Network request failed.',
        onRetry,
      }),
    );

    expect(html).toMatch(/<button\b[^>]*>/);
    expect(html).toContain('Try Again');
    expect(onRetry).not.toHaveBeenCalled();
  });
});

describe('ErrorState rate-limit countdown', () => {
  const NOW = Date.parse('2026-12-19T00:00:00.000Z');
  const rateLimited = (secondsLeft: number) =>
    `Rate limited. Resets at ${new Date(NOW + secondsLeft * 1000).toISOString()}`;
  const errorState = (message: string) => createElement(ErrorState, { message });
  const tick = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));
  const timerText = () => screen.getByRole('timer').textContent;
  const statusText = () => screen.getByRole('status').textContent;

  beforeEach(() => vi.useFakeTimers({ now: NOW }));
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('counts down every second and keeps the announced text unchanged', () => {
    render(errorState(rateLimited(65)));
    expect(timerText()).toBe('Resets in 01:05');
    expect(screen.getByText('The GitHub API rate limit was reached.')).toBeTruthy();
    expect(screen.queryByText(/2026-12-19T/)).toBeNull();

    const announced = statusText();
    expect(announced).toMatch(/^The rate limit resets at \d{1,2}:\d{2}\s[AP]M\.$/);
    tick(1);
    expect(timerText()).toBe('Resets in 01:04');
    tick(10);
    expect(timerText()).toBe('Resets in 00:54');
    expect(statusText()).toBe(announced);
  });

  it('says when to retry and stops the interval at zero', () => {
    render(errorState(rateLimited(3)));
    expect(vi.getTimerCount()).toBe(1);

    tick(3);
    expect(screen.queryByRole('timer')).toBeNull();
    expect(statusText()).toBe('The rate limit has reset. You can try again now.');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('catches up with the clock after the browser paused the timer', () => {
    render(errorState(rateLimited(600)));
    vi.setSystemTime(NOW + 299_000);
    tick(1);
    expect(timerText()).toBe('Resets in 05:00');
  });

  it('clears the interval on unmount', () => {
    const { unmount } = render(errorState(rateLimited(60)));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts again when a retry reports a later reset', () => {
    const { rerender } = render(errorState(rateLimited(2)));
    tick(2);
    expect(screen.queryByRole('timer')).toBeNull();

    rerender(errorState(rateLimited(3602)));
    expect(timerText()).toBe('Resets in 01:00:00');
  });

  it('offers a retry at once, without a timer, when the reset time has passed', () => {
    render(errorState(rateLimited(-5)));
    expect(screen.queryByRole('timer')).toBeNull();
    expect(statusText()).toContain('You can try again now.');
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['Rate limited. Resets at unknown', 'GitHub user not found'])(
    'shows "%s" as plain text without a countdown',
    (message) => {
      render(errorState(message));
      expect(screen.getByText(message)).toBeTruthy();
      expect(screen.queryByRole('timer')).toBeNull();
      expect(screen.queryByRole('status')).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});
