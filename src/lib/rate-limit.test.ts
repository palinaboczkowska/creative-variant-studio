import { describe, expect, it } from "vitest";
import { FallbackCounterStore, MemoryCounterStore, type CounterStore } from "./counter-store";
import { clearFailures, isBlocked, MAX_JOBS_PER_HOUR, recordFailure, takeJobSlot } from "./rate-limit";

function clock(start = 0) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe("sign-in lockout", () => {
  it("blocks an IP after five failures and lets it in again after 15 minutes", async () => {
    const c = clock();
    const store = new MemoryCounterStore(c.now);
    for (let i = 0; i < 4; i++) await recordFailure("1.2.3.4", store);
    expect(await isBlocked("1.2.3.4", store)).toBe(false);
    await recordFailure("1.2.3.4", store);
    expect(await isBlocked("1.2.3.4", store)).toBe(true);
    expect(await isBlocked("5.6.7.8", store)).toBe(false);
    c.advance(15 * 60 * 1000);
    expect(await isBlocked("1.2.3.4", store)).toBe(false);
  });

  it("clears the count after a successful sign-in", async () => {
    const store = new MemoryCounterStore();
    for (let i = 0; i < 5; i++) await recordFailure("1.2.3.4", store);
    await clearFailures("1.2.3.4", store);
    expect(await isBlocked("1.2.3.4", store)).toBe(false);
  });
});

describe("job limit", () => {
  it("allows ten jobs per hour and says how long to wait", async () => {
    const c = clock();
    const store = new MemoryCounterStore(c.now);
    for (let i = 0; i < MAX_JOBS_PER_HOUR; i++) {
      expect((await takeJobSlot("anna", store)).ok).toBe(true);
    }
    c.advance(20 * 60 * 1000);
    const denied = await takeJobSlot("anna", store);
    expect(denied).toEqual({ ok: false, minutesLeft: 40 });
    expect((await takeJobSlot("erik", store)).ok).toBe(true);
  });

  it("does not extend the window with every attempt", async () => {
    const c = clock();
    const store = new MemoryCounterStore(c.now);
    for (let i = 0; i < MAX_JOBS_PER_HOUR + 3; i++) await takeJobSlot("anna", store);
    c.advance(60 * 60 * 1000);
    expect((await takeJobSlot("anna", store)).ok).toBe(true);
  });
});

describe("fallback when Redis is down", () => {
  const broken: CounterStore = {
    hit: () => Promise.reject(new Error("ECONNREFUSED")),
    peek: () => Promise.reject(new Error("ECONNREFUSED")),
    clear: () => Promise.reject(new Error("ECONNREFUSED")),
  };

  it("keeps counting in memory and logs the error", async () => {
    const logged: string[] = [];
    const store = new FallbackCounterStore(broken, new MemoryCounterStore(), (m) => logged.push(m));
    for (let i = 0; i < 5; i++) await recordFailure("1.2.3.4", store);
    expect(await isBlocked("1.2.3.4", store)).toBe(true);
    expect(logged[0]).toContain("ECONNREFUSED");
  });
});
