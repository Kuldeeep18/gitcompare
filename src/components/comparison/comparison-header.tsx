import Image from 'next/image';
import { UserProfile } from '@/types/comparison';
import { AvatarFallback } from '@/components/shared/avatar-fallback';
import { safeGitHubAvatarUrl } from '@/lib/avatar-url';

interface ComparisonHeaderProps {
  userA: UserProfile;
  userB: UserProfile;
}

export function ComparisonHeader({ userA, userB }: ComparisonHeaderProps) {
  const avatarAUrl = safeGitHubAvatarUrl(userA.user.avatar_url);
  const avatarBUrl = safeGitHubAvatarUrl(userB.user.avatar_url);
  const labelA = userA.user.name?.trim() || userA.user.login?.trim() || 'User';
  const labelB = userB.user.name?.trim() || userB.user.login?.trim() || 'User';
  return (
    <div className="flex flex-col md:flex-row items-center justify-center gap-6 md:gap-12 py-8 text-center md:text-left">
      <div className="flex items-center gap-4">
        <div className="relative h-16 w-16 rounded-full overflow-hidden border-2 border-indigo-500/30">
          {avatarAUrl ? (
            <Image
              src={avatarAUrl}
              alt={labelA}
              fill
              sizes="64px"
              className="object-cover"
            />
          ) : (
            <AvatarFallback
              label={labelA}
              username={userA.user.login}
              className="absolute inset-0 h-full w-full text-sm"
            />
          )}
        </div>
        <div>
          <h2 className="text-xl font-bold">{labelA}</h2>
          <p className="text-sm text-indigo-600 dark:text-indigo-400 font-semibold">@{userA.user.login}</p>
        </div>
      </div>

      <div className="relative flex items-center justify-center">
        <div className="absolute inset-0 bg-indigo-500/20 blur-md rounded-full h-12 w-12 mx-auto animate-pulse" />
        <div className="relative h-12 w-12 rounded-full border border-indigo-500/30 bg-background/80 backdrop-blur-sm flex items-center justify-center font-bold text-indigo-400">
          VS
        </div>
      </div>

      <div className="flex items-center gap-4 flex-row-reverse md:flex-row">
        <div className="text-right md:text-left">
          <h2 className="text-xl font-bold">{labelB}</h2>
          <p className="text-sm text-purple-600 dark:text-purple-400 font-semibold">@{userB.user.login}</p>
        </div>
        <div className="relative h-16 w-16 rounded-full overflow-hidden border-2 border-purple-500/30">
          {avatarBUrl ? (
            <Image
              src={avatarBUrl}
              alt={labelB}
              fill
              sizes="64px"
              className="object-cover"
            />
          ) : (
            <AvatarFallback
              label={labelB}
              username={userB.user.login}
              className="absolute inset-0 h-full w-full text-sm"
            />
          )}
        </div>
      </div>
    </div>
  );
}