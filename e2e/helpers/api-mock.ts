import type { Page, Route } from '@playwright/test';
import type { RepoDetails } from '@/components/comparison/repo-summary-card';
import type { UserProfile } from '@/types/comparison';
import {
  createComparisonResult,
  findMockProfile,
  findMockRepo,
} from '../fixtures/github';

export interface GitHubMockOptions {
  profiles?: Record<string, UserProfile>;
  repos?: Record<string, RepoDetails>;
}

export interface GitHubApiMockController {
  requests: string[];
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
  const unmockedRequests: string[] = [];

  await page.route('**/api/github/**', async (route) => {
    const request = route.request();
    const method = request.method().toUpperCase();
    const url = new URL(request.url());
    const pathWithQuery = `${url.pathname}${url.search}`;
    requests.push(`${method} ${pathWithQuery}`);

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

    unmockedRequests.push(`${method} ${pathWithQuery}`);
    await fulfillJson(route, 501, {
      error: `Unmocked GitHub API endpoint: ${pathWithQuery}`,
    });
  });

  return {
    requests,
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
