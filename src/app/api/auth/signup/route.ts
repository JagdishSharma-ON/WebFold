import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { signUp } from "@/lib/services/auth-service";
import { readJson, parseInput, signUpSchema } from "@/lib/validation";
import { assertSameOrigin, ok, route, setSessionCookie } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  const body = parseInput(signUpSchema, await readJson(request));
  const { user, token } = await signUp({
    username: body.username,
    pin: body.pin,
    userAgent: request.headers.get("user-agent"),
  });

  const { mode } = await getDb();
  const response = ok({ user, token, storage: mode }, 201) as NextResponse;
  setSessionCookie(response, token, request);
  return response;
});
