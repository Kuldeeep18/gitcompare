import test from 'node:test';
import assert from 'node:assert/strict';
import { formatComparisonJSON, formatComparisonMarkdown } from './comparison-export.mjs';

function fixture() {
  const profile = login => ({
    user: {login, public_repos: 3, followers: 0, following: 2, email: 'private@example.com', token: 'secret'},
    stats: {totalStars: 5, totalForks: 0, totalWatchers: 1, avgStarsPerRepo: 2, accountAgeDays: 10, totalContributions: 0},
    contributions: null,
    languages: [{name: 'C++', bytes: 12, percentage: 100}],
  });
  return {userA: profile('alice'), userB: profile('bob'), insights: [{title: 'A|B', description: '<script>\nUnicode café', winner: 'A'}], winner: [{category:'Stars',winner:'alice'}]};
}
test('JSON is deterministic and excludes private fields', () => {
  const input = fixture();
  const output = formatComparisonJSON(input);
  const parsed = JSON.parse(output);
  assert.equal(parsed.userA.login, 'alice');
  assert.equal(parsed.userA.followers, 0);
  assert.equal(parsed.userA.stats.totalContributions, null);
  assert.equal(parsed.userA.languages[0].name, 'C++');
  assert.doesNotMatch(output, /private@example|secret/);
  assert.equal(output, formatComparisonJSON(input));
});
test('Markdown language table labels the count column as repositories, not bytes', () => {
  const output = formatComparisonMarkdown(fixture());
  const languageHeader = output.split('\n').find(line => line.startsWith('| Profile | Language |'));
  assert.equal(languageHeader, '| Profile | Language | Repos | Percentage |');
});
test('Markdown escapes table delimiters and HTML and preserves Unicode', () => {
  const output = formatComparisonMarkdown(fixture());
  assert.ok(output.includes('A\\|B'));
  assert.ok(output.includes('&lt;script&gt; Unicode café'));
  assert.ok(output.includes('| followers | 0 | 0 |'));
  assert.ok(output.includes('| totalContributions | N/A | N/A |'));
  assert.ok(output.includes('## Category winners'));
});
