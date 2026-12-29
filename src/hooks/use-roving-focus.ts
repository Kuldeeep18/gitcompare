'use client';

import { useCallback, useRef, useState, type KeyboardEvent } from 'react';

/** Index to focus after a key press. Returns the current index when the key does not move focus. */
export function getNextFocusIndex(key: string, current: number, count: number): number {
  if (count <= 0) return current;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return Math.min(current + 1, count - 1);
    case 'ArrowLeft':
    case 'ArrowUp':
      return Math.max(current - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return current;
  }
}

/**
 * Makes a group of items a single Tab stop. Arrow keys, Home and End move
 * between the items, and Tab returns to the item that was focused last.
 */
export function useRovingFocus(count: number) {
  const [activeIndex, setActiveIndex] = useState(0);
  const items = useRef<(HTMLElement | null)[]>([]);

  return useCallback(
    (index: number) => ({
      ref: (element: HTMLElement | null) => {
        items.current[index] = element;
      },
      tabIndex: index === activeIndex ? 0 : -1,
      onFocus: () => setActiveIndex(index),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        // Leave browser shortcuts such as Alt+Left alone.
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const next = getNextFocusIndex(event.key, index, count);
        if (next === index) return;
        event.preventDefault();
        items.current[next]?.focus();
      },
    }),
    [activeIndex, count],
  );
}
