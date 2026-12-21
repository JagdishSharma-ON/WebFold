import { createPgliteExecutor } from "@/lib/db/pglite-executor";
import { setDbForTests } from "@/lib/db";
import type { SqlExecutor } from "@/lib/db/types";

export const ORIGIN = "http://localhost:3000";

/**
 * Every test file gets its own in-memory Postgres (PGlite) with the real
 * migrations applied, injected into the app's database layer.
 */
export async function setupTestDb(): Promise<SqlExecutor> {
  const executor = await createPgliteExecutor("memory://");
  setDbForTests(executor);
  return executor;
}

export async function resetDb(executor: SqlExecutor): Promise<void> {
  await executor.query(`
    truncate table public.login_attempts, public.open_tabs, public.sessions, public.links,
                   public.folders, public.preferences, public.credentials, public.users
    restart identity cascade
  `);
}

/** Route handlers have differing context types, so tests stay loose here. */
export type Handler = (request: Request, context: any) => Promise<any> | any;

export type CallResult<T = any> = {
  status: number;
  body: {
    data: T;
    error?: { code: string; message: string; fields?: Record<string, string> };
  };
  token?: string;
  /** Raw Set-Cookie header, for asserting cookie attributes. */
  setCookie?: string | null;
};

export async function call<T = any>(
  handler: Handler,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
    search?: string;
    params?: Record<string, string>;
    rawBody?: string;
    headers?: Record<string, string>;
    omitOrigin?: boolean;
    /** Send the token as `Authorization: Bearer` instead of a cookie. */
    auth?: "cookie" | "bearer";
  } = {},
): Promise<CallResult<T>> {
  const headers = new Headers({
    "content-type": "application/json",
    ...(options.omitOrigin ? {} : { origin: ORIGIN }),
    ...(options.headers ?? {}),
  });
  if (options.token) {
    if (options.auth === "bearer") headers.set("authorization", `Bearer ${options.token}`);
    else headers.set("cookie", `wf_session=${options.token}`);
  }

  const request = new Request(`${ORIGIN}/api${options.search ?? ""}`, {
    method: options.method ?? "GET",
    headers,
    body: options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });

  const response = (await handler(request, { params: Promise.resolve(options.params ?? {}) })) as Response;
  const text = await response.text();
  let body: CallResult<T>["body"] = { data: undefined as T };
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { data: undefined as T, error: { code: "PARSE_ERROR", message: text } };
  }

  const setCookie = response.headers.get("set-cookie");
  const token = setCookie?.match(/wf_session=([^;]+)/)?.[1];

  return { status: response.status, body, token, setCookie };
}

export async function signUpUser(username: string, pin: string) {
  const { POST } = await import("@/app/api/auth/signup/route");
  return call(POST, { method: "POST", body: { username, pin } });
}
