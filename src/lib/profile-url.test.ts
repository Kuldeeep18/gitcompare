import { describe, expect, it } from 'vitest';
import { normalizeBlogUrl } from './profile-url';

describe('normalizeBlogUrl', () => {
  it('adds https to bare domains', () => {
    expect(normalizeBlogUrl('example.com')).toMatch(/^https:\/\/example\.com\/?$/);
  });

  it('rejects empty and unsafe values', () => {
    for (const value of ['', '  ', null, 'javascript:alert(1)', 'data:text/html,hi']) {
      expect(normalizeBlogUrl(value)).toBeNull();
    }
  });
});
