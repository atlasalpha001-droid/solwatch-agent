type Entry = {
  expiresAt: number;
  value: unknown;
};

const store = new Map<string, Entry>();

export function cacheGetFresh<T>(key: string): T | undefined {
  const entry = store.get(key);
  if (!entry || Date.now() > entry.expiresAt) return undefined;
  return entry.value as T;
}

/** Last saved value, including after the fresh window has passed. */
export function cacheGetStale<T>(key: string): T | undefined {
  const entry = store.get(key);
  if (!entry) return undefined;
  return entry.value as T;
}

export function cacheSet(key: string, value: unknown, ttlMs: number): void {
  store.set(key, { expiresAt: Date.now() + ttlMs, value });
}

/** Test helper. Marks a saved entry as past its fresh window. */
export function expireCacheKey(key: string): void {
  const entry = store.get(key);
  if (entry) entry.expiresAt = 0;
}
