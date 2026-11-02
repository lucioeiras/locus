import { assertTagRequestActive } from './tagCancellation';
import type { TagFailure } from './tagErrors';
import type { AIProvider } from './tagSettings';

export type CardReviewWait = {
  reason: 'pacing' | 'rate-limit';
  seconds: number;
};

/** A conservative pace, not an assumption about the user's project quota. */
export function createReviewRateLimit(
  provider: AIProvider | undefined,
  signal: AbortSignal,
  onWait?: (wait: CardReviewWait | null) => void
) {
  let interval = provider === 'gemini' ? 6000 : provider ? 2000 : 0;
  let lastStarted: number | undefined;
  const wait = async (ms: number, reason: CardReviewWait['reason']) => {
    assertTagRequestActive(signal);
    if (ms <= 0) return;
    const until = Date.now() + ms;
    try {
      await new Promise<void>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout>;
        const clean = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', abort);
        };
        const abort = () => {
          clean();
          const error = new Error('Card review cancelled');
          error.name = 'AbortError';
          reject(error);
        };
        const tick = () => {
          const remaining = until - Date.now();
          if (remaining <= 0) {
            clean();
            resolve();
            return;
          }
          onWait?.({ reason, seconds: Math.ceil(remaining / 1000) });
          if (signal.aborted) return;
          timer = setTimeout(tick, Math.min(1000, remaining));
        };
        signal.addEventListener('abort', abort, { once: true });
        tick();
      });
    } finally {
      onWait?.(null);
    }
    assertTagRequestActive(signal);
  };
  return {
    async beforeRequest() {
      await wait(lastStarted === undefined ? 0 : lastStarted + interval - Date.now(), 'pacing');
      assertTagRequestActive(signal);
      lastStarted = Date.now();
    },
    async retry(failure: TagFailure | undefined, attempt: number): Promise<boolean> {
      if (!provider || failure?.code !== 'limit' || failure.retryable === false || attempt >= 3)
        return false;
      // Respect provider hints, but leave very long or daily quotas for the user to resolve.
      const delay = Math.max(60_000 * 2 ** attempt, failure.retryAfterMs ?? 0);
      if (!Number.isFinite(delay) || delay > 300_000) return false;
      interval = Math.min(60_000, interval * 2);
      await wait(delay + Math.floor(Math.random() * 1000), 'rate-limit');
      return true;
    },
  };
}
