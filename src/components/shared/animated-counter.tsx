'use client';

import { useEffect, useState } from 'react';
import { startCounterAnimation } from '@/utils/counter-animation';

interface AnimatedCounterProps {
  value: number;
  duration?: number;
  format?: (value: number) => string;
  className?: string;
}

export function AnimatedCounter({
  value,
  duration = 2000,
  format,
  className = '',
}: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    return startCounterAnimation({
      from: displayValue,
      to: value,
      duration,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      onUpdate: setDisplayValue,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  return (
    <span className={className}>
      {format ? format(displayValue) : displayValue.toLocaleString()}
    </span>
  );
}
