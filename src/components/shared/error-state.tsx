'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { formatCountdown, parseRateLimitReset } from '@/utils/rate-limit';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

/** Counts down to `resetAt` (epoch milliseconds), then says that it is time to retry. */
function RateLimitCountdown({ resetAt }: { resetAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  const hasReset = now >= resetAt;

  useEffect(() => {
    if (hasReset) return;
    // Read the clock on every tick: browsers slow timers down in background tabs,
    // so subtracting one second per tick would fall behind.
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [hasReset]);

  const resetTime = new Date(resetAt).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <div className="text-sm text-center mb-6">
      {!hasReset && (
        <p role="timer" aria-live="off" className="text-muted-foreground">
          Resets in{' '}
          <span className="font-mono font-semibold tabular-nums text-foreground">
            {formatCountdown(resetAt - now)}
          </span>
        </p>
      )}
      {/* This text changes once, at the reset, so screen readers are not interrupted every second. */}
      <p role="status" className={hasReset ? 'font-medium text-foreground' : 'sr-only'}>
        {hasReset
          ? 'The rate limit has reset. You can try again now.'
          : `The rate limit resets at ${resetTime}.`}
      </p>
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }: ErrorStateProps) {
  const resetAt = parseRateLimitReset(message);

  return (
    <div className="flex flex-col items-center justify-center py-16 px-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10 mb-6">
        <AlertCircle className="h-8 w-8 text-red-400" />
      </div>
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      {resetAt === null ? (
        <p className="text-sm text-muted-foreground text-center max-w-md mb-6">{message}</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground text-center max-w-md mb-2">
            The GitHub API rate limit was reached.
          </p>
          <RateLimitCountdown key={resetAt} resetAt={resetAt} />
        </>
      )}
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-2 text-sm font-medium text-white transition-all hover:shadow-lg hover:shadow-indigo-500/25 hover:-translate-y-0.5 active:translate-y-0"
        >
          <RefreshCw className="h-4 w-4" />
          Try Again
        </button>
      )}
    </div>
  );
}
