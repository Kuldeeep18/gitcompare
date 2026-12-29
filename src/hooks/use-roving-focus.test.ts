import { describe, expect, it } from 'vitest';
import { getNextFocusIndex } from './use-roving-focus';

describe('getNextFocusIndex', () => {
  it.each([
    ['ArrowRight', 0, 1],
    ['ArrowDown', 0, 1],
    ['ArrowLeft', 2, 1],
    ['ArrowUp', 2, 1],
    ['Home', 2, 0],
    ['End', 0, 2],
  ])('%s moves from %i to %i', (key, current, expected) => {
    expect(getNextFocusIndex(key, current, 3)).toBe(expected);
  });

  it('stops at both ends', () => {
    expect(getNextFocusIndex('ArrowRight', 2, 3)).toBe(2);
    expect(getNextFocusIndex('ArrowLeft', 0, 3)).toBe(0);
  });

  it('ignores other keys', () => {
    expect(getNextFocusIndex('Tab', 1, 3)).toBe(1);
    expect(getNextFocusIndex('Enter', 1, 3)).toBe(1);
  });
});
