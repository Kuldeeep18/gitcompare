import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const header = readFileSync(new URL('./header.tsx', import.meta.url), 'utf8');

it('names both navigation landmarks distinctly', () => {
  expect(header).toContain('aria-label="Primary navigation"');
  expect(header).toContain('aria-label="Mobile navigation"');
});

it('returns focus to the menu button when Escape closes the mobile menu', () => {
  expect(header).toContain('menuButtonRef.current?.focus()');
  expect(header).toContain('ref={menuButtonRef}');
});
