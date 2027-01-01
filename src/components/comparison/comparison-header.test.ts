import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeProfile } from '@/test/factories';
import { ComparisonHeader } from './comparison-header';

describe('ComparisonHeader', () => {
  const userA = makeProfile({
    user: {
      login: 'octo',
      name: 'Octo Cat',
      avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
    },
  });

  const userB = makeProfile({
    user: {
      login: 'hubot',
      name: 'Hubot',
      avatar_url: 'https://avatars.githubusercontent.com/u/2?v=4',
    },
  });

  const render = (
    props: Parameters<typeof ComparisonHeader>[0] = { userA, userB },
  ) => renderToStaticMarkup(createElement(ComparisonHeader, props));

  it('renders both users with their display names', () => {
    const html = render();

    expect(html).toMatch(/<h2\b[^>]*>Octo Cat<\/h2>/);
    expect(html).toMatch(/<h2\b[^>]*>Hubot<\/h2>/);
  });

  it('renders both GitHub usernames with the @ prefix', () => {
    const html = render();

    expect(html).toContain('@octo');
    expect(html).toContain('@hubot');
  });

  it('renders the VS separator between the users', () => {
    const html = render();

    expect(html).toMatch(/>\s*VS\s*<\/div>/);
    expect(html.indexOf('@octo')).toBeLessThan(html.indexOf('>VS<'));
    expect(html.indexOf('>VS<')).toBeLessThan(html.indexOf('@hubot'));
  });

  it('renders both avatars with their display names as alt text', () => {
    const html = render();

    expect(html.match(/<img\b/g)).toHaveLength(2);
    expect(html).toMatch(/<img\b[^>]*alt="Octo Cat"/);
    expect(html).toMatch(/<img\b[^>]*alt="Hubot"/);
  });

  it('renders username fallbacks instead of unsafe avatars', () => {
    const html = render({
      userA: makeProfile({
        user: {
          login: 'octo',
          name: '   ',
          avatar_url: 'javascript:alert(1)',
        },
      }),
      userB: makeProfile({
        user: {
          login: 'hubot',
          name: null,
          avatar_url: 'https://example.com/avatar.png',
        },
      }),
    });

    expect(html).toContain('aria-label="octo"');
    expect(html).toContain('aria-label="hubot"');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('https://example.com');
  });

  it.each([null, ''])(
    'falls back to the first username when the display name is %j',
    (name) => {
      const html = render({
        userA: makeProfile({
          user: { login: 'octo', name },
        }),
        userB,
      });

      expect(html).toMatch(/<h2\b[^>]*>octo<\/h2>/);
      expect(html).toMatch(/<img\b[^>]*alt="octo"/);
      expect(html).toMatch(/<h2\b[^>]*>Hubot<\/h2>/);
    },
  );

  it.each([null, ''])(
    'falls back to the second username when the display name is %j',
    (name) => {
      const html = render({
        userA,
        userB: makeProfile({
          user: { login: 'hubot', name },
        }),
      });

      expect(html).toMatch(/<h2\b[^>]*>hubot<\/h2>/);
      expect(html).toMatch(/<img\b[^>]*alt="hubot"/);
      expect(html).toMatch(/<h2\b[^>]*>Octo Cat<\/h2>/);
    },
  );
});