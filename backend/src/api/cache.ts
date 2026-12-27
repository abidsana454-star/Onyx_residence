type Entry = { value: unknown; expires: number };

/**
 * Small in-process cache: TTL, size limit (oldest dropped), de-duplicated concurrent loads and
 * prefix invalidation. A load that was running while an invalidation happened is NOT stored,
 * so stale data can never overwrite fresh data.
 */
export class TtlCache {
  private store = new Map<string, Entry>();
  private inflight = new Map<string, Promise<unknown>>();
  private version = 0;
  private readonly maxEntries: number;
  private readonly clock: () => number;

  constructor(opts: { maxEntries?: number; now?: () => number } = {}) {
    this.maxEntries = opts.maxEntries ?? 2000;
    this.clock = opts.now ?? Date.now;
  }

  get size() {
    return this.store.size;
  }

  /** ttl can depend on the loaded value (e.g. short TTL for "not found"). ttl <= 0 = do not store. */
  async getOrSet<T>(key: string, ttl: number | ((value: T) => number), loader: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    if (hit) {
      if (hit.expires > this.clock()) {
        this.store.delete(key); // re-insert = most recently used
        this.store.set(key, hit);
        return hit.value as T;
      }
      this.store.delete(key);
    }

    const pending = this.inflight.get(key);
    if (pending) return pending as Promise<T>;

    const startVersion = this.version;
    const promise: Promise<T> = Promise.resolve()
      .then(loader)
      .then((value) => {
        if (startVersion === this.version) {
          const ms = typeof ttl === "function" ? ttl(value) : ttl;
          if (ms > 0) this.set(key, value, ms);
        }
        return value;
      })
      .finally(() => {
        if (this.inflight.get(key) === promise) this.inflight.delete(key);
      });
    this.inflight.set(key, promise);
    return promise;
  }

  private set(key: string, value: unknown, ttlMs: number) {
    this.store.delete(key);
    while (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
    this.store.set(key, { value, expires: this.clock() + ttlMs });
  }

  invalidatePrefix(prefix: string) {
    this.version++;
    for (const k of [...this.store.keys()]) if (k.startsWith(prefix)) this.store.delete(k);
    for (const k of [...this.inflight.keys()]) if (k.startsWith(prefix)) this.inflight.delete(k);
  }

  clear() {
    this.version++;
    this.store.clear();
    this.inflight.clear();
  }
}
