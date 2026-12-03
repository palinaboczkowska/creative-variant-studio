import { createClient } from "redis";

// A counter that resets after a fixed window. Used for the sign-in lockout
// and the hourly job limit.
export type Count = { count: number; resetInMs: number };

export interface CounterStore {
  // Adds one to the key. The window starts on the first hit and is not
  // extended by later hits.
  hit(key: string, windowMs: number): Promise<Count>;
  peek(key: string): Promise<Count | null>;
  clear(key: string): Promise<void>;
}

// Kept in this process only, so every instance counts on its own.
export class MemoryCounterStore implements CounterStore {
  private counts = new Map<string, { count: number; resetAt: number }>();

  constructor(private now: () => number = Date.now) {}

  async hit(key: string, windowMs: number): Promise<Count> {
    const now = this.now();
    let entry = this.counts.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      this.counts.set(key, entry);
    }
    entry.count++;
    return { count: entry.count, resetInMs: entry.resetAt - now };
  }

  async peek(key: string): Promise<Count | null> {
    const now = this.now();
    const entry = this.counts.get(key);
    if (!entry) return null;
    if (entry.resetAt <= now) {
      this.counts.delete(key);
      return null;
    }
    return { count: entry.count, resetInMs: entry.resetAt - now };
  }

  async clear(key: string): Promise<void> {
    this.counts.delete(key);
  }
}

type Redis = ReturnType<typeof createClient>;

// Shared by every instance that points at the same Redis, so the limits are
// exact however many copies of the app are running.
export class RedisCounterStore implements CounterStore {
  constructor(private redis: Redis) {}

  async hit(key: string, windowMs: number): Promise<Count> {
    // One round trip: INCR creates the key at 1, PEXPIRE NX only sets the
    // expiry when the key has none, so the window starts on the first hit.
    const [count, , ttl] = await this.redis
      .multi()
      .incr(key)
      .pExpire(key, windowMs, "NX")
      .pTTL(key)
      .exec();
    return { count: Number(count), resetInMs: Math.max(0, Number(ttl)) };
  }

  async peek(key: string): Promise<Count | null> {
    const [value, ttl] = await this.redis.multi().get(key).pTTL(key).exec();
    if (value === null) return null;
    return { count: Number(value), resetInMs: Math.max(0, Number(ttl)) };
  }

  async clear(key: string): Promise<void> {
    await this.redis.del(key);
  }
}

// If Redis stops answering, the app keeps working with the in-memory store
// instead of refusing every sign-in and job. The limits are then per instance
// again until Redis is back.
export class FallbackCounterStore implements CounterStore {
  constructor(
    private primary: CounterStore,
    private fallback: CounterStore,
    private log: (message: string) => void = console.error,
  ) {}

  private async run<T>(op: (store: CounterStore) => Promise<T>): Promise<T> {
    try {
      return await op(this.primary);
    } catch (error) {
      this.log(`Counter store unavailable, using memory: ${String(error)}`);
      return op(this.fallback);
    }
  }

  hit(key: string, windowMs: number) {
    return this.run((s) => s.hit(key, windowMs));
  }
  peek(key: string) {
    return this.run((s) => s.peek(key));
  }
  clear(key: string) {
    return this.run((s) => s.clear(key));
  }
}

let store: CounterStore | null = null;

// Redis when REDIS_URL is set (docker compose sets it), memory otherwise.
export function counterStore(): CounterStore {
  if (store) return store;
  const memory = new MemoryCounterStore();
  const url = process.env.REDIS_URL;
  if (!url) return (store = memory);

  const redis = createClient({
    url,
    // Fail fast instead of queueing commands while Redis is down, so the
    // fallback takes over at once.
    disableOfflineQueue: true,
    socket: { connectTimeout: 2000, reconnectStrategy: (retries) => Math.min(retries * 200, 5000) },
  });
  redis.on("error", (error) => console.error(`Redis: ${String(error)}`));
  redis.connect().catch(() => {});
  return (store = new FallbackCounterStore(new RedisCounterStore(redis), memory));
}

export const counterStoreName = process.env.REDIS_URL ? "Redis" : "in-memory";
