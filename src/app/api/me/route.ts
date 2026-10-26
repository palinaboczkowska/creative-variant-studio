import { authEnabled, currentUser } from "@/lib/auth";

export async function GET(request: Request) {
  // "iap" when Google IAP signed the person in, so the UI can offer IAP's sign-out.
  const viaIap = Boolean(process.env.TRUST_IAP && request.headers.get("x-goog-authenticated-user-email"));
  return Response.json({
    name: await currentUser(request),
    authEnabled: authEnabled(),
    via: viaIap ? "iap" : authEnabled() ? "password" : null,
  });
}
