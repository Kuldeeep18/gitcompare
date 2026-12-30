import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startCounterAnimation } from './counter-animation';

describe('startCounterAnimation', () => {
  let frames: Map<number, FrameRequestCallback>;

  const runFrame = (timestamp: number) => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach((callback) => callback(timestamp));
  };

  beforeEach(() => {
    let nextId = 1;
    frames = new Map();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(nextId, callback);
      return nextId++;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn((id: number) => frames.delete(id)));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([0, -100, Number.NaN])('shows the target immediately when duration is %s', (duration) => {
    const onUpdate = vi.fn();
    startCounterAnimation({ from: 0, to: 1250, duration, onUpdate });

    expect(onUpdate.mock.calls).toEqual([[1250]]);
    expect(frames.size).toBe(0);
  });

  it('shows the target immediately when reduced motion is preferred', () => {
    const onUpdate = vi.fn();
    startCounterAnimation({ from: 0, to: 1250, duration: 2000, reducedMotion: true, onUpdate });

    expect(onUpdate.mock.calls).toEqual([[1250]]);
    expect(frames.size).toBe(0);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])('falls back to 0 when the target is %s', (to) => {
    const onUpdate = vi.fn();
    startCounterAnimation({ from: 50, to, duration: 2000, onUpdate });

    expect(onUpdate.mock.calls).toEqual([[0]]);
    expect(frames.size).toBe(0);
  });

  it('eases towards the target and stops once it is reached', () => {
    const onUpdate = vi.fn();
    startCounterAnimation({ from: 0, to: 1000, duration: 2000, onUpdate });

    runFrame(500);
    runFrame(1500);
    runFrame(2500);

    expect(onUpdate.mock.calls).toEqual([[0], [875], [1000]]);
    expect(frames.size).toBe(0);
  });

  it('animates from the current value when the target changes', () => {
    const onUpdate = vi.fn();
    startCounterAnimation({ from: 1000, to: 200, duration: 1000, onUpdate });

    runFrame(0);
    runFrame(500);
    runFrame(1000);

    expect(onUpdate.mock.calls).toEqual([[1000], [300], [200]]);
  });

  it('does nothing when the value has not changed', () => {
    const onUpdate = vi.fn();
    startCounterAnimation({ from: 100, to: 100, duration: 2000, onUpdate });

    expect(onUpdate).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it('cancels the pending frame once on cleanup', () => {
    const onUpdate = vi.fn();
    const stop = startCounterAnimation({ from: 0, to: 1000, duration: 2000, onUpdate });

    runFrame(0);
    stop();
    stop();
    runFrame(1000);

    expect(cancelAnimationFrame).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls).toEqual([[0]]);
  });

  it('has nothing to cancel after the animation finishes', () => {
    const stop = startCounterAnimation({ from: 0, to: 10, duration: 100, onUpdate: vi.fn() });

    runFrame(0);
    runFrame(100);
    stop();

    expect(cancelAnimationFrame).not.toHaveBeenCalled();
  });
});
