interface CounterAnimationOptions {
  from: number;
  to: number;
  duration: number;
  reducedMotion?: boolean;
  onUpdate: (value: number) => void;
}

const noop = () => {};

/**
 * Animates a number from `from` to `to`, calling `onUpdate` on every frame.
 * Skips straight to the target when there is nothing to animate over or the
 * user prefers reduced motion. Returns a function that stops the animation.
 */
export function startCounterAnimation({
  from,
  to,
  duration,
  reducedMotion = false,
  onUpdate,
}: CounterAnimationOptions): () => void {
  // There is no sensible number to show for NaN or Infinity, so fall back to 0.
  const target = Number.isFinite(to) ? to : 0;

  if (from === target) return noop;

  if (!Number.isFinite(to) || !(duration > 0) || reducedMotion) {
    onUpdate(target);
    return noop;
  }

  let startTime: number | null = null;
  let frame: number | null = null;

  const animate = (timestamp: number) => {
    startTime ??= timestamp;
    const progress = Math.min((timestamp - startTime) / duration, 1);

    if (progress >= 1) {
      frame = null;
      onUpdate(target);
      return;
    }

    // Ease out cubic
    const eased = 1 - Math.pow(1 - progress, 3);
    onUpdate(Math.round(from + (target - from) * eased));
    frame = requestAnimationFrame(animate);
  };

  frame = requestAnimationFrame(animate);

  return () => {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };
}
