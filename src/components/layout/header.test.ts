import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { Header } from './header';

vi.mock('next/navigation', () => ({ usePathname: () => '/compare' }));

it('gives the desktop navigation landmark an accessible name', () => {
  const html = renderToStaticMarkup(createElement(Header));
  const navs = html.match(/<nav [^>]*>/g) ?? [];

  expect(navs).toHaveLength(1);
  expect(navs[0]).toContain('aria-label="Primary navigation"');
});
