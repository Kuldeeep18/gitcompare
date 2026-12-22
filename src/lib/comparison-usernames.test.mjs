import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateComparisonUsernames } from './comparison-usernames.ts';

describe('validateComparisonUsernames', () => {
  it('rejects missing and whitespace-only inputs', () => {
    for (const [a, b] of [[null, 'octocat'], ['octocat', null], [' ', 'octocat'], ['octocat', '\t']]) {
      assert.deepEqual(validateComparisonUsernames(a, b), {
        error: 'Both userA and userB parameters are required',
      });
    }
  });

  it('rejects the same username regardless of case or surrounding whitespace', () => {
    for (const [a, b] of [['torvalds', 'Torvalds'], [' octocat ', 'octocat'], ['ALICE', 'alice ']]) {
      assert.deepEqual(validateComparisonUsernames(a, b), {
        error: 'Please provide two different usernames',
      });
    }
  });

  it('rejects invalid GitHub usernames in either position', () => {
    for (const username of ['-alice', 'alice-', 'ali--ce', 'ali_ce', 'ali/ce', 'ali ce', 'éclair', 'a'.repeat(40)]) {
      for (const [a, b] of [[username, 'octocat'], ['octocat', username]]) {
        assert.deepEqual(validateComparisonUsernames(a, b), {
          error: 'Both usernames must be valid GitHub usernames',
        });
      }
    }
  });

  it('trims distinct valid usernames and preserves their case for comparison results', () => {
    assert.deepEqual(validateComparisonUsernames(' Octo-Cat ', '\tAlice123 '), {
      userA: 'Octo-Cat',
      userB: 'Alice123',
    });
    assert.deepEqual(validateComparisonUsernames('a', 'a'.repeat(39)), {
      userA: 'a',
      userB: 'a'.repeat(39),
    });
  });
});
