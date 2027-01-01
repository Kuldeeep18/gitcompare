import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AvatarFallback } from './avatar-fallback';

describe('AvatarFallback', () => {
  it('uses a username when the name is whitespace-only', () => {
    const html = renderToStaticMarkup(
      createElement(AvatarFallback, { label: '   ', username: 'octocat' }),
    );

    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="octocat"');
    expect(html).toContain('OC');
  });

  it('renders a safe label when name and username are missing', () => {
    const html = renderToStaticMarkup(
      createElement(AvatarFallback, { label: null, username: null }),
    );

    expect(html).toContain('aria-label="Avatar"');
    expect(html).toContain('?');
  });

  it('does not split astral Unicode characters', () => {
    const html = renderToStaticMarkup(
      createElement(AvatarFallback, { label: '🧑‍🚀' }),
    );

    expect(html).toContain('aria-label="🧑‍🚀"');
    expect(html).toContain('🧑‍🚀');
  });

  it('renders family, skin-tone, and combining-character fallbacks consistently', () => {
    for (const label of ['👨‍👩‍👧‍👦', '👩🏽‍💻', 'e\u0301']) {
      const html = renderToStaticMarkup(
        createElement(AvatarFallback, { label }),
      );

      expect(html).toContain(`aria-label="${label}"`);
      expect(html).not.toContain('\uFFFD');
    }
  });

  it('produces identical SSR output with Intl.Segmenter available or unavailable', () => {
    const originalSegmenter = Intl.Segmenter;
    const render = () => renderToStaticMarkup(
      createElement(AvatarFallback, {
        label: '👨‍👩‍👧‍👦 Developer',
      }),
    );

    const withSegmenter = render();

    Object.defineProperty(Intl, 'Segmenter', {
      value: undefined,
      configurable: true,
    });

    try {
      const withoutSegmenter = render();
      expect(withoutSegmenter).toBe(withSegmenter);
    } finally {
      Object.defineProperty(Intl, 'Segmenter', {
        value: originalSegmenter,
        configurable: true,
      });
    }
  });
});
