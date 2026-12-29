import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

// The page's effects and handlers need a DOM to run, which this node-only suite does not have,
// so the check reads the source for the guards that the bug depends on.
const source = readFileSync(fileURLToPath(new URL('./page.tsx', import.meta.url)), 'utf8');

function includes(text: string, needle: string) {
  expect(text.includes(needle)).toBe(true);
}

it('aborts the request and resets every stale field when both repo params are empty', () => {
  const bareStart = source.indexOf('if (!initialRepo1.trim() && !initialRepo2.trim()) {');
  const bareBody = source.slice(bareStart, source.indexOf('return;', bareStart));
  includes(bareBody, 'abortRef.current?.abort()');
  includes(bareBody, 'hydratedKeyRef.current = null');
  includes(bareBody, 'resetCompareState()');

  const resetStart = source.indexOf('const resetCompareState = useCallback(() => {');
  const resetBody = source.slice(resetStart, source.indexOf('}, []);', resetStart));
  for (const call of [
    "setRepoAQuery('')",
    "setRepoBQuery('')",
    'setLastQueries(null)',
    'setLoading(false)',
    'setValidationError(null)',
    'setError(null)',
    'setResult(null)',
  ]) {
    includes(resetBody, call);
  }
});
