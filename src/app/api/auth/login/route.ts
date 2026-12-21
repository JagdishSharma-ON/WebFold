import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { logIn } from "@/lib/services/auth-service";
import { readJson, parseInput, logInSchema } from "@/lib/validation";
import { assertSameOrigin, clientIp, ok, route, setSessionCookie } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  const body = parseInput(logInSchema, await readJson(request));
  const { user, token } = await logIn({
    username: body.username,
    pin: body.pin,
    userAgent: request.headers.get("user-agent"),
    ip: clientIp(request),
  });

  const { mode } = await getDb();
  const response = ok({ user, token, storage: mode }) as NextResponse;
  setSessionCookie(response, token, request);
  return response;
});
