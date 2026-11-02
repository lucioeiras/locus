import { requestProviderTags } from '@/lib/ai/tagProviders';
import type { AIProvider } from '@/lib/ai/tagSettings';

const mockFetch = jest.fn();
const originalFetch = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = mockFetch;
  mockFetch.mockReset();
});
afterAll(() => {
  globalThis.fetch = originalFetch;
});

const params = (provider: AIProvider) => ({
  provider,
  model: 'test-vision-model',
  apiKey: 'test-only-credential',
  prompt: 'Test prompt',
  images: [{ data: 'test-image-bytes', mimeType: 'image/jpeg' as const }],
  signal: new AbortController().signal,
});
it.each(['openai', 'claude', 'gemini'] as const)(
  'sends authenticated text and image inputs to %s',
  async (provider) => {
    const text = JSON.stringify({ tags: ['gardening'] });
    const data =
      provider === 'openai'
        ? { output: [{ content: [{ type: 'output_text', text }] }] }
        : provider === 'claude'
          ? { content: [{ type: 'text', text }] }
          : { candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] };
    mockFetch.mockResolvedValue({ ok: true, json: async () => data });
    expect(await requestProviderTags(params(provider))).toEqual({ tags: ['gardening'] });
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).not.toContain('test-only-credential');
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(options.body).toContain('Test prompt');
    expect(options.body).toContain('test-image-bytes');
    const body = JSON.parse(options.body);
    if (provider === 'openai') {
      expect(options.headers.Authorization).toBe('Bearer test-only-credential');
      expect(body.input[0].content[1].type).toBe('input_image');
    } else if (provider === 'claude') {
      expect(options.headers['x-api-key']).toBe('test-only-credential');
      expect(body.messages[0].content[0].source.media_type).toBe('image/jpeg');
    } else {
      expect(options.headers['x-goog-api-key']).toBe('test-only-credential');
      expect(body.contents[0].parts[1].inlineData.mimeType).toBe('image/jpeg');
    }
  }
);
it.each([
  [401, 'credentials'],
  [403, 'permission'],
  [429, 'limit'],
  [404, 'model'],
  [400, 'request'],
  [503, 'unavailable'],
])('maps HTTP %s to a safe error', async (status, code) => {
  mockFetch.mockResolvedValue({ ok: false, status, json: jest.fn() });
  await expect(requestProviderTags(params('openai'))).rejects.toMatchObject({ code });
});
it('rejects malformed JSON and incomplete model output', async () => {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ content: [{ type: 'text', text: 'not JSON' }] }),
  });
  await expect(requestProviderTags(params('claude'))).rejects.toMatchObject({ code: 'response' });
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ status: 'incomplete', output: [] }),
  });
  await expect(requestProviderTags(params('openai'))).rejects.toMatchObject({ code: 'truncated' });
});

it('distinguishes credit exhaustion from a temporary request limit without exposing upstream text', async () => {
  mockFetch.mockResolvedValue({
    ok: false,
    status: 429,
    json: async () => ({
      error: {
        code: 'insufficient_quota',
        message: 'test-only-credential Test prompt private card text',
      },
    }),
  });
  try {
    await requestProviderTags(params('openai'));
    throw new Error('Expected failure');
  } catch (error) {
    expect(error).toMatchObject({
      code: 'billing',
      diagnostic: { code: 'billing', httpStatus: 429, providerCode: 'insufficient_quota' },
    });
    const safe = JSON.stringify(error);
    expect(safe).not.toContain('test-only-credential');
    expect(safe).not.toContain('private card text');
    expect(safe).not.toContain('Test prompt');
  }
});
it('retains only known error codes and parameter names', async () => {
  mockFetch.mockResolvedValue({
    ok: false,
    status: 400,
    json: async () => ({
      error: { code: 'invalid_request_error', param: 'max_tokens', message: 'private payload' },
    }),
  });
  await expect(requestProviderTags(params('claude'))).rejects.toMatchObject({
    code: 'request',
    diagnostic: { httpStatus: 400, providerCode: 'invalid_request_error', parameter: 'max_tokens' },
  });
  mockFetch.mockResolvedValue({
    ok: false,
    status: 400,
    json: async () => ({
      error: {
        code: 'test-only-credential',
        param: 'test-only-credential',
        message: 'private payload',
      },
    }),
  });
  try {
    await requestProviderTags(params('claude'));
    throw new Error('Expected failure');
  } catch (error) {
    expect(error).toMatchObject({ diagnostic: { code: 'request', httpStatus: 400 } });
    expect(JSON.stringify(error)).not.toContain('test-only-credential');
  }
});
it('reports a connection failure separately from provider errors', async () => {
  mockFetch.mockRejectedValue(new TypeError('Network request failed'));
  await expect(requestProviderTags(params('gemini'))).rejects.toMatchObject({ code: 'network' });
});
it('passes Retry-After from the HTTP response into safe retry metadata', async () => {
  mockFetch.mockResolvedValue({
    ok: false,
    status: 429,
    headers: { get: (name: string) => (name === 'retry-after' ? '85' : null) },
    json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED' } }),
  });
  await expect(requestProviderTags(params('gemini'))).rejects.toMatchObject({
    diagnostic: { code: 'limit', retryAfterMs: 85000, retryable: true },
  });
});
it.each(['openai', 'claude', 'gemini'] as const)(
  'reports incomplete %s output as an output-limit failure',
  async (provider) => {
    const result =
      provider === 'openai'
        ? { status: 'incomplete' }
        : provider === 'claude'
          ? { stop_reason: 'max_tokens' }
          : { candidates: [{ finishReason: 'MAX_TOKENS' }] };
    mockFetch.mockResolvedValue({ ok: true, json: async () => result });
    await expect(requestProviderTags(params(provider))).rejects.toMatchObject({
      code: 'truncated',
    });
  }
);
