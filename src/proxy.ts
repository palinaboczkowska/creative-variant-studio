import { NextResponse, type NextRequest } from "next/server";
import { authEnabled, readSession, SESSION_COOKIE } from "@/lib/auth";

// Every page and API call requires sign-in, except the sign-in page itself.
export async function proxy(request: NextRequest) {
  if (!authEnabled()) return NextResponse.next();

  const user = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (user) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!login|api/login|_next/static|_next/image|icon.svg|favicon.ico).*)"],
};
