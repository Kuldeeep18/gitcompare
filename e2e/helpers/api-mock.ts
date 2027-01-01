import type { Page, Route } from '@playwright/test';
import type { RepoDetails } from '@/components/comparison/repo-summary-card';
import type { UserProfile } from '@/types/comparison';
import {
  createComparisonResult,
  findMockProfile,
  findMockRepo,
  MOCK_PROFILES,
  MOCK_REPOS,
} from '../fixtures/github';

export interface GitHubMockOptions {
  profiles?: Record<string, UserProfile>;
  repos?: Record<string, RepoDetails>;
}

export interface GitHubApiMockController {
  /**
   * Data requests (compare/user/repos), in order. Autocomplete search
   * requests are tracked separately in `searchRequests`: they are debounced
   * background lookups, so whether one fires before a form is submitted is
   * timing-dependent and must not make strict data-request assertions flaky.
   */
  requests: string[];
  /** Autocomplete `GET /api/github/search` requests, in order. */
  searchRequests: string[];
  unmockedRequests: string[];
  assertNoUnmockedRequests: () => void;
}

function fulfillJson(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

export async function mockGitHubApi(
  page: Page,
  options: GitHubMockOptions = {},
): Promise<GitHubApiMockController> {
  const requests: string[] = [];
  const searchRequests: string[] = [];
  const unmockedRequests: string[] = [];

  await page.route('**/api/github/**', async (route) => {
    const request = route.request();
    const method = request.method().toUpperCase();
    const url = new URL(request.url());
    const pathWithQuery = `${url.pathname}${url.search}`;
    if (url.pathname === '/api/github/search') {
      searchRequests.push(`${method} ${pathWithQuery}`);
    } else {
      requests.push(`${method} ${pathWithQuery}`);
    }

    if (!url.pathname.startsWith('/api/github/')) {
      await route.continue();
      return;
    }

    if (method !== 'GET') {
      unmockedRequests.push(`${method} ${pathWithQuery}`);
      await fulfillJson(route, 405, {
        error: `Method ${method} not allowed for ${url.pathname}`,
      });
      return;
    }

    if (url.pathname === '/api/github/compare') {
      const userA = url.searchParams.get('userA')?.trim() ?? '';
      const userB = url.searchParams.get('userB')?.trim() ?? '';

      if (!userA || !userB) {
        await fulfillJson(route, 400, {
          error: 'Both userA and userB query parameters are required',
        });
        return;
      }

      if (userA.toLowerCase() === userB.toLowerCase()) {
        await fulfillJson(route, 400, {
          error: 'Please enter two different GitHub usernames to compare',
        });
        return;
      }

      const profileA = findMockProfile(userA, options.profiles);
      if (!profileA) {
        await fulfillJson(route, 404, {
          error: `GitHub user "${userA}" not found`,
        });
        return;
      }

      const profileB = findMockProfile(userB, options.profiles);
      if (!profileB) {
        await fulfillJson(route, 404, {
          error: `GitHub user "${userB}" not found`,
        });
        return;
      }

      await fulfillJson(route, 200, createComparisonResult(profileA, profileB));
      return;
    }

    if (url.pathname === '/api/github/user') {
      const username = url.searchParams.get('username')?.trim() ?? '';
      if (!username) {
        await fulfillJson(route, 400, { error: 'Username parameter is required' });
        return;
      }

      const profile = findMockProfile(username, options.profiles);
      if (!profile) {
        await fulfillJson(route, 404, {
          error: `GitHub user "${username}" not found`,
        });
        return;
      }

      await fulfillJson(route, 200, profile);
      return;
    }

    if (url.pathname === '/api/github/repos') {
      const repoParam = url.searchParams.get('repo')?.trim() ?? '';
      const segments = repoParam.split('/');
      if (!repoParam || segments.length !== 2 || !segments[0] || !segments[1]) {
        await fulfillJson(route, 400, {
          error: 'Repository parameter is required in owner/repo format',
        });
        return;
      }

      const repoDetails = findMockRepo(repoParam, options.repos);
      if (!repoDetails) {
        await fulfillJson(route, 404, {
          error: `Repository "${repoParam}" not found`,
        });
        return;
      }

      await fulfillJson(route, 200, repoDetails);
      return;
    }

    if (url.pathname === '/api/github/search') {
      const type = url.searchParams.get('type');
      const query = url.searchParams.get('q')?.trim().toLowerCase() ?? '';

      if ((type !== 'users' && type !== 'repos') || !query) {
        await fulfillJson(route, 400, {
          error: 'Search requires type=users|repos and a non-empty q parameter',
        });
        return;
      }

      // Mirror the real route's suggestion shape, derived from the same
      // fixtures (plus any per-test overrides) the data endpoints serve.
      const items =
        type === 'users'
          ? Object.values({ ...MOCK_PROFILES, ...options.profiles })
              .filter((profile) => profile.user.login.toLowerCase().includes(query))
              .map((profile) => ({
                value: profile.user.login,
                label: profile.user.login,
                description: 'User',
                avatarUrl: profile.user.avatar_url,
              }))
          : Object.values({ ...MOCK_REPOS, ...options.repos })
              .filter((repo) => repo.full_name.toLowerCase().includes(query))
              .map((repo) => ({
                value: repo.full_name,
                label: repo.full_name,
                description: repo.description,
                avatarUrl: null,
              }));

      await fulfillJson(route, 200, { items });
      return;
    }

    unmockedRequests.push(`${method} ${pathWithQuery}`);
    await fulfillJson(route, 501, {
      error: `Unmocked GitHub API endpoint: ${pathWithQuery}`,
    });
  });

  return {
    requests,
    searchRequests,
    unmockedRequests,
    assertNoUnmockedRequests: () => {
      if (unmockedRequests.length > 0) {
        throw new Error(
          `Unexpected unmocked GitHub API requests:\n${unmockedRequests.join('\n')}`,
        );
      }
    },
  };
}
