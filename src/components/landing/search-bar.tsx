'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, GitCompare, Search, ArrowRight, X } from 'lucide-react';
import { GitHubAutocomplete } from '@/components/shared/github-autocomplete';
import { validateComparisonUsernames, validateGitHubUsername } from '@/lib/comparison-usernames';

export interface SearchBarProps {
  initialUserA?: string;
  initialUserB?: string;
  onCompare?: () => void;
}

export function SearchBar({ initialUserA = '', initialUserB = '', onCompare }: SearchBarProps) {
  const router = useRouter();
  const [userA, setUserA] = useState(initialUserA);
  const [userB, setUserB] = useState(initialUserB);
  const [error, setError] = useState<string | null>(null);
  const inputARef = useRef<HTMLInputElement>(null);
  const inputBRef = useRef<HTMLInputElement>(null);

  const handleClearA = () => {
    setUserA('');
    setError(null);
    inputARef.current?.focus();
  };

  const handleClearB = () => {
    setUserB('');
    setError(null);
    inputBRef.current?.focus();
  };

  const handleChangeA = (value: string) => {
    setUserA(value);
    if (error) setError(null);
  };

  const handleChangeB = (value: string) => {
    setUserB(value);
    if (error) setError(null);
  };

  const handleSwap = () => {
    setUserA(userB);
    setUserB(userA);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validation = validateComparisonUsernames(userA, userB);
    if ('error' in validation) {
      setError(validation.error);
      return;
    }

    router.push(`/compare?user1=${encodeURIComponent(validation.userA)}&user2=${encodeURIComponent(validation.userB)}`);
    onCompare?.();
  };

  const sameUser = Boolean(
    userA.trim() && userB.trim() && userA.trim().toLowerCase() === userB.trim().toLowerCase(),
  );
  const invalidA = Boolean(error && ('error' in validateGitHubUsername(userA) || sameUser));
  const invalidB = Boolean(error && ('error' in validateGitHubUsername(userB) || sameUser));

  return (
    <div className="w-full max-w-2xl mx-auto">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative group">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-xl opacity-20 blur-sm group-focus-within:opacity-40 transition duration-300" />
            <div className="relative flex items-center bg-card/60 backdrop-blur-md border border-border dark:border-white/10 rounded-xl px-4 py-3.5">
              <Search className="h-5 w-5 text-muted-foreground mr-3 shrink-0" />
              <label htmlFor="developer-a-search" className="sr-only">Developer A username</label>
              <GitHubAutocomplete
                id="developer-a-search"
                inputRef={inputARef}
                searchType="users"
                value={userA}
                onChange={handleChangeA}
                placeholder="Developer A (e.g. torvalds)"
                spellCheck={false}
                aria-invalid={invalidA || undefined}
              />
              {userA.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearA}
                  aria-label="Clear Developer A username"
                  className="ml-2 text-muted-foreground hover:text-foreground transition-colors shrink-0">
                  <X className="h-4 w-4" />
                </button>)}
            </div>
          </div>

          <div className="relative group">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-xl opacity-20 blur-sm group-focus-within:opacity-40 transition duration-300" />
            <div className="relative flex items-center bg-card/60 backdrop-blur-md border border-border dark:border-white/10 rounded-xl px-4 py-3.5">
              <Search className="h-5 w-5 text-muted-foreground mr-3 shrink-0" />
              <label htmlFor="developer-b-search" className="sr-only">Developer B username</label>
              <GitHubAutocomplete
                id="developer-b-search"
                inputRef={inputBRef}
                searchType="users"
                value={userB}
                onChange={handleChangeB}
                placeholder="Developer B (e.g. gaearon)"
                spellCheck={false}
                aria-invalid={invalidB || undefined}
              />
              {userB.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearB}
                  aria-label="Clear Developer B username"
                  className="ml-2 text-muted-foreground hover:text-foreground transition-colors shrink-0">
                  <X className="h-4 w-4" />
                </button>)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSwap}
          disabled={!userA && !userB}
          aria-label="Swap Developer A and Developer B usernames"
          className="mx-auto flex items-center gap-1.5 rounded-lg border border-border dark:border-white/10 bg-card/60 px-3.5 py-2 text-xs font-semibold hover:bg-muted dark:hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          Swap A ↔ B
        </button>

        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400 text-center animate-shake">{error}</p>
        )}

        <button
          type="submit"
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 py-4 font-semibold text-white transition-all duration-300 hover:shadow-lg hover:shadow-indigo-500/25 hover:-translate-y-0.5 active:translate-y-0 group"
        >
          <GitCompare className="h-5 w-5 transition-transform group-hover:rotate-180 duration-500" />
          Compare Profiles
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </button>
      </form>
    </div>
  );
}
