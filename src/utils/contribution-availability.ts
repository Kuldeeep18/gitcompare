import type { UserProfile } from '@/types/comparison';

export function contributionNotice(
  profile: Pick<
    UserProfile,
    'contributions' | 'contributionsAvailable' | 'contributionUnavailableReason'
  >
): string | null {
  if (profile.contributionsAvailable ?? (profile.contributions !== null)) {
    return null;
  }

  if (profile.contributionUnavailableReason === 'missing-token') {
    return 'GitHub GraphQL contribution and streak statistics require a server-side GITHUB_TOKEN in .env.local. Ask the application administrator to configure it and restart the app.';
  }

  if (profile.contributionUnavailableReason === 'organization') {
    return 'GitHub Organizations do not have personal contribution calendars. Contribution and streak statistics are unavailable for organization accounts.';
  }

  return 'GitHub GraphQL contribution data is currently unavailable. Please try again later.';
}