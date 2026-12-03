import { counterStore, type CounterStore } from "./counter-store";

// Failed sign-ins are counted per IP address, because before sign-in we do
// not know who the person is. Jobs are counted per signed-in user.
// The counts live in Redis when REDIS_URL is set, so every instance shares
// them. Without Redis each instance counts on its own.
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

// Each job makes up to 25 Claude calls (5 products × 5 languages), so the
// number of jobs per person and hour caps what one person can spend.
export const MAX_JOBS_PER_HOUR = 10;
const JOB_WINDOW_MS = 60 * 60 * 1000;

export function clientIp(request: Request): string {
  // Google's front end adds the real client address last; earlier entries
  // can be set by the client and are not trusted.
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return forwarded.split(",").map((s) => s.trim()).filter(Boolean).pop() ?? "unknown";
}

const failureKey = (ip: string) => `login-failures:${ip}`;
const jobKey = (user: string) => `jobs:${user}`;

export async function isBlocked(ip: string, store: CounterStore = counterStore()): Promise<boolean> {
  const entry = await store.peek(failureKey(ip));
  return (entry?.count ?? 0) >= MAX_FAILURES;
}

export async function recordFailure(ip: string, store: CounterStore = counterStore()): Promise<void> {
  await store.hit(failureKey(ip), FAILURE_WINDOW_MS);
}

export async function clearFailures(ip: string, store: CounterStore = counterStore()): Promise<void> {
  await store.clear(failureKey(ip));
}

export async function takeJobSlot(
  user: string,
  store: CounterStore = counterStore(),
): Promise<{ ok: boolean; minutesLeft: number }> {
  const { count, resetInMs } = await store.hit(jobKey(user), JOB_WINDOW_MS);
  if (count > MAX_JOBS_PER_HOUR) {
    return { ok: false, minutesLeft: Math.max(1, Math.ceil(resetInMs / 60000)) };
  }
  return { ok: true, minutesLeft: 0 };
}
