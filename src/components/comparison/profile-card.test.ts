import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeProfile } from '@/test/factories';
import { ProfileCard } from './profile-card';

describe('ProfileCard avatar fallback', () => {
  it('renders a username fallback for a whitespace-only name', () => {
    const profile = makeProfile({
      user: {
        login: 'octo',
        name: '   ',
        avatar_url: 'javascript:alert(1)',
      },
    });

    const html = renderToStaticMarkup(
      createElement(ProfileCard, { profile, position: 'left' }),
    );

    expect(html).toContain('aria-label="octo"');
    expect(html).toContain('OC');
    expect(html).not.toContain('javascript:');
  });

  it('renders a safe fallback when the name is missing', () => {
    const profile = makeProfile({
      user: {
        login: 'hubot',
        name: null,
        avatar_url: 'https://example.com/avatar.png',
      },
    });

    const html = renderToStaticMarkup(
      createElement(ProfileCard, { profile, position: 'right' }),
    );

    expect(html).toContain('aria-label="hubot"');
    expect(html).not.toContain('https://example.com');
  });
});
