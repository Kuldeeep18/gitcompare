import { getAvatarInitials } from '@/lib/avatar-url';

interface AvatarFallbackProps {
  label?: string | null;
  username?: string | null;
  className?: string;
}

export function AvatarFallback({
  label,
  username,
  className = '',
}: AvatarFallbackProps) {
  const resolvedLabel = label?.trim() || username?.trim() || 'Avatar';
  return (
    <span
      role="img"
      aria-label={resolvedLabel}
      className={`inline-flex items-center justify-center bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-bold ${className}`}
    >
      {getAvatarInitials(label, username)}
    </span>
  );
}
