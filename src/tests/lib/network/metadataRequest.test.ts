import { fetchMetadata, MetadataRequestError } from '@/lib/network/metadataRequest';
const originalFetch = globalThis.fetch;
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.useRealTimers();
});

it('times out even when the transport ignores AbortSignal', async () => {
  globalThis.fetch = jest.fn().mockReturnValue(new Promise(() => {}));
  const request = fetchMetadata('https://example.test?key=private', { timeoutMs: 20 });
  const check = expect(request).rejects.toMatchObject({ kind: 'timeout' });
  jest.advanceTimersByTime(20);
  await check;
  const signal = jest.mocked(globalThis.fetch).mock.calls[0][1]!.signal!;
  expect(signal.aborted).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

it('includes body reading in the deadline', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => new Promise(() => {}) });
  const response = await fetchMetadata('https://example.test', { timeoutMs: 20 });
  const check = expect(response.json()).rejects.toMatchObject({ kind: 'timeout' });
  jest.advanceTimersByTime(20);
  await check;
});

it('cancels at the caller request and permits a new request', async () => {
  globalThis.fetch = jest
    .fn()
    .mockReturnValueOnce(new Promise(() => {}))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [] }) });
  const controller = new AbortController();
  const check = expect(
    fetchMetadata('https://example.test', { signal: controller.signal })
  ).rejects.toMatchObject({ kind: 'cancelled' });
  controller.abort();
  await check;
  const response = await fetchMetadata('https://example.test');
  await expect(response.json()).resolves.toEqual({ results: [] });
  expect(jest.getTimerCount()).toBe(0);
});

it.each([401, 429, 503])(
  'classifies HTTP %i without exposing the URL or response',
  async (status) => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false, status });
    try {
      await fetchMetadata('https://example.test?key=private');
      throw new Error('expected failure');
    } catch (error) {
      expect(error).toBeInstanceOf(MetadataRequestError);
      expect(error).toMatchObject({ kind: 'http', status });
      expect((error as Error).message).not.toContain('private');
    }
    expect(jest.getTimerCount()).toBe(0);
  }
);

it('classifies invalid JSON and releases the timer', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => {
      throw new SyntaxError('private body');
    },
  });
  const response = await fetchMetadata('https://example.test');
  await expect(response.json()).rejects.toMatchObject({ kind: 'invalid-response' });
  expect(jest.getTimerCount()).toBe(0);
});
