import { logOut } from "@/lib/services/auth-service";
import { assertSameOrigin, clearSessionCookie, ok, route, sessionToken } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  // Deleting the session row invalidates the token server-side, not just in the browser.
  await logOut(sessionToken(request));
  const response = ok({ signedOut: true });
  clearSessionCookie(response, request);
  return response;
});
