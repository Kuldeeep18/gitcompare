// @vitest-environment happy-dom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replaceMock = vi.fn();
let currentSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock }),
  useSearchParams: () => currentSearchParams,
}));

vi.mock('@/hooks/use-leaderboard', () => ({
  useLeaderboard: () => ({ add: vi.fn() }),
}));

import AnalyticsPage from './page';

const originalFetch = globalThis.fetch;

describe('AnalyticsPage pre-flight validation', () => {
  beforeEach(() => {
    replaceMock.mockReset();
    currentSearchParams = new URLSearchParams();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('blocks invalid usernames pre-flight, marks aria-invalid + role="alert", and clears on input change', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(createElement(AnalyticsPage));

    const input = screen.getByLabelText('GitHub username') as HTMLInputElement;
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');

    fireEvent.change(input, { target: { value: 'invalid_user' } });
    fireEvent.submit(input.closest('form')!);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Enter a valid GitHub username');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/github/user')),
    ).toHaveLength(0);
    expect(replaceMock).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'torvalds' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('does not fetch /api/github/user when URL username param is invalid', async () => {
    currentSearchParams = new URLSearchParams('username=-bad');
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await act(async () => {
      render(createElement(AnalyticsPage));
    });

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Enter a valid GitHub username');
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
