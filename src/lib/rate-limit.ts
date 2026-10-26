// Limits failed sign-in attempts per IP address. Before sign-in we do not
// know who the person is, so the IP is what we can count.
// Kept in memory, so each Cloud Run instance counts on its own. With several
// instances the real limit is a few times higher; a shared store such as
// Firestore or Redis would make it exact.
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

const failures = new Map<string, { count: number; resetAt: number }>();

export function clientIp(request: Request): string {
  // Google's front end adds the real client address last; earlier entries
  // can be set by the client and are not trusted.
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return forwarded.split(",").map((s) => s.trim()).filter(Boolean).pop() ?? "unknown";
}

export function isBlocked(ip: string): boolean {
  const entry = failures.get(ip);
  if (!entry) return false;
  if (entry.resetAt < Date.now()) {
    failures.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

export function recordFailure(ip: string): void {
  const now = Date.now();
  const entry = failures.get(ip);
  if (!entry || entry.resetAt < now) failures.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count++;
}

export function clearFailures(ip: string): void {
  failures.delete(ip);
}

// Each job makes up to 25 Claude calls (5 products × 5 languages), so the
// number of jobs per person and hour caps what one person can spend.
const MAX_JOBS_PER_HOUR = 10;
const jobs = new Map<string, { count: number; resetAt: number }>();

export function takeJobSlot(user: string): { ok: boolean; minutesLeft: number } {
  const now = Date.now();
  const entry = jobs.get(user);
  if (!entry || entry.resetAt < now) {
    jobs.set(user, { count: 1, resetAt: now + 60 * 60 * 1000 });
    return { ok: true, minutesLeft: 0 };
  }
  if (entry.count >= MAX_JOBS_PER_HOUR) {
    return { ok: false, minutesLeft: Math.ceil((entry.resetAt - now) / 60000) };
  }
  entry.count++;
  return { ok: true, minutesLeft: 0 };
}
