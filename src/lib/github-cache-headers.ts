export function githubCacheHeaders(status: number): Record<string, string> {
  // Only complete 200 responses are cacheable; errors and other 2xx responses stay no-store.
  return { 'Cache-Control': status === 200 ? 'public, s-maxage=300, stale-while-revalidate=60' : 'no-store' };
}
