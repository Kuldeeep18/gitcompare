import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard, legacyCopyText } from './clipboard';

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
describe('legacyCopyText', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns false when document is unavailable', () => {
    vi.stubGlobal('document', undefined);

    expect(legacyCopyText('test')).toBe(false);
  });

  it('returns false when document.body is unavailable', () => {
    vi.stubGlobal('document', { body: null });

    expect(legacyCopyText('https://example.com')).toBe(false);
  });

  it('copies text using the legacy fallback and removes the textarea', () => {
    const textarea = {
      value: '',
      style: {
        position: '',
        opacity: '',
      },
      setAttribute: vi.fn(),
      select: vi.fn(),
      remove: vi.fn(),
    };

    const mockDocument = {
      body: {
        appendChild: vi.fn(),
      },
      createElement: vi.fn(() => textarea),
      execCommand: vi.fn(() => true),
    };

    vi.stubGlobal('document', mockDocument);

    const text = '[https://example.com](https://example.com)';
    expect(legacyCopyText(text)).toBe(true);
    expect(mockDocument.createElement).toHaveBeenCalledWith('textarea');
    expect(textarea.value).toBe(text);
    expect(textarea.setAttribute).toHaveBeenCalledWith('readonly', '');
    expect(textarea.select).toHaveBeenCalledOnce();
    expect(mockDocument.body.appendChild).toHaveBeenCalledWith(textarea);
    expect(mockDocument.execCommand).toHaveBeenCalledWith('copy');
    expect(textarea.remove).toHaveBeenCalledOnce();
  });

  it('returns false and removes the textarea when copying throws', () => {
    const textarea = {
      value: '',
      style: {
        position: '',
        opacity: '',
      },
      setAttribute: vi.fn(),
      select: vi.fn(),
      remove: vi.fn(),
    };

    const mockDocument = {
      body: {
        appendChild: vi.fn(),
      },
      createElement: vi.fn(() => textarea),
      execCommand: vi.fn(() => {
        throw new Error('copy failed');
      }),
    };

    vi.stubGlobal('document', mockDocument);

    expect(legacyCopyText('https://example.com')).toBe(false);
    expect(textarea.remove).toHaveBeenCalledOnce();
  });
});
