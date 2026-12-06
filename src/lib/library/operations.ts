/** Serialize work for one library without blocking unrelated libraries. */
const pending = new Map<string, Promise<unknown>>();

export function coordinateLibraryOperation<T>(key: string, work: () => Promise<T>): Promise<T> {
  const operation = (pending.get(key) ?? Promise.resolve()).then(work);
  // A rejected operation must not poison the next operation or leak a rejection.
  const tail = operation.then(
    () => undefined,
    () => undefined
  );
  pending.set(key, tail);
  void tail.then(() => {
    if (pending.get(key) === tail) pending.delete(key);
  });
  return operation;
}
