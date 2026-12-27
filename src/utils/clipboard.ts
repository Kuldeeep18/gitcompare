export interface ClipboardCopyDependencies {
  clipboard?: {
    writeText: (text: string) => Promise<void>;
  };
  legacyCopy?: (text: string) => boolean | Promise<boolean>;
}

export interface ClipboardCopyCallbacks {
  onSuccess?: () => void;
  onFailure?: () => void;
}

export async function copyTextToClipboard(
  text: string,
  dependencies: ClipboardCopyDependencies,
  callbacks: ClipboardCopyCallbacks = {},
): Promise<boolean> {
  try {
    if (dependencies.clipboard) {
      await dependencies.clipboard.writeText(text);
      callbacks.onSuccess?.();
      return true;
    }
  } catch {
    // Fall back to the legacy copy method when the Clipboard API is unavailable
    // or rejects the request.
  }

  try {
    if (dependencies.legacyCopy && (await dependencies.legacyCopy(text))) {
      callbacks.onSuccess?.();
      return true;
    }
  } catch {
    // Report failure below when neither copy method succeeds.
  }

  callbacks.onFailure?.();
  return false;
}
