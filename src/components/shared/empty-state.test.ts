import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './empty-state';

describe('EmptyState', () => {
  it('renders the default title and supplied message', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        message: 'No repositories available.',
      }),
    );

    expect(html).toContain('No data found</h3>');
    expect(html).toContain('No repositories available.</p>');
  });

  it('renders a custom title instead of the default title', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        title: 'No repositories',
        message: 'Try another username.',
      }),
    );

    expect(html).toContain('No repositories</h3>');
    expect(html).not.toContain('No data found');
  });

  it('renders the default search icon when no icon is supplied', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        message: 'No results.',
      }),
    );

    expect(html).toContain('<svg');
    expect(html).toContain('lucide-search');
  });

  it('renders a custom icon instead of the default search icon', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        message: 'No results.',
        icon: createElement('span', null, 'Custom icon'),
      }),
    );

    expect(html).toContain('<span>Custom icon</span>');
    expect(html).not.toContain('lucide-search');
  });

  it('renders an action link when both label and href are provided', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        message: 'No results.',
        actionLabel: 'Search again',
        actionHref: '/compare',
      }),
    );

    expect(html).toMatch(
      /<a\b[^>]*href="\/compare"[^>]*>Search again<\/a>/,
    );
  });

  it.each([
    {},
    { actionLabel: 'Search again' },
    { actionHref: '/compare' },
  ])('omits the action link for incomplete action props: %j', (props) => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        message: 'No results.',
        ...props,
      }),
    );

    expect(html).not.toMatch(/<a\b/);
  });
});