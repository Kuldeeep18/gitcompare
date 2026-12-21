/**
 * Starts a new request and aborts the one it replaces, so a slow response to
 * an earlier search cannot land after a newer search has been submitted.
 *
 * Plain JS (with JSDoc types) so that Node 20 can import it in tests; tsconfig
 * has allowJs enabled, so the TypeScript pages still get the types.
 *
 * @param {AbortController | null | undefined} previous
 * @returns {AbortController}
 */
export function replaceRequestController(previous) {
  previous?.abort();
  return new AbortController();
}
