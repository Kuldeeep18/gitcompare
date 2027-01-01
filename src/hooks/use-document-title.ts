'use client';

import { useEffect } from 'react';

const SITE_NAME = 'GitCompare';

/** Builds a tab title such as `octocat vs torvalds — GitCompare`. */
export function pageTitle(...parts: string[]): string {
  return [...parts, SITE_NAME].join(' — ');
}

/**
 * Shows `title` in the browser tab while it is set, and puts back the title
 * that was there before when it is cleared or the component unmounts.
 */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return;

    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
