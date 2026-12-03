import { clearFailures, clientIp, isBlocked, recordFailure } from "@/lib/rate-limit";
import { createSession, passwordMatches, SESSION_COOKIE, sessionMaxAge } from "@/lib/auth";

// The sign-in form posts here. On success the person gets a signed cookie
// that holds their name; on failure they go back to the form.
export async function POST(request: Request) {
  const ip = clientIp(request);
  if (await isBlocked(ip)) {
    return new Response(null, { status: 303, headers: { Location: "/login?error=locked" } });
  }

  const form = await request.formData();
  const name = String(form.get("name") ?? "").trim().slice(0, 60);
  const password = String(form.get("password") ?? "");

  if (!name || !passwordMatches(password)) {
    await recordFailure(ip);
    return new Response(null, { status: 303, headers: { Location: "/login?error=1" } });
  }

  await clearFailures(ip);
  // Cloud Run ends HTTPS before the app, so the original protocol is in a header.
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  const secure = proto === "https" ? "; Secure" : "";
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/",
      "Set-Cookie": `${SESSION_COOKIE}=${await createSession(name)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionMaxAge()}${secure}`,
    },
  });
}
