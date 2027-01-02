import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { makeProfile } from '@/test/factories';
import { AnalyticsProfileHeader } from './page';

it('renders the developer identity header and compare link', () => {
  const profile = makeProfile({
    user: {
      login: 'octo',
      name: 'Octo Cat',
      html_url: 'https://github.com/octo',
      avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
    },
  });

  const html = renderToStaticMarkup(createElement(AnalyticsProfileHeader, { profile }));

  expect(html).toContain('Octo Cat');
  expect(html).toContain('@octo');
  expect(html).toContain('https://github.com/octo');
  expect(html).toContain('/compare?user1=octo');
  expect(html).toContain('text-indigo-600 dark:text-indigo-400');
  expect(html).toContain('rel="noopener noreferrer"');
});

it('renders a fallback instead of an unsafe avatar URL', () => {
  const profile = makeProfile({
    user: {
      login: 'octo',
      name: 'Octo Cat',
      avatar_url: 'javascript:alert(1)',
    },
  });

  const html = renderToStaticMarkup(createElement(AnalyticsProfileHeader, { profile }));

  expect(html).toContain('aria-label="Octo Cat"');
  expect(html).toContain('OC');
  expect(html).not.toContain('javascript:');
});

it('uses the username for whitespace-only names', () => {
  const profile = makeProfile({
    user: {
      login: 'octo',
      name: '   ',
      avatar_url: 'javascript:alert(1)',
    },
  });

  const html = renderToStaticMarkup(createElement(AnalyticsProfileHeader, { profile }));

  expect(html).toContain('aria-label="octo"');
  expect(html).toContain('OC');
});
