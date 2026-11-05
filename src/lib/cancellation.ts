/** Compatible with React Native's AbortSignal polyfill. */
export function assertRequestActive(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error('Cancelled');
    error.name = 'AbortError';
    throw error;
  }
}
