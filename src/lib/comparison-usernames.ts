type ComparisonUsernames = { userA: string; userB: string } | { error: string };
type SingleUsernameResult = { username: string } | { error: string };
type RepoResult = { repo: string } | { error: string };

// GitHub usernames are 1–39 ASCII alphanumeric characters or single hyphens.
// Hyphens cannot occur at the start or end or consecutively.
export const GITHUB_USERNAME_REGEX = /^(?=.{1,39}$)[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/;
const GITHUB_REPO_NAME_REGEX = /^[a-zA-Z0-9._-]{1,100}$/;

export function validateGitHubUsername(rawUsername: string | null | undefined): SingleUsernameResult {
  const username = rawUsername?.trim();

  if (!username) {
    return { error: 'Please enter a GitHub username.' };
  }

  if (!GITHUB_USERNAME_REGEX.test(username)) {
    return {
      error: 'Enter a valid GitHub username (1-39 letters, numbers, or single hyphens).',
    };
  }

  return { username };
}

export function validateComparisonUsernames(
  rawUserA: string | null,
  rawUserB: string | null
): ComparisonUsernames {
  if (!rawUserA?.trim() || !rawUserB?.trim()) {
    return { error: 'Both userA and userB parameters are required' };
  }

  const resultA = validateGitHubUsername(rawUserA);
  const resultB = validateGitHubUsername(rawUserB);

  if ('error' in resultA || 'error' in resultB) {
    return { error: 'Both usernames must be valid GitHub usernames' };
  }

  const userA = resultA.username;
  const userB = resultB.username;

  if (userA.toLowerCase() === userB.toLowerCase()) {
    return { error: 'Please provide two different usernames' };
  }

  return { userA, userB };
}

export function parseGitHubRepo(rawRepo: string | null | undefined): RepoResult {
  const trimmed = rawRepo?.trim();
  if (!trimmed) {
    return { error: 'Please provide both repository links in owner/name format (e.g. facebook/react)' };
  }

  let owner: string;
  let repoName: string;

  if (/^https?:\/\//i.test(trimmed) || /^(?:www\.)?github\.com\//i.test(trimmed)) {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const url = new URL(candidate);
      const host = url.hostname.toLowerCase();
      if (host !== 'github.com' && host !== 'www.github.com') {
        return { error: 'Please enter a valid GitHub repository URL or owner/name (e.g. facebook/react)' };
      }
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length !== 2) {
        return { error: 'Please provide both repository links in owner/name format (e.g. facebook/react)' };
      }
      owner = segments[0];
      repoName = segments[1].replace(/\.git$/i, '');
    } catch {
      return { error: 'Please enter a valid GitHub repository URL or owner/name (e.g. facebook/react)' };
    }
  } else {
    if (trimmed.includes('://') || /\s/.test(trimmed)) {
      return { error: 'Please provide both repository links in owner/name format (e.g. facebook/react)' };
    }
    const parts = trimmed.split('/');
    if (parts.length !== 2) {
      return { error: 'Please provide both repository links in owner/name format (e.g. facebook/react)' };
    }
    owner = parts[0];
    repoName = parts[1].replace(/\.git$/i, '');
  }

  if (
    !GITHUB_USERNAME_REGEX.test(owner) ||
    !GITHUB_REPO_NAME_REGEX.test(repoName) ||
    repoName === '.' ||
    repoName === '..'
  ) {
    return { error: 'Please provide both repository links in owner/name format (e.g. facebook/react)' };
  }

  return { repo: `${owner}/${repoName}` };
}
