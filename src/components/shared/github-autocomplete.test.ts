import { createElement, useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GitHubAutocomplete } from './github-autocomplete';

const originalFetch = globalThis.fetch;

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function Harness({ onSubmit }: { onSubmit?: () => void }) {
  const [value, setValue] = useState('');
  return createElement(
    'form',
    {
      onSubmit: (event: React.FormEvent) => {
        event.preventDefault();
        onSubmit?.();
      },
    },
    createElement(GitHubAutocomplete, {
      id: 'test-search',
      value,
      onChange: setValue,
      searchType: 'users',
      placeholder: 'Username',
      debounceMs: 10,
    }),
  );
}

function stubSearch(items: Array<{ value: string; label: string }>) {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ items }),
  }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe('GitHubAutocomplete', () => {
  it('debounces typing into one request and exposes an accessible combobox', async () => {
    const fetchMock = stubSearch([
      { value: 'octocat', label: 'octocat' },
      { value: 'octo-org', label: 'octo-org' },
    ]);
    render(createElement(Harness));

    const input = screen.getByRole('combobox');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBe('test-search-listbox');

    fireEvent.change(input, { target: { value: 'oc' } });
    fireEvent.change(input, { target: { value: 'oct' } });
    fireEvent.change(input, { target: { value: 'octo' } });

    const listbox = await screen.findByRole('listbox');
    expect(listbox.id).toBe('test-search-listbox');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/github/search?type=users&q=octo',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('selects the highlighted suggestion with ArrowDown/ArrowUp and Enter without submitting', async () => {
    stubSearch([
      { value: 'octocat', label: 'octocat' },
      { value: 'octo-org', label: 'octo-org' },
    ]);
    const onSubmit = vi.fn();
    render(createElement(Harness, { onSubmit }));

    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'octo' } });
    await screen.findByRole('listbox');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBe('test-search-option-0');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBe('test-search-option-1');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.getAttribute('aria-activedescendant')).toBe('test-search-option-0');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input.value).toBe('octocat');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('closes on Escape and selects on mouse down', async () => {
    stubSearch([{ value: 'torvalds', label: 'torvalds' }]);
    render(createElement(Harness));

    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'torv' } });
    await screen.findByRole('listbox');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.value).toBe('torv');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const option = await screen.findByRole('option');
    fireEvent.mouseDown(option);
    expect(input.value).toBe('torvalds');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('aborts the previous request when the query changes again', async () => {
    const signals: AbortSignal[] = [];
    globalThis.fetch = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          if (init?.signal) {
            signals.push(init.signal);
            init.signal.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }
        }),
    ) as unknown as typeof fetch;
    render(createElement(Harness));

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'octo' } });
    await waitFor(() => expect(signals).toHaveLength(1));
    fireEvent.change(input, { target: { value: 'octoc' } });
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[0].aborted).toBe(true);
  });

  it('does not fetch for queries below the minimum length', async () => {
    const fetchMock = stubSearch([{ value: 'octocat', label: 'octocat' }]);
    render(createElement(Harness));

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'o' } });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
