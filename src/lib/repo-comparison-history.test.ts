import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addRepoHistory, clearRepoHistory, readRepoHistory, removeRepoHistory, saveRepoHistory,
  REPO_HISTORY_KEY, type RepoHistoryEntry,
} from './repo-comparison-history';

const entry = (repoA: string, repoB: string): RepoHistoryEntry => ({
  repoA, repoB, comparedAt: '2026-01-01T00:00:00.000Z',
});

function stubStorage(initial = '[]') {
  const state = { stored: initial };
  const dispatchEvent = vi.fn();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: () => state.stored,
      setItem: (key: string, value: string) => { expect(key).toBe(REPO_HISTORY_KEY); state.stored = value; },
    },
    dispatchEvent,
  });
  return { state, dispatchEvent };
}

afterEach(() => vi.unstubAllGlobals());

describe('repository comparison history', () => {
  it('keeps five distinct pairs, ignoring order and case', () => {
    let history: RepoHistoryEntry[] = [];
    for (const name of ['one', 'two', 'three', 'four', 'five', 'six']) {
      history = addRepoHistory(history, entry(`o/${name}`, 'o/other'));
    }
    expect(history).toHaveLength(5);
    history = addRepoHistory(history, entry('O/OTHER', 'o/FIVE'));
    expect(history).toHaveLength(5);
    expect(history[0]).toEqual(entry('O/OTHER', 'o/FIVE'));
    expect(history.filter((item) => item.repoA === 'o/five')).toHaveLength(0);
  });

  it('drops stored entries that are not two different owner/repo names', () => {
    stubStorage(JSON.stringify([
      entry('o/a', 'o/b'), entry('o/a', 'O/A'), entry('nope', 'o/b'), entry('o/..', 'o/b'),
      entry('o/a/b', 'o/c'), { repoA: 'o/a' }, null,
    ]));
    expect(readRepoHistory()).toEqual([entry('o/a', 'o/b')]);
  });

  it('saves, removes one pair and clears all, telling the page each time', () => {
    const { dispatchEvent } = stubStorage();
    saveRepoHistory('o/a', 'o/b');
    saveRepoHistory('o/c', 'o/d');
    removeRepoHistory(entry('O/B', 'o/a'));
    expect(readRepoHistory().map((item) => item.repoA)).toEqual(['o/c']);
    clearRepoHistory();
    expect(readRepoHistory()).toEqual([]);
    expect(dispatchEvent).toHaveBeenCalledTimes(4);
  });

  it('does not throw when storage is corrupt or blocked', () => {
    stubStorage('{broken');
    expect(readRepoHistory()).toEqual([]);
    vi.stubGlobal('window', { get localStorage() { throw new Error('disabled'); } });
    expect(readRepoHistory()).toEqual([]);
    expect(() => saveRepoHistory('o/a', 'o/b')).not.toThrow();
    expect(() => clearRepoHistory()).not.toThrow();
  });
});
