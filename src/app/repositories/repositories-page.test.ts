// @vitest-environment happy-dom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replaceMock = vi.fn();
const routerMock = { replace: replaceMock };
let currentSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => routerMock,
  useSearchParams: () => currentSearchParams,
}));

import RepositoriesPage from './page';

const originalFetch = globalThis.fetch;

describe('RepositoriesPage validation and URL normalization', () => {
  beforeEach(() => {
    replaceMock.mockReset();
    currentSearchParams = new URLSearchParams();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('rejects multi-slash inputs like a/b/c pre-flight, sets aria-invalid + role="alert", and clears on change', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(createElement(RepositoriesPage));

    const inputA = screen.getByLabelText('Repository A') as HTMLInputElement;
    const inputB = screen.getByLabelText('Repository B') as HTMLInputElement;
    expect(inputA.getAttribute('autocomplete')).toBe('off');
    expect(inputA.getAttribute('spellcheck')).toBe('false');
    expect(inputB.getAttribute('autocomplete')).toBe('off');
    expect(inputB.getAttribute('spellcheck')).toBe('false');

    fireEvent.change(inputA, { target: { value: 'a/b/c' } });
    fireEvent.change(inputB, { target: { value: 'facebook/react' } });
    fireEvent.submit(inputA.closest('form')!);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('owner/name');
    expect(inputA.getAttribute('aria-invalid')).toBe('true');
    expect(inputB.getAttribute('aria-invalid')).toBeNull();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/github/repos')),
    ).toHaveLength(0);

    fireEvent.change(inputA, { target: { value: 'vercel/next.js' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(inputA.getAttribute('aria-invalid')).toBeNull();
  });

  it('normalizes pasted GitHub repository URLs before fetching', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: false,
      status: 404,
      json: async () => ({ error: `Not found: ${url}` }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(createElement(RepositoriesPage));

    const inputA = screen.getByLabelText('Repository A') as HTMLInputElement;
    const inputB = screen.getByLabelText('Repository B') as HTMLInputElement;

    fireEvent.change(inputA, { target: { value: 'https://github.com/facebook/react/' } });
    fireEvent.change(inputB, { target: { value: 'https://www.github.com/vercel/next.js.git' } });

    await act(async () => {
      fireEvent.submit(inputA.closest('form')!);
    });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/github/repos?repo=facebook%2Freact',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/github/repos?repo=vercel%2Fnext.js',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });
    expect(replaceMock).toHaveBeenCalledWith(
      '/repositories?repo1=facebook%2Freact&repo2=vercel%2Fnext.js',
      { scroll: false },
    );
  });
});
