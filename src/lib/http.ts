import { NextResponse } from "next/server";
import { findSession, SESSION_COOKIE, SESSION_TTL_SECONDS, type SessionUser } from "./auth";
import { ApiError, unauthorized } from "./errors";
import { SqlError } from "./db/types";

/* -------------------------------------------------------------------------- */
/* Response envelope                                                           */
/* -------------------------------------------------------------------------- */

export type ApiSuccess<T> = { data: T };

export function ok<T>(data: T, status = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ data }, { status });
}

export function errorResponse(error: unknown): NextResponse {
  const apiError =
    error instanceof ApiError
      ? error
      : error instanceof SqlError
        ? new ApiError("DATABASE_UNAVAILABLE", "We could not reach the database. Please try again.")
        : new ApiError("INTERNAL_ERROR", "Something went wrong on our side. Please try again.");

  if (!(error instanceof ApiError)) {
    console.error("[webfold] unhandled route error:", error);
  }

  const response = NextResponse.json(apiError.toJSON(), { status: apiError.status });
  if (apiError.code === "UNAUTHORIZED") {
    clearSessionCookie(response);
  }
  if (apiError.retryAfterSeconds) {
    response.headers.set("retry-after", String(apiError.retryAfterSeconds));
  }
  return response;
}

/** Wraps a route handler so every failure becomes a consistent JSON error. */
export function route<Args extends unknown[]>(
  handler: (...args: Args) => Promise<NextResponse> | NextResponse,
) {
  return async (...args: Args): Promise<NextResponse> => {
    try {
      return await handler(...args);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/* -------------------------------------------------------------------------- */
/* Cookies + session                                                           */
/* -------------------------------------------------------------------------- */

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function sessionToken(request: Request): string | undefined {
  return readCookie(request, SESSION_COOKIE);
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export type AuthContext = { user: SessionUser; sessionId: string; token: string };

export async function requireSession(request: Request): Promise<AuthContext> {
  const token = sessionToken(request);
  const session = await findSession(token);
  if (!session || !token) throw unauthorized();
  return { user: session.user, sessionId: session.sessionId, token };
}

/**
 * CSRF defence for state-changing requests: when a browser sends an Origin
 * header it must match the host the request was sent to. SameSite=Lax cookies
 * cover the rest.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (!host) return;
  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      throw new ApiError("FORBIDDEN", "Cross-site requests are not allowed.");
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("FORBIDDEN", "Invalid origin.");
  }
}

export function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip");
}
