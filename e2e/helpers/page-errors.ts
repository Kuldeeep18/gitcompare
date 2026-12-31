import type { Page } from '@playwright/test';

export interface PageErrorMonitor {
  errors: Error[];
  assertNoPageErrors: () => void;
  clear: () => void;
}

export function attachPageErrorMonitor(page: Page): PageErrorMonitor {
  const errors: Error[] = [];

  page.on('pageerror', (error) => {
    errors.push(error);
  });

  return {
    errors,
    assertNoPageErrors: () => {
      if (errors.length === 0) return;
      const details = errors
        .map((error, index) => `[${index + 1}] ${error.name}: ${error.message}\n${error.stack ?? ''}`)
        .join('\n\n');
      throw new Error(`Uncaught browser pageerror(s) detected:\n${details}`);
    },
    clear: () => {
      errors.length = 0;
    },
  };
}
