import { describe, expect, it } from 'vitest';
import { getAvatarInitials, safeGitHubAvatarUrl } from './avatar-url';

describe('safeGitHubAvatarUrl', () => {
  it.each([
    'https://avatars.githubusercontent.com/u/583231?v=4',
    'https://avatars.githubusercontent.com/u/583231',
  ])('allows valid GitHub avatar URLs: %s', (url) => {
    expect(safeGitHubAvatarUrl(url)).not.toBeNull();
  });

  it.each([
    '',
    '   ',
    ' https://avatars.githubusercontent.com/u/583231',
    'https://avatars.githubusercontent.com/u/583231 ',
    'not-a-url',
    '/u/583231',
    'javascript:alert(1)',
    'data:image/png;base64,unsafe',
    'http://avatars.githubusercontent.com/u/583231',
    'https://user:password@avatars.githubusercontent.com/u/583231',
    'https://avatars.githubusercontent.com:443/u/583231',
    'https://avatars.githubusercontent.com:8443/u/583231',
    'https://avatars.githubusercontent.com\\evil.example/u/583231',
    'https://avatars%2egithubusercontent.com/u/583231',
    'https://avatars.githubusercontent.com/',
    'https://github.com/octocat.png',
    'https://example.com/avatar.png',
    'https://avatars.githubusercontent.com.evil.example/u/583231',
  ])('rejects empty, malformed, and unsafe URLs: %s', (url) => {
    expect(safeGitHubAvatarUrl(url)).toBeNull();
  });
});

describe('getAvatarInitials', () => {
  it('returns initials for names and usernames', () => {
    expect(getAvatarInitials('Octo Cat')).toBe('OC');
    expect(getAvatarInitials('octocat')).toBe('OC');
    expect(getAvatarInitials('')).toBe('?');
    expect(getAvatarInitials('   ', 'octocat')).toBe('OC');
    expect(getAvatarInitials(null, null)).toBe('?');
  });

  it('uses Unicode code points without splitting astral characters', () => {
    expect(getAvatarInitials('😀 Developer')).toBe('😀D');
    expect(getAvatarInitials('🧑‍🚀')).toBe('🧑‍🚀');
    expect(getAvatarInitials('👨‍👩‍👧‍👦')).toBe('👨‍👩‍👧‍👦');
    expect(getAvatarInitials('👩🏽‍💻')).toBe('👩🏽‍💻');
    expect(getAvatarInitials('e\u0301')).toBe('E\u0301');
    expect(getAvatarInitials('Élodie Martin')).toBe('ÉM');
  });

  it('ordinary ASCII and multi-word names remain stable', () => {
    expect(getAvatarInitials('octocat')).toBe('OC');
    expect(getAvatarInitials('Octo Cat')).toBe('OC');
  });

  it('does not depend on Intl.Segmenter availability', () => {
    const originalSegmenter = Intl.Segmenter;
    Object.defineProperty(Intl, 'Segmenter', {
      value: undefined,
      configurable: true,
    });

    try {
      expect(getAvatarInitials('🧑‍🚀')).toBe('🧑‍🚀');
      expect(getAvatarInitials('👨‍👩‍👧‍👦')).toBe('👨‍👩‍👧‍👦');
      expect(getAvatarInitials('👩🏽‍💻')).toBe('👩🏽‍💻');
      expect(getAvatarInitials('e\u0301')).toBe('E\u0301');
      expect(getAvatarInitials('Octo Cat')).toBe('OC');
    } finally {
      Object.defineProperty(Intl, 'Segmenter', {
        value: originalSegmenter,
        configurable: true,
      });
    }
  });
});
