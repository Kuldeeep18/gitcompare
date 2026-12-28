import Image from 'next/image';
import { MapPin, Briefcase, Calendar, ExternalLink, Globe } from 'lucide-react';
import { normalizeBlogUrl } from '@/lib/profile-url';
import { safeExternalUrl } from '@/lib/repo-analytics';
import { UserProfile } from '@/types/comparison';
import { formatAccountAge, formatDate } from '@/utils/format';

interface ProfileCardProps {
  profile: UserProfile;
  position: 'left' | 'right';
}

export function ProfileCard({ profile, position }: ProfileCardProps) {
  const { user, stats } = profile;
  const bio = user.bio?.trim();
  const profileUrl = safeExternalUrl(user.html_url);
  const blogUrl = normalizeBlogUrl(user.blog);
  const accountAge = formatAccountAge(user.created_at);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border dark:border-white/10 bg-card/40 backdrop-blur-md p-6 transition-all duration-300 hover:border-slate-300 dark:hover:border-white/20">
      {/* Dynamic background glow */}
      <div className={`absolute -top-10 ${position === 'left' ? '-left-10' : '-right-10'} -z-10 h-32 w-32 rounded-full bg-indigo-500/10 blur-xl`} />

      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 mb-6">
        <div className="relative h-20 w-20 rounded-full overflow-hidden border-2 border-indigo-500/30">
          <Image
            src={user.avatar_url}
            alt={user.name || user.login}
            fill
            className="object-cover"
            priority
          />
        </div>
        <div className="text-center sm:text-left flex-1 min-w-0">
          <h2 className="text-xl font-bold truncate">{user.name || user.login}</h2>
          <p className="text-sm text-indigo-400 font-semibold mb-2">
            {profileUrl ? (
            <a href={profileUrl} target="_blank" rel="noopener noreferrer"
               className="inline-flex items-center gap-1 hover:underline">
              @{user.login}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ) : (
            <>@{user.login}</>
          )}</p>
          <p
            className="line-clamp-3 text-sm leading-relaxed text-muted-foreground wrap-anywhere md:min-h-[3lh]"
            title={bio || undefined}
          >
            {bio || 'No bio provided'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 border-t border-b border-border/60 dark:border-white/5 py-4 mb-6">
        <div className="text-center">
          <p className="text-lg font-bold text-foreground">{user.followers}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Followers</p>
        </div>
        <div className="text-center">
          <p className="text-lg font-bold text-foreground">{user.public_repos}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Repos</p>
        </div>
        <div className="text-center">
          <p className="text-lg font-bold text-foreground">{stats.totalStars}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Total Stars</p>
        </div>
      </div>

      <div className="space-y-3">
        {user.location && (
          <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4 shrink-0 text-indigo-400" />
            <span className="truncate">{user.location}</span>
          </div>
        )}
        {user.company && (
          <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <Briefcase className="h-4 w-4 shrink-0 text-indigo-400" />
            <span className="truncate">{user.company}</span>
          </div>
        )}
        {blogUrl && (
          <div className="flex min-w-0 items-center gap-2">
            <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
            <a href={blogUrl} target="_blank" rel="noopener noreferrer"
               className="truncate hover:underline">
              {user.blog?.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '')}
            </a>
          </div>
        )}
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <Calendar className="h-4 w-4 shrink-0 text-indigo-400" />
          <span>Joined {formatDate(user.created_at)}
          {accountAge !== 'Unknown' && ` (${accountAge})`}</span>
        </div>
      </div>
    </div>
  );
}
