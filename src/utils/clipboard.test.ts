import { describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard } from './clipboard';

describe('copyTextToClipboard', () => {
  it('copies with the Clipboard API and invokes the success callback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const onSuccess = vi.fn();

    const copied = await copyTextToClipboard(
      'https://example.com/compare?user1=alice&user2=bob',
      { clipboard: { writeText } },
      { onSuccess },
    );

    expect(copied).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://example.com/compare?user1=alice&user2=bob');
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('uses the legacy fallback when the Clipboard API rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('permission denied'));
    const legacyCopy = vi.fn().mockReturnValue(true);

    const copied = await copyTextToClipboard(
      'https://example.com/compare',
      { clipboard: { writeText }, legacyCopy },
    );

    expect(copied).toBe(true);
    expect(legacyCopy).toHaveBeenCalledWith('https://example.com/compare');
  });

  it('uses the legacy fallback when the Clipboard API is unavailable', async () => {
    const legacyCopy = vi.fn().mockReturnValue(true);

    const copied = await copyTextToClipboard(
      'https://example.com/compare',
      { legacyCopy },
    );

    expect(copied).toBe(true);
    expect(legacyCopy).toHaveBeenCalledWith('https://example.com/compare');
  });

  it('reports failure when the Clipboard API rejects and the fallback returns false', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('permission denied'));
    const legacyCopy = vi.fn().mockReturnValue(false);
    const onSuccess = vi.fn();
    const onFailure = vi.fn();

    const copied = await copyTextToClipboard(
      'https://example.com/compare',
      { clipboard: { writeText }, legacyCopy },
      { onSuccess, onFailure },
    );

    expect(copied).toBe(false);
    expect(onFailure).toHaveBeenCalledOnce();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('reports failure when both copy methods fail', async () => {
    const onSuccess = vi.fn();
    const onFailure = vi.fn();

    const copied = await copyTextToClipboard(
      'https://example.com/compare',
      { legacyCopy: () => false },
      { onSuccess, onFailure },
    );

    expect(copied).toBe(false);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it('reports failure when the legacy fallback throws', async () => {
    const legacyCopy = vi.fn().mockImplementation(() => {
      throw new Error('copy failed');
    });
    const onSuccess = vi.fn();
    const onFailure = vi.fn();

    const copied = await copyTextToClipboard(
      'https://example.com/compare',
      { legacyCopy },
      { onSuccess, onFailure },
    );

    expect(copied).toBe(false);
    expect(legacyCopy).toHaveBeenCalledOnce();
    expect(onFailure).toHaveBeenCalledOnce();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
