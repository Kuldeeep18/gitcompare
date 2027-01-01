type ComparisonUsernames = { userA: string; userB: string } | { error: string };
type SingleUsernameResult = { username: string } | { error: string };

// GitHub usernames are 1–39 ASCII alphanumeric characters or single hyphens.
// Hyphens cannot occur at the start or end or consecutively.
export const GITHUB_USERNAME_REGEX = /^(?=.{1,39}$)[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/;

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
