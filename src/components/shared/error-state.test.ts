import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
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