export type TagFailureCode =
  | 'credentials'
  | 'permission'
  | 'billing'
  | 'limit'
  | 'model'
  | 'request'
  | 'network'
  | 'timeout'
  | 'unavailable'
  | 'response'
  | 'truncated'
  | 'refused'
  | 'image'
  | 'key-storage'
  | 'settings'
  | 'local-model'
  | 'no-tags'
  | 'storage'
  | 'unknown';
export type TagFailure = {
  code: TagFailureCode;
  httpStatus?: number;
  providerCode?: string;
  parameter?: string;
  retryAfterMs?: number;
  retryable?: boolean;
};
export class TagProviderError extends Error {
  readonly diagnostic: TagFailure;
  constructor(
    public readonly code: TagFailureCode,
    details: Omit<TagFailure, 'code'> = {}
  ) {
    super(code);
    this.diagnostic = { code, ...details };
  }
}

const knownCodes = new Set([
  'invalid_api_key',
  'api_key_invalid',
  'authentication_error',
  'unauthenticated',
  'permission_error',
  'permission_denied',
  'insufficient_quota',
  'credit_balance_exhausted',
  'billing_hard_limit_reached',
  'organization_spend_limit_exceeded',
  'project_spend_limit_exceeded',
  'organization_usage_limit_exceeded',
  'rate_limit_error',
  'rate_limit_exceeded',
  'slow_down',
  'resource_exhausted',
  'model_not_found',
  'not_found_error',
  'not_found',
  'invalid_request_error',
  'invalid_argument',
  'failed_precondition',
  'overloaded_error',
  'server_is_overloaded',
  'service_unavailable_error',
  'api_error',
  'server_error',
  'internal',
  'unavailable',
  'timeout_error',
  'request_too_large',
]);
const knownParameters = [
  'model',
  'max_tokens',
  'max_output_tokens',
  'maxOutputTokens',
  'thinking',
  'reasoning',
  'temperature',
  'response_format',
  'generationConfig',
];

/** Inspect upstream text only to classify it. Never return raw messages, bodies, keys or prompts. */
export function classifyProviderFailure(
  status: number,
  body: unknown,
  retryAfter?: string | null
): TagProviderError {
  const root = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const error =
    root.error && typeof root.error === 'object' ? (root.error as Record<string, unknown>) : {};
  const reasons = Array.isArray(error.details)
    ? error.details.map((entry) => (entry && typeof entry === 'object' ? entry.reason : undefined))
    : [];
  const codes = [error.code, error.type, error.status, ...reasons]
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.toLowerCase())
    .filter((value) => knownCodes.has(value));
  const message =
    typeof error.message === 'string' ? error.message.slice(0, 8000).toLowerCase() : '';
  const has = (...values: string[]) => values.some((value) => codes.includes(value));
  let code: TagFailureCode;
  if (
    status === 401 ||
    has('invalid_api_key', 'api_key_invalid', 'authentication_error', 'unauthenticated') ||
    /api.?key.*(?:invalid|not valid|incorrect|expired|revoked)/.test(message)
  )
    code = 'credentials';
  else if (has('organization_usage_limit_exceeded')) code = 'limit';
  else if (
    status === 402 ||
    has(
      'insufficient_quota',
      'credit_balance_exhausted',
      'billing_hard_limit_reached',
      'organization_spend_limit_exceeded',
      'project_spend_limit_exceeded'
    ) ||
    /credit balance|billing.*(?:disabled|inactive|not enabled|required)|(?:enable|activate).*billing|insufficient.*credits/.test(
      message
    )
  )
    code = 'billing';
  else if (status === 403) code = 'permission';
  else if (status === 429) code = 'limit';
  else if (status === 408 || status === 504 || has('timeout_error')) code = 'timeout';
  else if (status === 413) code = 'image';
  else if (status >= 500) code = 'unavailable';
  else if (
    status === 404 ||
    has('model_not_found', 'not_found_error', 'not_found') ||
    /model.*(?:not found|does not exist|not supported|not available)|(?:does not support|unsupported).*(?:image|vision)/.test(
      message
    )
  )
    code = 'model';
  else code = 'request';
  const parameter =
    knownParameters.find((value) => error.param === value) ??
    knownParameters.find((value) => value !== 'model' && message.includes(value.toLowerCase()));
  const retry = code === 'limit' ? rateLimitDetails(error, message, retryAfter) : {};
  return new TagProviderError(code, {
    httpStatus: status,
    ...(codes[0] ? { providerCode: codes[0] } : {}),
    ...(parameter ? { parameter } : {}),
    ...retry,
  });
}

