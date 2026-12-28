import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Footer } from './footer';

it('opens the upstream Open Source resources securely in new tabs', () => {
  const html = renderToStaticMarkup(createElement(Footer));
  const links = html.match(/<a [^>]*>[^<]*<\/a>/g) ?? [];
  const repository = 'https://github.com/Kuldeeep18/gitcompare';

  for (const [label, path] of [
    ['GitHub Repository', ''],
    ['Contributing Guide', '/blob/master/CONTRIBUTING.md'],
    ['Code of Conduct', '/blob/master/CODE_OF_CONDUCT.md'],
    ['Report an Issue', '/issues/new/choose'],
  ]) {
    const link = links.find(anchor => anchor.endsWith(`>${label}</a>`));
    expect(link).toContain(`href="${repository}${path}"`);
    expect(link).toContain('target="_blank"');
    expect(link).toContain('rel="noopener noreferrer"');
  }
});
