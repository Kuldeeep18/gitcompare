import { test as base, expect } from '@playwright/test';
import {
  mockGitHubApi,
  type GitHubApiMockController,
  type GitHubMockOptions,
} from '../helpers/api-mock';
import {
  attachPageErrorMonitor,
  type PageErrorMonitor,
} from '../helpers/page-errors';

export interface E2EFixtures {
  pageErrors: PageErrorMonitor;
  githubApiMock: (options?: GitHubMockOptions) => Promise<GitHubApiMockController>;
}

export const test = base.extend<E2EFixtures>({
  pageErrors: [
    async ({ page }, provide) => {
      const monitor = attachPageErrorMonitor(page);
      let testError: unknown;
      try {
        await provide(monitor);
      } catch (err) {
        testError = err;
      }

      try {
        monitor.assertNoPageErrors();
      } catch (teardownError) {
        if (testError !== undefined) {
          throw new AggregateError(
            [testError, teardownError],
            'Test execution and pageerror teardown both failed',
          );
        }
        throw teardownError;
      }

      if (testError !== undefined) {
        throw testError;
      }
    },
    { auto: true },
  ],

  githubApiMock: async ({ page }, provide) => {
    const controllers: GitHubApiMockController[] = [];
    let testError: unknown;
    try {
      await provide(async (options?: GitHubMockOptions) => {
        const controller = await mockGitHubApi(page, options);
        controllers.push(controller);
        return controller;
      });
    } catch (err) {
      testError = err;
    }

    try {
      for (const controller of controllers) {
        controller.assertNoUnmockedRequests();
      }
    } catch (teardownError) {
      if (testError !== undefined) {
        throw new AggregateError(
          [testError, teardownError],
          'Test execution and githubApiMock teardown both failed',
        );
      }
      throw teardownError;
    }

    if (testError !== undefined) {
      throw testError;
    }
  },
});

export { expect };