/** Only numeric delays and a retry decision leave this boundary, never quota identifiers. */
function rateLimitDetails(
  error: Record<string, unknown>,
  message: string,
  retryAfter?: string | null
): Pick<TagFailure, 'retryAfterMs' | 'retryable'> {
  const delays: number[] = [];
  if (retryAfter?.trim()) {
    const seconds = Number(retryAfter);
    const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(delay) && delay > 0) delays.push(delay);
  }
  let permanent =
    [error.code, error.type, error.status].some(
      (value) =>
        typeof value === 'string' && value.toLowerCase() === 'organization_usage_limit_exceeded'
    ) || /per[ _-]?day|per[ _-]?month|daily|monthly|spend.?limit|limit:\s*0\b/.test(message);
  if (Array.isArray(error.details)) {
    for (const entry of error.details) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry['@type'] === 'type.googleapis.com/google.rpc.RetryInfo') {
        const match =
          typeof entry.retryDelay === 'string' && /^(\d+(?:\.\d+)?)s$/.exec(entry.retryDelay);
        if (match) delays.push(Number(match[1]) * 1000);
      }
      if (
        entry['@type'] === 'type.googleapis.com/google.rpc.QuotaFailure' &&
        Array.isArray(entry.violations)
      ) {
        for (const violation of entry.violations) {
          if (!violation || typeof violation !== 'object') continue;
          const id = [violation.quotaId, violation.quotaMetric]
            .filter((value) => typeof value === 'string')
            .join(' ');
          if (
            /per[ _-]?day|per[ _-]?month|daily|monthly/i.test(id) ||
            String(violation.quotaValue) === '0'
          )
            permanent = true;
        }
      }
    }
  }
  const delay = Math.max(0, ...delays.filter(Number.isFinite));
  return { retryable: !permanent, ...(delay > 0 ? { retryAfterMs: delay } : {}) };
}

export const TAG_FAILURE_MESSAGES: Record<TagFailureCode, string> = {
  credentials: 'The API key was rejected or is missing. Replace it in AI settings.',
  permission:
    'The API key does not have access to this model or service. Check the project permissions and region in your provider account.',
  billing:
    'The provider reported a billing or credit limit. Check API credits and billing in your provider account.',
  limit:
    'The provider quota or request limit was reached. Check your quota and wait before trying again.',
  model:
    'The selected model was not found or does not support this content. Select another text and image model.',
  request:
    'The provider rejected the request format or a parameter. Try another model; if this persists, the app integration may need updating.',
  network: 'Could not connect to the AI provider. Check your internet connection and try again.',
  timeout: 'The AI request exceeded its time limit. Try again or select a faster model.',
  unavailable: 'The AI provider is temporarily unavailable. Try again later.',
  response: 'The AI returned an invalid tag response. Try again or select another model.',
  truncated:
    'The model stopped before finishing the tags because it reached its output limit. Select another model or try again.',
  refused: 'The provider declined to analyze this card. Its existing tags were kept.',
  image:
    'An image could not be read, prepared or accepted by the provider. Check the original image and access to its file.',
  'key-storage':
    'The saved API key could not be read securely. Unlock the device or replace the key in AI settings.',
  settings:
    'The AI settings could not be read. Reopen Settings and check the selected mode, provider and model.',
  'local-model':
    'The local model could not load or complete the analysis. Check its download or restart the app.',
  'no-tags': 'The AI returned no usable tags for this card. Its existing tags were kept.',
  storage:
    'The card could not be saved. Check write access and available space in the library folder.',
  unknown:
    'The review failed for an unidentified reason. Existing tags were kept. Try again and check your AI settings.',
};
