// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readComparisonHistory } from '@/lib/comparison-history';
import { useComparison } from './use-comparison';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function comparison(userA: string, userB: string) {
  // The hook treats the server response as opaque except for the logins in history.
  return { userA: { user: { login: userA } }, userB: { user: { login: userB } }, insights: [], winner: [] };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('useComparison', () => {
  it('starts loading, encodes the query, stores the response and records the returned logins', async () => {
    const response = deferred<Response>();
    fetchMock.mockReturnValueOnce(response.promise);
    const { result } = renderHook(useComparison);
    expect(result.current).toMatchObject({ loading: false, result: null, error: null });
    let pending!: Promise<void>;
    act(() => { pending = result.current.compare('a+b', 'Other & user'); });
    expect(result.current).toMatchObject({ loading: true, result: null, error: null });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/github/compare?userA=a%2Bb&userB=Other%20%26%20user',
      { signal: expect.any(AbortSignal) },
    );
    const data = comparison('canonical-a', 'canonical-b');
    await act(async () => { response.resolve(json(data)); await pending; });
    expect(result.current).toMatchObject({ loading: false, result: data, error: null });
    expect(readComparisonHistory()).toEqual([
      { userA: 'canonical-a', userB: 'canonical-b', comparedAt: expect.any(String) },
    ]);
  });

  it('aborts a superseded request and ignores its late success while the new request is pending', async () => {
    const first = deferred<Response>();
    const second = deferred<Response>();
    fetchMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(useComparison);
    let previous!: Promise<void>;
    let current!: Promise<void>;
    act(() => { previous = result.current.compare('old-a', 'old-b'); });
    const oldSignal = fetchMock.mock.calls[0][1]?.signal;
    expect(oldSignal?.aborted).toBe(false);
    act(() => { current = result.current.compare('new-a', 'new-b'); });
    expect(oldSignal?.aborted).toBe(true);
    expect(fetchMock.mock.calls[1][1]?.signal?.aborted).toBe(false);
    // The mock deliberately ignores AbortSignal, exercising the request-ID guard.
    await act(async () => { first.resolve(json(comparison('old-a', 'old-b'))); await previous; });
    expect(result.current).toMatchObject({ loading: true, result: null, error: null });
    expect(readComparisonHistory()).toEqual([]);
    const fresh = comparison('new-a', 'new-b');
    await act(async () => { second.resolve(json(fresh)); await current; });
    expect(result.current).toMatchObject({ loading: false, result: fresh, error: null });
    expect(readComparisonHistory()).toEqual([
      { userA: 'new-a', userB: 'new-b', comparedAt: expect.any(String) },
    ]);
  });

  it.each(['success', 'failure'] as const)('does not overwrite the latest result or history when an older request finishes with %s', async (outcome) => {
    const stale = deferred<Response>();
    const fresh = comparison('new-a', 'new-b');
    fetchMock.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(json(fresh));
    const { result } = renderHook(useComparison);
    let previous!: Promise<void>;
    act(() => { previous = result.current.compare('old-a', 'old-b'); });
    await act(async () => { await result.current.compare('new-a', 'new-b'); });
    await act(async () => {
      if (outcome === 'success') stale.resolve(json(comparison('old-a', 'old-b')));
      else stale.reject(new Error('stale network failure'));
      await previous;
    });
    expect(result.current).toMatchObject({ loading: false, result: fresh, error: null });
    expect(readComparisonHistory()).toEqual([
      { userA: 'new-a', userB: 'new-b', comparedAt: expect.any(String) },
    ]);
  });

  it('ignores AbortError without clearing the newer request loading state', async () => {
    const previousResponse = deferred<Response>();
    const currentResponse = deferred<Response>();
    fetchMock.mockReturnValueOnce(previousResponse.promise).mockReturnValueOnce(currentResponse.promise);
    const { result } = renderHook(useComparison);
    let previous!: Promise<void>;
    let current!: Promise<void>;
    act(() => { previous = result.current.compare('old-a', 'old-b'); });
    act(() => { current = result.current.compare('new-a', 'new-b'); });
    await act(async () => {
      previousResponse.reject(new DOMException('Request aborted', 'AbortError'));
      await previous;
    });
    expect(result.current).toMatchObject({ loading: true, error: null, result: null });
    await act(async () => {
      currentResponse.resolve(json(comparison('new-a', 'new-b')));
      await current;
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(readComparisonHistory()).toHaveLength(1);
  });

  it('reports an HTTP error, clears it on retry and handles a network rejection', async () => {
    const retry = deferred<Response>();
    fetchMock.mockResolvedValueOnce(json({ error: 'Rate limited' }, 429)).mockReturnValueOnce(retry.promise);
    const { result } = renderHook(useComparison);
    await act(async () => { await result.current.compare('a', 'b'); });
    expect(result.current).toMatchObject({ loading: false, result: null, error: 'Rate limited' });
    let pending!: Promise<void>;
    act(() => { pending = result.current.compare('a', 'b'); });
    expect(result.current).toMatchObject({ loading: true, result: null, error: null });
    await act(async () => { retry.reject(new Error('Network unavailable')); await pending; });
    expect(result.current).toMatchObject({ loading: false, result: null, error: 'Network unavailable' });
    expect(readComparisonHistory()).toEqual([]);
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ loading: false, result: null, error: null });
  });

  it('uses a fallback message for a non-JSON HTTP error', async () => {
    fetchMock.mockResolvedValueOnce(new Response('upstream failure', { status: 502 }));
    const { result } = renderHook(useComparison);
    await act(async () => { await result.current.compare('a', 'b'); });
    expect(result.current).toMatchObject({ loading: false, result: null, error: 'Failed to compare users' });
    expect(readComparisonHistory()).toEqual([]);
  });

  it('resets completed data and cancels an in-flight request without restoring a late response', async () => {
    const response = deferred<Response>();
    fetchMock.mockResolvedValueOnce(json(comparison('a', 'b'))).mockReturnValueOnce(response.promise);
    const { result } = renderHook(useComparison);
    await act(async () => { await result.current.compare('a', 'b'); });
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ loading: false, result: null, error: null });

    let pending!: Promise<void>;
    act(() => { pending = result.current.compare('c', 'd'); });
    const signal = fetchMock.mock.calls[1][1]?.signal;
    act(() => result.current.reset());
    expect(signal?.aborted).toBe(true);
    await act(async () => { response.resolve(json(comparison('c', 'd'))); await pending; });
    expect(result.current).toMatchObject({ loading: false, result: null, error: null });
    expect(readComparisonHistory()).toEqual([
      { userA: 'a', userB: 'b', comparedAt: expect.any(String) },
    ]);
  });

  it('aborts the active request on unmount', async () => {
    const response = deferred<Response>();
    fetchMock.mockReturnValueOnce(response.promise);
    const { result, unmount } = renderHook(useComparison);
    let pending!: Promise<void>;
    act(() => { pending = result.current.compare('a', 'b'); });
    const signal = fetchMock.mock.calls[0][1]?.signal;
    unmount();
    expect(signal?.aborted).toBe(true);
    response.reject(new DOMException('Request aborted', 'AbortError'));
    await pending;
    expect(readComparisonHistory()).toEqual([]);
  });
});
