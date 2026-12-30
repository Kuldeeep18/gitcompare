import { describe, expect, it } from 'vitest';
import { isActiveNavPath } from './nav-path';

describe('isActiveNavPath', () => {
  it('matches the exact nav path', () => {
    expect(isActiveNavPath('/compare', '/compare')).toBe(true);
  });

  it('matches nested routes under the same nav path', () => {
    expect(isActiveNavPath('/compare/history', '/compare')).toBe(true);
  });

  it('does not match a different section or a missing pathname', () => {
    expect(isActiveNavPath('/leaderboard', '/compare')).toBe(false);
    expect(isActiveNavPath('/compare-old', '/compare')).toBe(false);
    expect(isActiveNavPath(null, '/compare')).toBe(false);
  });
});
