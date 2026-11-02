import { createReviewRateLimit } from '@/lib/ai/reviewRateLimit';

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Math, 'random').mockReturnValue(0);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
it('spaces Gemini requests and reports the remaining wait', async () => {
  const onWait = jest.fn();
  const limiter = createReviewRateLimit('gemini', new AbortController().signal, onWait);
  await limiter.beforeRequest();
  const next = limiter.beforeRequest();
  expect(onWait).toHaveBeenLastCalledWith({ reason: 'pacing', seconds: 6 });
  await jest.advanceTimersByTimeAsync(6000);
  await next;
  expect(onWait).toHaveBeenLastCalledWith(null);
});
it('counts time spent generating toward the interval and leaves local processing unthrottled', async () => {
  const onWait = jest.fn();
  const limiter = createReviewRateLimit('gemini', new AbortController().signal, onWait);
  await limiter.beforeRequest();
  await jest.advanceTimersByTimeAsync(7000);
  await limiter.beforeRequest();
  const local = createReviewRateLimit(undefined, new AbortController().signal, onWait);
  await local.beforeRequest();
  await local.beforeRequest();
  expect(onWait).not.toHaveBeenCalled();
});
it('respects provider delays, increases subsequent pacing and bounds retries', async () => {
  const onWait = jest.fn();
  const limiter = createReviewRateLimit('gemini', new AbortController().signal, onWait);
  await limiter.beforeRequest();
  const retry = limiter.retry({ code: 'limit', retryAfterMs: 90000 }, 0);
  expect(onWait).toHaveBeenLastCalledWith({ reason: 'rate-limit', seconds: 90 });
  await jest.advanceTimersByTimeAsync(90000);
  expect(await retry).toBe(true);
  await limiter.beforeRequest();
  const next = limiter.beforeRequest();
  expect(onWait).toHaveBeenLastCalledWith({ reason: 'pacing', seconds: 12 });
  await jest.advanceTimersByTimeAsync(12000);
  await next;
  expect(await limiter.retry({ code: 'limit' }, 3)).toBe(false);
  expect(await limiter.retry({ code: 'limit', retryAfterMs: 3600000 }, 0)).toBe(false);
});
it.each(['billing', 'credentials', 'network'] as const)(
  'does not retry %s failures',
  async (code) => {
    const limiter = createReviewRateLimit('gemini', new AbortController().signal);
    expect(await limiter.retry({ code }, 0)).toBe(false);
    expect(await limiter.retry({ code: 'limit', retryable: false }, 0)).toBe(false);
  }
);
it('cancels a quota wait immediately and clears the countdown', async () => {
  const controller = new AbortController();
  const onWait = jest.fn();
  const limiter = createReviewRateLimit('gemini', controller.signal, onWait);
  const retry = limiter.retry({ code: 'limit' }, 0);
  const rejected = expect(retry).rejects.toMatchObject({ name: 'AbortError' });
  controller.abort();
  await rejected;
  expect(onWait).toHaveBeenLastCalledWith(null);
  expect(jest.getTimerCount()).toBe(0);
});
