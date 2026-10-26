// Team sign-in: a person enters their name and the team password and gets a
// signed cookie. The name is stored on every approval. When APP_PASSWORD is
// not set (local development, CI) sign-in is turned off.
export const SESSION_COOKIE = "cvs_session";
const MAX_AGE_SECONDS = 60 * 60 * 12;

export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

export function sessionMaxAge(): number {
  return MAX_AGE_SECONDS;
}

async function sign(value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(process.env.APP_PASSWORD ?? ""),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Buffer.from(sig).toString("base64url");
}

// Compares in constant time so the password cannot be guessed from timing.
function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export function passwordMatches(password: string): boolean {
  return authEnabled() && safeEqual(password, process.env.APP_PASSWORD!);
}

export async function createSession(name: string): Promise<string> {
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS;
  const payload = `${Buffer.from(name).toString("base64url")}.${expires}`;
  return `${payload}.${await sign(payload)}`;
}

// Returns the signed-in person's name, or null if the cookie is missing,
// tampered with or expired.
export async function readSession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const [name, expires, sig] = token.split(".");
  if (!name || !expires || !sig) return null;
  if (!safeEqual(sig, await sign(`${name}.${expires}`))) return null;
  if (Number(expires) < Date.now() / 1000) return null;
  return Buffer.from(name, "base64url").toString();
}

// Behind Google IAP, Google has already signed the person in and adds their
// email in a header. Only trusted when TRUST_IAP is set, on a service that
// nobody can reach except through IAP.
function iapUser(request: Request): string | null {
  if (!process.env.TRUST_IAP) return null;
  const email = request.headers.get("x-goog-authenticated-user-email");
  return email ? email.replace(/^accounts\.google\.com:/, "") : null;
}

export async function currentUser(request: Request): Promise<string | null> {
  const fromIap = iapUser(request);
  if (fromIap) return fromIap;
  const cookie = request.headers.get("cookie") ?? "";
  const token = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  return readSession(token);
}
