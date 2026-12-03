import { createClient } from "redis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RedisCounterStore } from "./counter-store";
import { takeJobSlot, MAX_JOBS_PER_HOUR } from "./rate-limit";

// Runs against a real Redis when REDIS_URL is set (CI starts one as a
// service container). Skipped otherwise.
const url = process.env.REDIS_URL;

describe.skipIf(!url)("RedisCounterStore against a real Redis", () => {
  const redis = createClient({ url });
  const store = new RedisCounterStore(redis);
  const prefix = `test:${Date.now()}:`;

  beforeAll(async () => {
    await redis.connect();
  });
  afterAll(async () => {
    for await (const keys of redis.scanIterator({ MATCH: `${prefix}*` })) {
      if (keys.length) await redis.del(keys);
    }
    await redis.quit();
  });

  it("counts and sets the window only on the first hit", async () => {
    const key = `${prefix}a`;
    const first = await store.hit(key, 60_000);
    expect(first.count).toBe(1);
    expect(first.resetInMs).toBeGreaterThan(59_000);
    const second = await store.hit(key, 1_000_000);
    expect(second.count).toBe(2);
    expect(second.resetInMs).toBeLessThanOrEqual(60_000);
  });

  it("gives the same answer to two instances sharing Redis", async () => {
    // Two stores stand in for two copies of the app behind a load balancer.
    const other = new RedisCounterStore(redis);
    const user = `${prefix}anna`;
    for (let i = 0; i < MAX_JOBS_PER_HOUR; i++) {
      const s = i % 2 === 0 ? store : other;
      expect((await takeJobSlot(user, s)).ok).toBe(true);
    }
    expect((await takeJobSlot(user, other)).ok).toBe(false);
  });

  it("peek returns null for a missing key and clear removes it", async () => {
    const key = `${prefix}b`;
    expect(await store.peek(key)).toBeNull();
    await store.hit(key, 60_000);
    expect((await store.peek(key))?.count).toBe(1);
    await store.clear(key);
    expect(await store.peek(key)).toBeNull();
  });
});
