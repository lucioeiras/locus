import { classifyProviderFailure } from '@/lib/ai/tagErrors';

it('extracts a numeric Gemini retry hint without exposing quota details', () => {
  const failure = classifyProviderFailure(
    429,
    {
      error: {
        status: 'RESOURCE_EXHAUSTED',
        message: 'Private content',
        details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '72.5s' }],
      },
    },
    '30'
  );
  expect(failure.diagnostic).toEqual({
    code: 'limit',
    httpStatus: 429,
    providerCode: 'resource_exhausted',
    retryable: true,
    retryAfterMs: 72500,
  });
  expect(JSON.stringify(failure)).not.toContain('Private content');
});
it('accepts Retry-After HTTP dates and ignores invalid delay values', () => {
  const future = new Date(Date.now() + 90000).toUTCString();
  expect(classifyProviderFailure(429, {}, future).diagnostic.retryAfterMs).toBeGreaterThan(88000);
  expect(classifyProviderFailure(429, {}, 'invalid').diagnostic.retryAfterMs).toBeUndefined();
});
it.each([
  { message: 'Quota exceeded for requests, limit: 0' },
  {
    details: [
      {
        '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
        violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel' }],
      },
    ],
  },
  { code: 'organization_usage_limit_exceeded' },
])('does not retry exhausted daily, zero or spending quotas', (error) => {
  expect(classifyProviderFailure(429, { error }).diagnostic).toMatchObject({
    code: 'limit',
    retryable: false,
  });
});
it('does not mistake billing errors for retryable request limits', () => {
  expect(
    classifyProviderFailure(429, { error: { code: 'insufficient_quota' } }).diagnostic
  ).toMatchObject({ code: 'billing' });
});
