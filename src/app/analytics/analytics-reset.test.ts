import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

// The page's effects and handlers need a DOM to run, which this node-only suite does not have,
// so the check reads the source for the guards that the bug depends on.
const source = readFileSync(fileURLToPath(new URL('./page.tsx', import.meta.url)), 'utf8');

function includes(text: string, needle: string) {
  expect(text.includes(needle)).toBe(true);
}

it('disables the submit button while loading', () => {
  const submitStart = source.indexOf('type="submit"');
  const submitTag = source.slice(submitStart, source.indexOf('>', submitStart));
  includes(submitTag, 'disabled={loading}');
});

it('aborts the request and resets every stale field when the URL has no username', () => {
  const bareStart = source.indexOf('if (!urlUsername) {');
  const bareBody = source.slice(bareStart, source.indexOf('return;', bareStart));
  includes(bareBody, 'abortControllerRef.current?.abort()');
  includes(bareBody, 'resetAnalyticsState()');

  const resetStart = source.indexOf('const resetAnalyticsState = useCallback(() => {');
  const resetBody = source.slice(resetStart, source.indexOf('}, []);', resetStart));
  for (const call of [
    "setUsername('')",
    "setLastQuery('')",
    'setLoading(false)',
    'setValidationError(null)',
    'setError(null)',
    'setProfile(null)',
    "setStatusMessage('')",
  ]) {
    includes(resetBody, call);
  }
});
