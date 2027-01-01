// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pageTitle, useDocumentTitle } from './use-document-title';

const DEFAULT_TITLE = 'GitCompare — GitHub Developer Comparison Platform';

describe('pageTitle', () => {
  it('joins the parts and ends with the site name', () => {
    expect(pageTitle('octocat vs torvalds')).toBe('octocat vs torvalds — GitCompare');
    expect(pageTitle('octocat', 'Analytics')).toBe('octocat — Analytics — GitCompare');
  });
});

describe('useDocumentTitle', () => {
  beforeEach(() => {
    document.title = DEFAULT_TITLE;
  });

  afterEach(cleanup);

  it('keeps the default title while no title is given', () => {
    renderHook(() => useDocumentTitle(null));
    expect(document.title).toBe(DEFAULT_TITLE);
  });

  it('sets the title and restores the default on unmount', () => {
    const { unmount } = renderHook(() => useDocumentTitle('octocat vs torvalds — GitCompare'));
    expect(document.title).toBe('octocat vs torvalds — GitCompare');

    unmount();
    expect(document.title).toBe(DEFAULT_TITLE);
  });

  it('follows title changes and goes back to the default when cleared', () => {
    const { rerender } = renderHook(({ title }: { title: string | null }) => useDocumentTitle(title), {
      initialProps: { title: 'a vs b — GitCompare' as string | null },
    });
    expect(document.title).toBe('a vs b — GitCompare');

    rerender({ title: 'c vs d — GitCompare' });
    expect(document.title).toBe('c vs d — GitCompare');

    rerender({ title: null });
    expect(document.title).toBe(DEFAULT_TITLE);
  });
});
