'use client';

import {
  AlertCircle,
  Clock,
  ExternalLink,
  Eye,
  FileCode,
  GitFork,
  Globe,
  HardDrive,
  Star,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { RepoHealthBadges, resolveRepoHealth } from '@/components/comparison/repo-health';
import { useRovingFocus } from '@/hooks/use-roving-focus';
import type { RepoHealth } from '@/lib/repo-health';
import {
  computeLanguageBreakdown,
  formatRepoSize,
  safeExternalUrl,
} from '@/lib/repo-analytics';
import { formatDate, formatNumber, getRelativeTime } from '@/utils/format';
import { AvatarFallback } from '@/components/shared/avatar-fallback';
import { safeGitHubAvatarUrl } from '@/lib/avatar-url';

export interface RepoContributor {
  login: string;
  avatar_url: string;
  contributions: number;
  html_url?: string;
}

export interface RepoDetails {
  name: string;
  full_name: string;
  html_url?: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  subscribers_count?: number;
  open_issues_count: number;
  size: number;
  language: string | null;
  contributorCount: number;
  topContributors?: RepoContributor[];
  languageBreakdown: Record<string, number>;
  license?: { key?: string | null; name?: string | null; spdx_id?: string | null } | null;
  topics?: string[];
  archived?: boolean;
  fork?: boolean;
  default_branch?: string;
  pushed_at?: string | null;
  homepage?: string | null;
  health?: RepoHealth | null;
}

interface RepoSummaryCardProps {
  repo: RepoDetails;
  accent: 'indigo' | 'purple';
}

interface RepoMetric {
  name: string;
  value: string;
  text: string;
  icon: LucideIcon;
  iconClass: string;
  wide?: boolean;
}

export function RepoSummaryCard({ repo, accent }: RepoSummaryCardProps) {
  const accentText =
    accent === 'indigo'
      ? 'text-indigo-700 dark:text-indigo-300'
      : 'text-purple-700 dark:text-purple-300';
  const accentIcon = accent === 'indigo' ? 'text-indigo-500 dark:text-indigo-400' : 'text-purple-500 dark:text-purple-400';
  const repoHref = safeExternalUrl(repo.html_url);
  const homepageHref = safeExternalUrl(repo.homepage);
  const pushedAt = repo.pushed_at && !Number.isNaN(Date.parse(repo.pushed_at)) ? repo.pushed_at : null;
  const watchers = repo.subscribers_count ?? repo.watchers_count;
  const language = repo.language || 'None';
  const metrics: RepoMetric[] = [
    { name: 'Stars', value: formatNumber(repo.stargazers_count), text: `${formatNumber(repo.stargazers_count)} stars`, icon: Star, iconClass: 'text-amber-500 dark:text-yellow-400' },
    { name: 'Forks', value: formatNumber(repo.forks_count), text: `${formatNumber(repo.forks_count)} forks`, icon: GitFork, iconClass: 'text-sky-600 dark:text-sky-400' },
    { name: 'Watchers', value: formatNumber(watchers), text: `${formatNumber(watchers)} watchers`, icon: Eye, iconClass: 'text-purple-600 dark:text-purple-400' },
    { name: 'Open Issues', value: formatNumber(repo.open_issues_count), text: `${formatNumber(repo.open_issues_count)} open issues`, icon: AlertCircle, iconClass: 'text-red-600 dark:text-red-400' },
    { name: 'Size', value: formatRepoSize(repo.size), text: formatRepoSize(repo.size), icon: HardDrive, iconClass: accentIcon },
    { name: 'Contributors', value: formatNumber(repo.contributorCount), text: `${formatNumber(repo.contributorCount)} contributors`, icon: Users, iconClass: accentIcon },
    { name: 'Primary Language', value: language, text: `Primary Language: ${language}`, icon: FileCode, iconClass: accentIcon, wide: true },
  ];
  const getMetricProps = useRovingFocus(metrics.length);

  return (
    <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xl font-bold truncate">
            {repoHref ? (
              <a
                href={repoHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <span className="truncate">{repo.name}</span>
                <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            ) : (
              repo.name
            )}
          </h2>
          {repoHref ? (
            <a
              href={repoHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`text-xs font-semibold mb-3 inline-block hover:underline ${accentText}`}
            >
              {repo.full_name}
            </a>
          ) : (
            <p className={`text-xs font-semibold mb-3 ${accentText}`}>{repo.full_name}</p>
          )}
        </div>
      </div>

      {repo.description && (
        <p className="text-sm text-muted-foreground line-clamp-3 mb-4 leading-relaxed">
          {repo.description}
        </p>
      )}

      {(pushedAt || homepageHref) && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {pushedAt && (
            <span className="inline-flex items-center gap-1.5" title={formatDate(pushedAt)}>
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Last push <time dateTime={pushedAt}>{getRelativeTime(pushedAt)}</time>
              </span>
            </span>
          )}
          {homepageHref && (
            <a
              href={homepageHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-w-0 items-center gap-1.5 hover:underline ${accentText}`}
            >
              <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{new URL(homepageHref).host}</span>
            </a>
          )}
        </div>
      )}

      <div
        role="group"
        aria-label={`${repo.full_name} metrics`}
        className="grid grid-cols-2 gap-4 border-t border-border/60 dark:border-white/5 pt-4"
      >
        {metrics.map(({ name, value, text, icon: Icon, iconClass, wide }, index) => (
          <div
            key={name}
            role="img"
            aria-label={`${name}: ${value}`}
            className={`flex items-center gap-2 text-sm text-muted-foreground rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background ${wide ? 'col-span-2' : ''}`}
            {...getMetricProps(index)}
          >
            <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} />
            <span>{text}</span>
          </div>
        ))}
      </div>

      <RepoHealthBadges health={resolveRepoHealth(repo)} />
    </div>
  );
}

interface RepoBreakdownPanelsProps {
  repoA: RepoDetails;
  repoB: RepoDetails;
}

export function RepoBreakdownPanels({ repoA, repoB }: RepoBreakdownPanelsProps) {
  const renderLanguages = (repo: RepoDetails) => {
    const shares = computeLanguageBreakdown(repo.languageBreakdown);
    if (shares.length === 0) {
      return <p className="text-xs text-muted-foreground">No language breakdown available.</p>;
    }
    return (
      <div className="space-y-3">
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted/60 dark:bg-white/5">
          {shares.map((lang) => (
            <div
              key={lang.name}
              style={{ width: `${Math.max(lang.percentage, 1)}%`, backgroundColor: lang.color }}
              title={`${lang.name}: ${lang.percentage}%`}
            />
          ))}
        </div>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          {shares.map((lang) => (
            <li key={lang.name} className="flex items-center justify-between gap-2 min-w-0">
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: lang.color }}
                />
                <span className="truncate text-foreground">{lang.name}</span>
              </span>
              <span className="text-muted-foreground shrink-0">{lang.percentage}%</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const renderContributors = (repo: RepoDetails) => {
    const list = repo.topContributors ?? [];
    if (list.length === 0) {
      return <p className="text-xs text-muted-foreground">No contributor data available.</p>;
    }
    return (
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {list.slice(0, 6).map((person) => {
          const href = safeExternalUrl(
            person.html_url || `https://github.com/${encodeURIComponent(person.login)}`,
          );
          const avatarUrl = safeGitHubAvatarUrl(person.avatar_url);
          const inner = (
            <>
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={person.login}
                  className="h-7 w-7 rounded-full border border-border dark:border-white/10 shrink-0"
                />
              ) : (
                <AvatarFallback
                  label={person.login}
                  className="h-7 w-7 rounded-full border border-border dark:border-white/10 shrink-0 text-[10px]"
                />
              )}
              <span className="truncate text-xs font-medium text-foreground">{person.login}</span>
              <span className="ml-auto text-xs text-muted-foreground shrink-0">
                {formatNumber(person.contributions)}
              </span>
            </>
          );
          return (
            <li key={person.login}>
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded-lg border border-border/60 dark:border-white/5 bg-muted/40 dark:bg-white/5 px-2.5 py-1.5 hover:bg-muted dark:hover:bg-white/10 transition-colors"
                >
                  {inner}
                </a>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-border/60 dark:border-white/5 bg-muted/40 dark:bg-white/5 px-2.5 py-1.5">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
          <h3 className="text-sm font-bold mb-4">Languages · {repoA.full_name}</h3>
          {renderLanguages(repoA)}
        </div>
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
          <h3 className="text-sm font-bold mb-4">Languages · {repoB.full_name}</h3>
          {renderLanguages(repoB)}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
          <h3 className="text-sm font-bold mb-4">Top Contributors · {repoA.full_name}</h3>
          {renderContributors(repoA)}
        </div>
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
          <h3 className="text-sm font-bold mb-4">Top Contributors · {repoB.full_name}</h3>
          {renderContributors(repoB)}
        </div>
      </div>
    </>
  );
}
