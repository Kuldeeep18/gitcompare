import { describe, expect, it } from 'vitest';

import {
  parseGitHubRepo,
  validateComparisonUsernames,
  validateGitHubUsername,
} from './comparison-usernames';

describe('validateGitHubUsername', () => {
  it('rejects missing and whitespace-only inputs', () => {
    for (const username of [null, undefined, '', ' ', '\t']) {
      expect(validateGitHubUsername(username)).toEqual({ error: 'Please enter a GitHub username.' });
    }
  });
  it('rejects invalid GitHub usernames', () => {
    for (const username of ['ali_ce', '-alice', 'alice-', 'ali--ce', 'a'.repeat(40)]) {
      expect(validateGitHubUsername(username)).toEqual({ error: 'Enter a valid GitHub username (1-39 letters, numbers, or single hyphens).' });
    }
  });
  it('trims a valid username and preserves its case', () => {
    expect(validateGitHubUsername(' Octo-Cat ')).toEqual({ username: 'Octo-Cat' });
    expect(validateGitHubUsername('a'.repeat(39))).toEqual({ username: 'a'.repeat(39) });
  });
});

describe('validateComparisonUsernames', () => {
  it('rejects missing and whitespace-only inputs', () => {
    for (const [a, b] of [
      [null, 'octocat'],
      ['octocat', null],
      [' ', 'octocat'],
      ['octocat', '\t'],
    ]) {
      expect(validateComparisonUsernames(a, b)).toEqual({
        error: 'Both userA and userB parameters are required',
      });
    }
  });

  it('rejects the same username regardless of case or surrounding whitespace', () => {
    for (const [a, b] of [
      ['torvalds', 'Torvalds'],
      [' octocat ', 'octocat'],
      ['ALICE', 'alice '],
    ]) {
      expect(validateComparisonUsernames(a, b)).toEqual({
        error: 'Please provide two different usernames',
      });
    }
  });

  it('rejects invalid GitHub usernames in either position', () => {
    // 'Acclair' is all-alphanumeric so it matches GITHUB_USERNAME and is valid;
    // only genuinely invalid shapes are listed here.
    for (const username of ['-alice', 'alice-', 'ali--ce', 'ali_ce', 'ali/ce', 'ali ce', 'a'.repeat(40)]) {
      for (const [a, b] of [[username, 'octocat'], ['octocat', username]]) {
        expect(validateComparisonUsernames(a, b)).toEqual({
          error: 'Both usernames must be valid GitHub usernames',
        });
      }
    }
  });

  it('trims distinct valid usernames and preserves their case for comparison results', () => {
    expect(validateComparisonUsernames(' Octo-Cat ', '\tAlice123 ')).toEqual({
      userA: 'Octo-Cat',
      userB: 'Alice123',
    });
    expect(validateComparisonUsernames('a', 'a'.repeat(39))).toEqual({
      userA: 'a',
      userB: 'a'.repeat(39),
    });
  });
});

describe('parseGitHubRepo', () => {
  it('accepts valid owner/repo strings and normalizes whitespace or .git suffix', () => {
    expect(parseGitHubRepo('facebook/react')).toEqual({ repo: 'facebook/react' });
    expect(parseGitHubRepo(' vercel/next.js ')).toEqual({ repo: 'vercel/next.js' });
    expect(parseGitHubRepo('owner/my_repo-1.git')).toEqual({ repo: 'owner/my_repo-1' });
  });

  it('parses and normalizes pasted GitHub repository URLs', () => {
    expect(parseGitHubRepo('https://github.com/facebook/react')).toEqual({ repo: 'facebook/react' });
    expect(parseGitHubRepo('http://github.com/facebook/react/')).toEqual({ repo: 'facebook/react' });
    expect(parseGitHubRepo('https://www.github.com/vercel/next.js.git')).toEqual({ repo: 'vercel/next.js' });
    expect(parseGitHubRepo('github.com/torvalds/linux')).toEqual({ repo: 'torvalds/linux' });
  });

  it('rejects empty, multi-slash, non-GitHub URLs, and invalid owner/repo segments', () => {
    for (const input of [
      null,
      undefined,
      '',
      '   ',
      'react',
      'a/b/c',
      'owner/',
      '/repo',
      '-owner/repo',
      'owner/..',
      'owner/repo name',
      'https://gitlab.com/facebook/react',
      'https://github.com/facebook',
      'https://github.com/facebook/react/issues',
    ]) {
      expect(parseGitHubRepo(input)).toEqual({
        error: expect.any(String),
      });
    }
  });
});
