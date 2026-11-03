/** Preserve input order and isolate failures while bounding native I/O in flight. */
export async function mapSettledLimited<T, R>(
  values: readonly T[],
  work: (value: T, index: number) => Promise<R>,
  concurrency = 8
): Promise<PromiseSettledResult<R>[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('Invalid concurrency');
  const results: PromiseSettledResult<R>[] = new Array(values.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < values.length) {
      const index = cursor++;
      try {
        results[index] = { status: 'fulfilled', value: await work(values[index], index) };
      } catch (reason) {
        results[index] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, values.length) }, worker));
  return results;
}

export async function mapLimited<T, R>(
  values: readonly T[],
  work: (value: T) => Promise<R>
): Promise<R[]> {
  const results = await mapSettledLimited(values, work);
  return results.map((result) => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
  });
}
