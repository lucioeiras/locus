/** React Native's AbortSignal polyfill does not implement throwIfAborted. */
export function assertTagRequestActive(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error('Tag generation cancelled');
    error.name = 'AbortError';
    throw error;
  }
}
