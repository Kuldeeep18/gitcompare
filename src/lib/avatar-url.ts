import { safeExternalUrl } from '@/lib/repo-analytics';
import Graphemer from 'graphemer';

const GITHUB_AVATAR_HOSTNAME = 'avatars.githubusercontent.com';
const graphemer = new Graphemer();

export function safeGitHubAvatarUrl(
  url: string | null | undefined,
): string | null {
  if (typeof url !== 'string' || !url.trim() || url !== url.trim()) {
    return null;
  }
  if (url.includes('\\') || /[\u0000-\u0020\u007f]/.test(url)) {
    return null;
  }

  const schemeMatch = /^https:\/\//i.exec(url);
  if (!schemeMatch) {
    return null;
  }

  const authorityAndRest = url.slice(schemeMatch[0].length);
  const authority = authorityAndRest.split(/[/?#]/, 1)[0];
  if (
    !authority
    || authority.includes('@')
    || authority.includes(':')
    || authority.includes('%')
  ) {
    return null;
  }
  if (authority.toLowerCase() !== GITHUB_AVATAR_HOSTNAME) {
    return null;
  }

  const safeUrl = safeExternalUrl(url);
  if (!safeUrl) {
    return null;
  }

  try {
    const parsed = new URL(safeUrl);
    if (
      parsed.protocol !== 'https:'
      || parsed.hostname !== GITHUB_AVATAR_HOSTNAME
      || parsed.port
      || parsed.username
      || parsed.password
      || parsed.pathname === '/'
    ) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function getAvatarInitials(
  label: string | null | undefined,
  username?: string | null,
): string {
  const resolvedLabel = label?.trim() || username?.trim() || '';
  const words = resolvedLabel.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return '?';
  }

  const graphemesFor = (value: string): string[] =>
    graphemer.splitGraphemes(value);

  if (words.length === 1) {
    return graphemesFor(words[0]).slice(0, 2).join('').toUpperCase();
  }

  const first = graphemesFor(words[0])[0] ?? '';
  const last = graphemesFor(words[words.length - 1])[0] ?? '';
  return `${first}${last}`.toUpperCase();
}
