import { createElement, isValidElement, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pushMock = vi.fn();

const hookState = {
  active: false,
  values: [] as unknown[],
  cursor: 0,
  refs: [] as Array<{ current: unknown }>,
  refCursor: 0,
};

function resetHooks() {
  hookState.values = [];
  hookState.cursor = 0;
  hookState.refs = [];
  hookState.refCursor = 0;
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => {
      if (!hookState.active) {
        return actual.useState(initial);
      }
      const index = hookState.cursor++;
      if (!(index in hookState.values)) {
        hookState.values[index] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        const current = hookState.values[index] as T;
        hookState.values[index] =
          typeof next === 'function' ? (next as (prev: T) => T)(current) : next;
      };
      return [hookState.values[index] as T, setState] as const;
    },
    useRef: <T,>(initial: T) => {
      if (!hookState.active) {
        return actual.useRef(initial);
      }
      const index = hookState.refCursor++;
      if (!(index in hookState.refs)) {
        hookState.refs[index] = { current: initial };
      }
      return hookState.refs[index] as { current: T };
    },
  };
});

import { SearchBar, type SearchBarProps } from './search-bar';

type AnyElement = ReactElement<{
  id?: string;
  type?: string;
  value?: string;
  disabled?: boolean;
  'aria-label'?: string;
  onClick?: () => void;
  onSubmit?: (event: FormEvent) => void;
  children?: ReactNode;
}>;

function findElement(node: ReactNode, predicate: (el: AnyElement) => boolean): AnyElement | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  const el = node as AnyElement;
  if (predicate(el)) return el;
  return findElement(el.props.children, predicate);
}

function renderInteractive(props?: SearchBarProps): AnyElement {
  hookState.active = true;
  hookState.cursor = 0;
  hookState.refCursor = 0;
  try {
    return SearchBar(props ?? {}) as AnyElement;
  } finally {
    hookState.active = false;
  }
}

describe('SearchBar', () => {
  beforeEach(() => {
    pushMock.mockReset();
    resetHooks();
    hookState.active = false;
  });

  it('works with omitted optional props and starts with empty inputs and disabled swap', () => {
    const html = renderToStaticMarkup(createElement(SearchBar));
    expect(html).toContain('id="developer-a-search"');
    expect(html).toContain('id="developer-b-search"');
    expect(html).toContain('aria-label="Swap Developer A and Developer B usernames"');
    expect(html).toContain('type="button"');
    expect(html).toMatch(/disabled=""[^>]*aria-label="Swap Developer A and Developer B usernames"|aria-label="Swap Developer A and Developer B usernames"[^>]*disabled=""/);
  });

  it('pre-fills inputs when initialUserA and initialUserB are provided', () => {
    const html = renderToStaticMarkup(
      createElement(SearchBar, { initialUserA: 'octocat', initialUserB: 'torvalds' }),
    );
    expect(html).toContain('value="octocat"');
    expect(html).toContain('value="torvalds"');
    expect(html).not.toContain('disabled=""');
  });

  it('swaps input values locally without submitting the form', () => {
    const props: SearchBarProps = { initialUserA: 'octocat', initialUserB: 'torvalds' };
    let tree = renderInteractive(props);

    const swapButton = findElement(
      tree,
      (el) => el.type === 'button' && el.props['aria-label'] === 'Swap Developer A and Developer B usernames',
    );
    expect(swapButton).not.toBeNull();
    expect(swapButton?.props.type).toBe('button');
    expect(swapButton?.props.disabled).toBe(false);

    swapButton?.props.onClick?.();
    expect(pushMock).not.toHaveBeenCalled();

    tree = renderInteractive(props);
    const inputA = findElement(tree, (el) => el.props.id === 'developer-a-search');
    const inputB = findElement(tree, (el) => el.props.id === 'developer-b-search');
    expect(inputA?.props.value).toBe('torvalds');
    expect(inputB?.props.value).toBe('octocat');
  });

  it('swaps when only one initial username is provided', () => {
    const props: SearchBarProps = { initialUserA: 'octocat' };
    let tree = renderInteractive(props);

    const swapButton = findElement(
      tree,
      (el) => el.type === 'button' && el.props['aria-label'] === 'Swap Developer A and Developer B usernames',
    );
    expect(swapButton?.props.disabled).toBe(false);

    swapButton?.props.onClick?.();
    expect(pushMock).not.toHaveBeenCalled();

    tree = renderInteractive(props);
    expect(findElement(tree, (el) => el.props.id === 'developer-a-search')?.props.value).toBe('');
    expect(findElement(tree, (el) => el.props.id === 'developer-b-search')?.props.value).toBe('octocat');
  });

  it('navigates with encoded usernames and invokes onCompare on valid submit', () => {
    const onCompare = vi.fn();
    const tree = renderInteractive({
      initialUserA: ' octo ',
      initialUserB: 'torvalds',
      onCompare,
    });
    const form = findElement(tree, (el) => el.type === 'form');
    const preventDefault = vi.fn();

    form?.props.onSubmit?.({ preventDefault } as unknown as FormEvent);

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith('/compare?user1=octo&user2=torvalds');
    expect(onCompare).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid or equal usernames pre-flight, sets aria-invalid + role="alert", and clears on change', () => {
    const props: SearchBarProps = { initialUserA: 'invalid_user', initialUserB: 'torvalds' };
    let tree = renderInteractive(props);
    const form = findElement(tree, (el) => el.type === 'form');
    const preventDefault = vi.fn();

    form?.props.onSubmit?.({ preventDefault } as unknown as FormEvent);

    expect(pushMock).not.toHaveBeenCalled();

    tree = renderInteractive(props);
    const alert = findElement(tree, (el) => (el.props as { role?: string }).role === 'alert');
    expect(alert).not.toBeNull();
    expect(alert?.props.children).toBe('Both usernames must be valid GitHub usernames');

    const inputA = findElement(tree, (el) => el.props.id === 'developer-a-search');
    const inputB = findElement(tree, (el) => el.props.id === 'developer-b-search');
    expect((inputA?.props as { 'aria-invalid'?: boolean })['aria-invalid']).toBe(true);
    expect((inputB?.props as { 'aria-invalid'?: boolean })['aria-invalid']).toBeUndefined();
    expect((inputA?.props as { spellCheck?: boolean }).spellCheck).toBe(false);

    (inputA?.props as { onChange?: (value: string) => void }).onChange?.('octocat');
    tree = renderInteractive(props);
    expect(findElement(tree, (el) => (el.props as { role?: string }).role === 'alert')).toBeNull();
  });

  it('rejects equal usernames case-insensitively and marks both inputs aria-invalid', () => {
    const props: SearchBarProps = { initialUserA: 'Torvalds', initialUserB: 'torvalds' };
    let tree = renderInteractive(props);
    const form = findElement(tree, (el) => el.type === 'form');

    form?.props.onSubmit?.({ preventDefault: vi.fn() } as unknown as FormEvent);
    expect(pushMock).not.toHaveBeenCalled();

    tree = renderInteractive(props);
    const alert = findElement(tree, (el) => (el.props as { role?: string }).role === 'alert');
    expect(alert?.props.children).toBe('Please provide two different usernames');
    const inputA = findElement(tree, (el) => el.props.id === 'developer-a-search');
    const inputB = findElement(tree, (el) => el.props.id === 'developer-b-search');
    expect((inputA?.props as { 'aria-invalid'?: boolean })['aria-invalid']).toBe(true);
    expect((inputB?.props as { 'aria-invalid'?: boolean })['aria-invalid']).toBe(true);
  });
});

