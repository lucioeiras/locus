export type MetadataErrorKind =
  'timeout' | 'cancelled' | 'network' | 'http' | 'invalid-response' | 'configuration';

export class MetadataRequestError extends Error {
  constructor(
    public kind: MetadataErrorKind,
    public status?: number
  ) {
    super(metadataErrorMessage({ kind, status }));
    this.name = 'MetadataRequestError';
  }
}

/** Safe UI text: never include the request URL, API key or response body. */
export function metadataErrorMessage(error: unknown): string {
  const value = error as Partial<MetadataRequestError> | null;
  if (value?.kind === 'cancelled') return 'The search was cancelled.';
  if (value?.kind === 'configuration')
    return 'Configure the catalog API key in Settings to search.';
  if (value?.kind === 'timeout') return 'The catalog took too long to respond. Please try again.';
  if (value?.kind === 'invalid-response')
    return 'The catalog returned an invalid response. Please try again.';
  if (value?.status === 401 || value?.status === 403)
    return 'The catalog API key is invalid or unauthorized. Check Settings.';
  if (value?.status === 429)
    return 'The catalog request limit was reached. Please try again later.';
  return 'Could not reach the catalog. Check your connection and try again.';
}

/** The deadline covers headers AND body. Race the abort too, including transports that ignore it. */
export async function fetchMetadata(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<Pick<Response, 'ok' | 'status' | 'url' | 'headers' | 'json' | 'text'>> {
  const { signal, timeoutMs = 8000, ...options } = init;
  const controller = new AbortController();
  let rejectAbort!: (error: MetadataRequestError) => void;
  const aborted = new Promise<never>((_resolve, reject) => {
    rejectAbort = reject;
  });
  // Header-only consumers may choose not to read a body.
  void aborted.catch(() => {});
  const stop = (kind: 'timeout' | 'cancelled') => {
    rejectAbort(new MetadataRequestError(kind));
    controller.abort();
  };
  const abortFromCaller = () => {
    stop('cancelled');
    cleanup();
  };
  const timer = setTimeout(
    () => {
      stop('timeout');
      cleanup();
    },
    Math.max(1, timeoutMs)
  );
  const cleanup = () => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromCaller);
  };
  if (signal?.aborted) {
    cleanup();
    throw new MetadataRequestError('cancelled');
  }
  signal?.addEventListener('abort', abortFromCaller, { once: true });
  try {
    const response = await Promise.race([
      fetch(url, { ...options, signal: controller.signal }),
      aborted,
    ]);
    if (!response.ok) throw new MetadataRequestError('http', response.status);
    const consume = async <T>(read: () => Promise<T>): Promise<T> => {
      try {
        return await Promise.race([read(), aborted]);
      } catch (error) {
        if (error instanceof MetadataRequestError) throw error;
        throw new MetadataRequestError(
          error instanceof SyntaxError ? 'invalid-response' : 'network'
        );
      } finally {
        cleanup();
      }
    };
    return {
      ok: response.ok,
      status: response.status,
      url: response.url,
      headers: response.headers,
      json: () => consume(() => response.json()),
      text: () => consume(() => response.text()),
    };
  } catch (error) {
    cleanup();
    if (error instanceof MetadataRequestError) throw error;
    throw new MetadataRequestError('network');
  }
}
