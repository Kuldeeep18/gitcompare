import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile } from '@/test/factories';
import type { ComparisonResult } from '@/types/comparison';

const pushMock = vi.fn();
let currentSearchParams = new URLSearchParams();

const hookState = {
  active: false,
  values: [] as unknown[],
  cursor: 0,
  refs: [] as Array<{ current: unknown }>,
  refCursor: 0,
  effects: [] as Array<{ effect: () => void | (() => void); deps?: readonly unknown[] }>,
};

function resetHooks() {
  hookState.values = [];
  hookState.cursor = 0;
  hookState.refs = [];
  hookState.refCursor = 0;
  hookState.effects = [];
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => currentSearchParams,
}));

vi.mock('@/hooks/use-leaderboard', () => ({
  useLeaderboard: () => ({ add: vi.fn() }),
}));

vi.mock('html2canvas', () => ({ default: vi.fn() }));
vi.mock('jspdf', () => ({ default: vi.fn() }));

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
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => {
      if (!hookState.active) {
        return actual.useEffect(effect, deps);
      }
      hookState.effects.push({ effect, deps });
    },
  };
});

import { SearchBar } from '@/components/landing/search-bar';
import { CompareView } from './page';

type AnyElement = ReactElement<{
  id?: string;
  type?: string;
  'aria-label'?: string;
  'aria-expanded'?: boolean;
  'aria-controls'?: string;
  initialUserA?: string;
  initialUserB?: string;
  onClick?: () => void;
  onCompare?: () => void;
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

function makeComparison(loginA: string, loginB: string): ComparisonResult {
  return {
    userA: makeProfile({ user: { login: loginA } }),
    userB: makeProfile({ user: { login: loginB } }),
    insights: [],
    winner: [],
  };
}

function makeHookProps(result: ComparisonResult | null) {
  return {
    result,
    loading: false,
    error: null,
    compare: vi.fn().mockResolvedValue(undefined),
    reset: vi.fn(),
  };
}

function renderWithProps(props: ReturnType<typeof makeHookProps>): AnyElement {
  hookState.active = true;
  hookState.cursor = 0;
  hookState.refCursor = 0;
  try {
    return CompareView(props) as AnyElement;
  } finally {
    hookState.active = false;
  }
}

function renderInteractive(result: ComparisonResult | null): AnyElement {
  return renderWithProps(makeHookProps(result));
}

describe('CompareView', () => {
  beforeEach(() => {
    pushMock.mockReset();
    currentSearchParams = new URLSearchParams();
    resetHooks();
    hookState.active = false;
  });

  it('renders Compare Developers, SearchBar, and ComparisonHistory when query params are absent', () => {
    const html = renderToStaticMarkup(createElement(CompareView, makeHookProps(null)));

    expect(html).toContain('Compare Developers');
    expect(html).toContain('id="developer-a-search"');
    expect(html).toContain('id="developer-b-search"');
    expect(html).toContain('Recent comparisons');
    expect(html).not.toContain('Invalid Usernames');
  });

  it('pre-fills Developer A when only user1 is present', () => {
    currentSearchParams = new URLSearchParams('user1=%20octocat%20');
    const html = renderToStaticMarkup(createElement(CompareView, makeHookProps(null)));

    expect(html).toContain('Compare Developers');
    expect(html).toContain('value="octocat"');
    expect(html).toContain('Recent comparisons');
    expect(html).not.toContain('Invalid Usernames');
  });

  it('pre-fills Developer B when only user2 is present', () => {
    currentSearchParams = new URLSearchParams('user2=torvalds');
    const html = renderToStaticMarkup(createElement(CompareView, makeHookProps(null)));

    expect(html).toContain('Compare Developers');
    expect(html).toContain('value="torvalds"');
    expect(html).toContain('Recent comparisons');
    expect(html).not.toContain('Invalid Usernames');
  });

  it('navigates using canonical URL-encoded logins when Swap is clicked', () => {
    currentSearchParams = new URLSearchParams('user1=octo&user2=torvalds');
    const result = makeComparison('OctoCat', 'torvalds');
    const tree = renderInteractive(result);

    const swapButton = findElement(
      tree,
      (el) => el.type === 'button' && el.props['aria-label'] === 'Swap OctoCat and torvalds',
    );
    expect(swapButton).not.toBeNull();

    swapButton?.props.onClick?.();
    expect(pushMock).toHaveBeenCalledWith('/compare?user1=torvalds&user2=OctoCat');
  });

  it('falls back to query params when canonical login is empty on Swap', () => {
    currentSearchParams = new URLSearchParams('user1=first%20user&user2=second%20user');
    const result = makeComparison('', '');
    const tree = renderInteractive(result);

    const swapButton = findElement(
      tree,
      (el) => el.type === 'button' && el.props['aria-label'] === 'Swap first user and second user',
    );
    expect(swapButton).not.toBeNull();

    swapButton?.props.onClick?.();
    expect(pushMock).toHaveBeenCalledWith('/compare?user1=second%20user&user2=first%20user');
  });

  it('starts the Compare another pair launcher collapsed, toggles open with canonical logins, and auto-collapses when the pair changes', () => {
    currentSearchParams = new URLSearchParams('user1=octo&user2=hubot');
    const pair1 = makeComparison('OctoCat', 'Hubot');
    let tree = renderInteractive(pair1);

    const toggleSelector = (el: AnyElement) =>
      el.type === 'button' && el.props['aria-controls'] === 'compare-another-pair-panel';

    const collapsedButton = findElement(tree, toggleSelector);
    expect(collapsedButton).not.toBeNull();
    expect(collapsedButton?.props['aria-expanded']).toBe(false);
    expect(findElement(tree, (el) => el.props.id === 'compare-another-pair-panel')).toBeNull();

    collapsedButton?.props.onClick?.();
    tree = renderInteractive(pair1);

    const expandedButton = findElement(tree, toggleSelector);
    expect(expandedButton?.props['aria-expanded']).toBe(true);
    expect(findElement(tree, (el) => el.props.id === 'compare-another-pair-panel')).not.toBeNull();

    const launcherSearchBar = findElement(tree, (el) => el.type === SearchBar);
    expect(launcherSearchBar).not.toBeNull();
    expect(launcherSearchBar?.props.initialUserA).toBe('OctoCat');
    expect(launcherSearchBar?.props.initialUserB).toBe('Hubot');
    expect(launcherSearchBar?.key).toBe(JSON.stringify(['OctoCat', 'Hubot']));

    // Navigating or swapping to a new pair automatically collapses the launcher.
    currentSearchParams = new URLSearchParams('user1=Hubot&user2=OctoCat');
    const pair2 = makeComparison('Hubot', 'OctoCat');
    tree = renderInteractive(pair2);
    expect(findElement(tree, toggleSelector)?.props['aria-expanded']).toBe(false);
    expect(findElement(tree, (el) => el.props.id === 'compare-another-pair-panel')).toBeNull();

    // Opening again stays synced to the new pair and collapses on submit callback.
    findElement(tree, toggleSelector)?.props.onClick?.();
    tree = renderInteractive(pair2);
    const syncedSearchBar = findElement(tree, (el) => el.type === SearchBar);
    expect(syncedSearchBar?.props.initialUserA).toBe('Hubot');
    expect(syncedSearchBar?.props.initialUserB).toBe('OctoCat');
    expect(syncedSearchBar?.key).toBe(JSON.stringify(['Hubot', 'OctoCat']));

    syncedSearchBar?.props.onCompare?.();
    tree = renderInteractive(pair2);
    expect(findElement(tree, toggleSelector)?.props['aria-expanded']).toBe(false);
  });

  it('drops the previous comparison and the launcher pair when the query loses a user', () => {
    currentSearchParams = new URLSearchParams('user1=octo&user2=hubot');
    const props = makeHookProps(makeComparison('OctoCat', 'Hubot'));
    renderWithProps(props);

    // The pair effect comes first; with both users it compares and leaves the
    // launcher alone.
    expect(hookState.effects).toHaveLength(2);
    hookState.effects[0].effect();
    expect(props.compare).toHaveBeenCalledWith('octo', 'hubot');
    expect(props.reset).not.toHaveBeenCalled();

    // Re-open the launcher on this pair. useState slots: statusMessage is 0,
    // the launcher pair key 1, exportingPdf 2.
    hookState.values[1] = JSON.stringify(['OctoCat', 'Hubot']);

    for (const query of ['', 'user1=octo']) {
      currentSearchParams = new URLSearchParams(query);
      hookState.effects = [];
      renderWithProps(props);
      hookState.effects[0].effect();

      expect(props.compare).toHaveBeenCalledTimes(1);
      expect.soft(hookState.values[1]).toBeNull();
      expect.soft(props.reset).toHaveBeenCalled();
    }
    expect(props.reset).toHaveBeenCalledTimes(2);
  });
});

