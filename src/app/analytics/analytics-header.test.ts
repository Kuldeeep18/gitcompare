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
      avatar_url: 'https://github.com/octo.png',
    },
  });

  const html = renderToStaticMarkup(createElement(AnalyticsProfileHeader, { profile }));

  expect(html).toContain('Octo Cat');
  expect(html).toContain('@octo');
  expect(html).toContain('https://github.com/octo');
  expect(html).toContain('/compare?user1=octo');
});
