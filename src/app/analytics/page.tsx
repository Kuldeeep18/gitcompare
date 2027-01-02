'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Search, Award, BarChart2, Plus, X } from 'lucide-react';
import { ComparisonSkeleton } from '@/components/shared/loading-skeleton';
import { ErrorState } from '@/components/shared/error-state';
import { pageTitle, useDocumentTitle } from '@/hooks/use-document-title';
import { useLeaderboard } from '@/hooks/use-leaderboard';
import { buildAnalyticsPath } from '@/lib/leaderboard-actions';
import { safeExternalUrl } from '@/lib/repo-analytics';
import { createLeaderboardEntry, getAnalytics } from '@/services/analytics-service';
import { UserProfile } from '@/types/comparison';
import { RepositoryHighlights } from '@/components/comparison/repository-highlights';
import { YearlyTimelineChart } from '@/components/comparison/yearly-timeline-chart';
import { contributionNotice } from '@/utils/contribution-availability';
import { AvatarFallback } from '@/components/shared/avatar-fallback';
import { safeGitHubAvatarUrl } from '@/lib/avatar-url';
import { GitHubAutocomplete } from '@/components/shared/github-autocomplete';
import { validateGitHubUsername } from '@/lib/comparison-usernames';

function AnalyticsContent() {
  const router = useRouter();
  const urlUsername = (useSearchParams().get('username') ?? '').trim();
  const { add } = useLeaderboard();

  const [username, setUsername] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  useDocumentTitle(profile && pageTitle(profile.user.login, 'Analytics'));
  const [statusMessage, setStatusMessage] = useState('');

  const inputUsernameRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleClearUser = () => {
    setUsername('');
    setValidationError(null);
    inputUsernameRef.current?.focus();
  };

  const fetchAnalytics = useCallback(async (query: string) => {
    if (abortControllerRef.current && !abortControllerRef.current.signal.aborted) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setUsername(query);
    setValidationError(null);
    setLastQuery(query);
    setError(null);
    setProfile(null);
    setStatusMessage('');
    setLoading(true);

    try {
      const res = await fetch(`/api/github/user?username=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed to fetch user @${query}`);
      }

      const userProfile: UserProfile = await res.json();
      if (!controller.signal.aborted) {
        setProfile(userProfile);
      }
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      setError(err instanceof Error ? err.message : 'An error occurred during calculation');
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  }, []);

  // The URL drives loading, so submits, shared links and leaderboard links all fetch once, here.
  useEffect(() => {
    if (!urlUsername) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear URL-driven state when parameters are removed
      setUsername('');
      setProfile(null);
      setError(null);
      setLastQuery('');
      setValidationError(null);
      setStatusMessage('');
      setLoading(false);
      return;
    }
    const validation = validateGitHubUsername(urlUsername);
    if ('error' in validation) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setUsername(urlUsername);
      setProfile(null);
      setError(null);
      setLastQuery('');
      setValidationError(validation.error);
      setStatusMessage('');
      setLoading(false);
      return;
    }

    void fetchAnalytics(validation.username);
    return () => abortControllerRef.current?.abort();
  }, [urlUsername, fetchAnalytics]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (abortControllerRef.current && !abortControllerRef.current.signal.aborted) return;

    const validation = validateGitHubUsername(username);
    if ('error' in validation) {
      setValidationError(validation.error);
      return;
    }
    const query = validation.username;
    setValidationError(null);
    if (query === urlUsername) {
      void fetchAnalytics(query);
    } else {
      router.replace(buildAnalyticsPath(query), { scroll: false });
    }
  };

  const handleSaveToLeaderboard = () => {
    if (!profile) return;
    add(createLeaderboardEntry(profile));
    setStatusMessage(`@${profile.user.login} saved to leaderboard!`);
  };

  const analytics = profile ? getAnalytics(profile) : null;

  return (
    <>
      <div className="max-w-md mx-auto mb-12">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex items-center bg-card/50 backdrop-blur-md border border-border dark:border-white/10 rounded-xl px-4 py-3 flex-1">
            <Search className="h-5 w-5 text-muted-foreground mr-3 shrink-0" />
            <label htmlFor="github-username" className="sr-only">
              GitHub username
            </label>
            <GitHubAutocomplete
              id="github-username"
              inputRef={inputUsernameRef}
              searchType="users"
              value={username}
              onChange={(val) => {
                setUsername(val);
                if (validationError) setValidationError(null);
              }}
              placeholder="Username (e.g. torvalds)"
              spellCheck={false}
              aria-invalid={validationError ? true : undefined}
            />
            {username.length > 0 && (
              <button
                type="button"
                onClick={handleClearUser}
                aria-label="Clear GitHub username"
                className="ml-2 text-muted-foreground hover:text-foreground transition-colors shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-6 py-3 font-semibold text-white transition-all hover:shadow-lg hover:shadow-indigo-500/20 active:translate-y-0 disabled:opacity-60"
          >
            {loading ? 'Analyzing...' : 'Analyze'}
          </button>
        </form>
        {validationError && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400 text-center mt-2">{validationError}</p>
        )}
      </div>

      {loading && <ComparisonSkeleton />}

      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={() => fetchAnalytics(lastQuery)}
        />
      )}

      {profile && analytics && (
        <div className="space-y-8 animate-fade-in">
          <AnalyticsProfileHeader profile={profile} />
          {contributionNotice(profile) && (
            <p
              role="status"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-200"
            >
              {contributionNotice(profile)}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {statusMessage}
            </p>
            <button
              type="button"
              onClick={handleSaveToLeaderboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border dark:border-white/10 bg-card/60 px-4 py-2 text-sm font-semibold hover:bg-card transition-colors"
            >
              <Plus className="h-4 w-4" /> Save to Leaderboard
            </button>
          </div>

          {/* Main developer stats overview grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {analytics.insights.map((insight, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6 relative group overflow-hidden"
              >
                <div className="absolute top-0 right-0 h-16 w-16 bg-indigo-500/5 rounded-bl-full group-hover:bg-indigo-500/10 transition-colors" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  {insight.title}
                </h3>
                <p className="text-2xl font-extrabold text-foreground mb-1">{insight.value}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{insight.description}</p>
              </div>
            ))}
          </div>

          <RepositoryHighlights profile={profile} />

          <YearlyTimelineChart profiles={[profile]} />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Scorecard breakdown */}
            <div className="md:col-span-2 rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
              <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-indigo-400" /> Score Breakdown
              </h3>
              <div className="space-y-4">
                {Object.entries(analytics.score.breakdown).map(([key, val]) => (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold uppercase tracking-wider text-muted-foreground">
                        {key}
                      </span>
                      <span className="font-bold text-foreground">{val}/100</span>
                    </div>
                    <div className="h-2 w-full bg-muted/60 dark:bg-white/5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full transition-all duration-500"
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Badges overview */}
            <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
              <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
                <Award className="h-5 w-5 text-purple-400" /> Earned Badges
              </h3>
              <div className="flex flex-wrap gap-2.5">
                {analytics.badges.map((badge) => (
                  <div
                    key={badge.id}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 border text-xs font-semibold select-none transition-all ${
                      badge.earned
                        ? 'border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                        : 'border-border/60 dark:border-white/5 bg-muted/60 dark:bg-white/5 text-muted-foreground opacity-50'
                    }`}
                    title={badge.description}
                  >
                    <span>{badge.icon}</span>
                    <span>{badge.name}</span>
                    {badge.earned && (
                      <span className="uppercase tracking-wide text-[10px] opacity-80">
                        {badge.tier}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function AnalyticsProfileHeader({ profile }: { profile: UserProfile }) {
  const githubUrl = safeExternalUrl(profile.user.html_url);
  const avatarUrl = safeGitHubAvatarUrl(profile.user.avatar_url);
  const label = profile.user.name?.trim() || profile.user.login?.trim() || 'User';
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border dark:border-white/10 bg-card/30 p-6 sm:flex-row sm:items-center">
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={label}
          className="h-16 w-16 rounded-full object-cover"
        />
      ) : (
        <AvatarFallback
          label={label}
          username={profile.user.login}
          className="h-16 w-16 rounded-full text-lg"
        />
      )}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-xl font-bold">{label}</h2>
        <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">@{profile.user.login}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {githubUrl && (
          <a
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-border px-3 py-2 text-sm font-semibold"
          >
            GitHub
          </a>
        )}
        <Link
          href={`/compare?user1=${encodeURIComponent(profile.user.login)}`}
          className="rounded-lg bg-indigo-500 px-3 py-2 text-sm font-semibold text-white"
        >
          Compare
        </Link>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <div className="container mx-auto px-4 py-12 max-w-5xl">
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4">
          Profile{' '}
          <span className="bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
            Analytics
          </span>
        </h1>
        <p className="text-muted-foreground text-sm max-w-md mx-auto">
          Generate comprehensive scorecards, quality indicators, and achievements for any developer.
        </p>
      </div>

      <Suspense fallback={null}>
        <AnalyticsContent />
      </Suspense>
    </div>
  );
}

