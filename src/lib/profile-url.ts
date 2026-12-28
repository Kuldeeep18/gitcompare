import { safeExternalUrl } from '@/lib/repo-analytics';

export function normalizeBlogUrl(blog: string | null | undefined) {
  const value = blog?.trim();
  if (!value) return null;

  const hasScheme = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(value);
  const candidate = hasScheme ? value : `https://${value.replace(/^\/+/, '')}`;

  return safeExternalUrl(candidate) || null;
}
