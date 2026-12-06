/** Coalesce overlapping refreshes, keeping one trailing read for changes during a load. */
export function createReloadCoordinator<T>() {
  const pending = new Map<string, { promise: Promise<T>; next?: () => Promise<T> }>();
  return (key: string, read: () => Promise<T>): Promise<T> => {
    const existing = pending.get(key);
    if (existing) {
      existing.next = read;
      return existing.promise;
    }
    const entry: { promise: Promise<T>; next?: () => Promise<T> } = {
      promise: Promise.resolve(undefined as T),
      next: read as (() => Promise<T>) | undefined,
    };
    entry.promise = Promise.resolve().then(async () => {
      let result!: T;
      try {
        while (entry.next) {
          const next = entry.next;
          entry.next = undefined;
          try {
            result = await next();
          } catch (error) {
            if (!entry.next) throw error;
          }
        }
        return result;
      } finally {
        if (pending.get(key) === entry) pending.delete(key);
      }
    });
    pending.set(key, entry);
    return entry.promise;
  };
}
