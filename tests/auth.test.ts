import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SqlExecutor } from "@/lib/db/types";
import { call, resetDb, setupTestDb, signUpUser } from "./helpers/api";

let db: SqlExecutor;

beforeAll(async () => {
  db = await setupTestDb();
});

afterAll(async () => {
  // PGlite lives in memory for the lifetime of the file's worker.
});

beforeEach(async () => {
  await resetDb(db);
});

describe("sign up", () => {
  it("creates the account, hashes the PIN and starts a session", async () => {
    const result = await signUpUser("Ana", "abc12");

    expect(result.status).toBe(201);
    expect(result.body.data.user.username).toBe("ana"); // stored lowercase
    expect(result.token).toBeTruthy();

    const credentials = await db.query<{ pin_hash: string }>("select pin_hash from public.credentials");
    expect(credentials).toHaveLength(1);
    expect(credentials[0]!.pin_hash).not.toBe("abc12");
    expect(credentials[0]!.pin_hash.startsWith("$2")).toBe(true);
    expect(credentials[0]!.pin_hash).toHaveLength(60);

    const preferences = await db.query("select * from public.preferences");
    expect(preferences).toHaveLength(1); // defaults are provisioned with the account
  });

  it("treats usernames case-insensitively and rejects duplicates", async () => {
    expect((await signUpUser("ana", "abc12")).status).toBe(201);

    const duplicate = await signUpUser("ANA", "zzz99");
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error?.code).toBe("USERNAME_TAKEN");

    const users = await db.query("select username from public.users");
    expect(users).toHaveLength(1);
  });

  it.each(["1234", "123456"])("rejects a %s character PIN", async (pin) => {
    const result = await signUpUser("shorty", pin);
    expect(result.status).toBe(422);
    expect(result.body.error?.code).toBe("VALIDATION_ERROR");
    expect(result.body.error?.fields?.pin).toMatch(/5 characters/);

    const users = await db.query("select id from public.users");
    expect(users).toHaveLength(0);
  });

  it("rejects a PIN containing spaces", async () => {
    const result = await signUpUser("spacey", "ab 12");
    expect(result.status).toBe(422);
    expect(result.body.error?.fields?.pin).toBeDefined();
  });

  it("rejects invalid usernames and missing fields", async () => {
    const short = await signUpUser("ab", "abc12");
    expect(short.status).toBe(422);
    expect(short.body.error?.fields?.username).toMatch(/at least 3/);

    const spaced = await signUpUser("has space", "abc12");
    expect(spaced.status).toBe(422);

    const empty = await call(
      (await import("@/app/api/auth/signup/route")).POST,
      { method: "POST", body: {} },
    );
    expect(empty.status).toBe(422);
    expect(empty.body.error?.fields?.username).toBeDefined();
    expect(empty.body.error?.fields?.pin).toBeDefined();
  });
});

describe("log in", () => {
  it("accepts the correct PIN regardless of username casing", async () => {
    await signUpUser("ana", "abc12");
    const { POST } = await import("@/app/api/auth/login/route");

    const result = await call(POST, {
      method: "POST",
      body: { username: "ANA", pin: "abc12" },
    });

    expect(result.status).toBe(200);
    expect(result.body.data.user.username).toBe("ana");
    expect(result.token).toBeTruthy();
  });

  it("returns the same generic error for a wrong PIN and an unknown user", async () => {
    await signUpUser("ana", "abc12");
    const { POST } = await import("@/app/api/auth/login/route");

    const wrongPin = await call(POST, {
      method: "POST",
      body: { username: "ana", pin: "wrong" },
    });
    const unknownUser = await call(POST, {
      method: "POST",
      body: { username: "nobody", pin: "abc12" },
    });

    expect(wrongPin.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPin.body.error?.code).toBe("INVALID_CREDENTIALS");
    expect(unknownUser.body.error?.code).toBe("INVALID_CREDENTIALS");
    expect(wrongPin.body.error?.message).toBe(unknownUser.body.error?.message);
    // The wording never says *which* credential was wrong.
    expect(wrongPin.body.error?.message).not.toMatch(/unknown|not found|does not exist|wrong pin|incorrect pin/i);
    expect(wrongPin.token).toBeUndefined();
  });

  it("requires a 5 character PIN before hitting the database", async () => {
    await signUpUser("ana", "abc12");
    const { POST } = await import("@/app/api/auth/login/route");

    const result = await call(POST, { method: "POST", body: { username: "ana", pin: "abc" } });
    expect(result.status).toBe(422);
    expect(result.body.error?.code).toBe("VALIDATION_ERROR");
  });

  it("throttles repeated failures", async () => {
    await signUpUser("ana", "abc12");
    const { POST } = await import("@/app/api/auth/login/route");

    for (let attempt = 0; attempt < 8; attempt += 1) {
      await call(POST, { method: "POST", body: { username: "ana", pin: "nope1" } });
    }
    const blocked = await call(POST, { method: "POST", body: { username: "ana", pin: "abc12" } });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error?.code).toBe("RATE_LIMITED");
  });
});

describe("session cookie policy", () => {
  it("uses SameSite=Lax on plain HTTP (local dev)", async () => {
    const result = await signUpUser("localdev", "abc12");
    expect(result.setCookie ?? "").toMatch(/samesite=lax/i);
    expect(result.setCookie ?? "").not.toMatch(/secure/i);
  });

  it("uses SameSite=None; Secure behind an HTTPS proxy (embedded preview)", async () => {
    // The preview runs the app in a third-party iframe: a Lax cookie is never
    // sent there, which looks like an endless login loop.
    const { POST } = await import("@/app/api/auth/signup/route");
    const result = await call(POST, {
      method: "POST",
      body: { username: "framed", pin: "abc12" },
      headers: { "x-forwarded-proto": "https" },
    });

    expect(result.status).toBe(201);
    expect(result.setCookie ?? "").toMatch(/samesite=none/i);
    expect(result.setCookie ?? "").toMatch(/secure/i);
    expect(result.setCookie ?? "").toMatch(/httponly/i);
  });

  it("clears the cookie with the same attributes on log out", async () => {
    const { token } = await signUpUser("bye", "abc12");
    const logout = await import("@/app/api/auth/logout/route");
    const result = await call(logout.POST, {
      method: "POST",
      token: token!,
      body: {},
      headers: { "x-forwarded-proto": "https" },
    });

    expect(result.setCookie ?? "").toMatch(/samesite=none/i);
    expect(result.setCookie ?? "").toMatch(/max-age=0/i);
  });
});

describe("sandboxed frames (opaque origin)", () => {
  it("accepts a sign-in posted with Origin: null and no cookie", async () => {
    // A sandboxed iframe reports its origin as the literal string "null".
    const { POST } = await import("@/app/api/auth/signup/route");
    const result = await call(POST, {
      method: "POST",
      body: { username: "opaque", pin: "abc12" },
      headers: { origin: "null" },
    });

    expect(result.status).toBe(201);
    expect(typeof result.body.data.token).toBe("string");
  });

  it("still refuses Origin: null when a session cookie rides along", async () => {
    // Cookie + foreign origin on a state-changing request is CSRF: blocked.
    const { token } = await signUpUser("csrftarget", "abc12");
    const folders = await import("@/app/api/folders/route");
    const result = await call(folders.POST, {
      method: "POST",
      token: token!,
      body: { name: "Sneaky" },
      headers: { origin: "null" },
    });

    expect(result.status).toBe(403);
  });
});

describe("bearer sessions (embedded frames that block cookies)", () => {
  it("returns the session token in the response body", async () => {
    const result = await signUpUser("embedded", "abc12");
    expect(typeof result.body.data.token).toBe("string");
    expect(result.body.data.token).toHaveLength(43);
  });

  it("accepts the token as an Authorization header", async () => {
    const { token } = await signUpUser("beareruser", "abc12");
    const workspace = await import("@/app/api/workspace/route");
    const result = await call(workspace.GET, { token, auth: "bearer" });

    expect(result.status).toBe(200);
    expect(result.body.data.user.username).toBe("beareruser");
  });

  it("rejects an unknown bearer token", async () => {
    const workspace = await import("@/app/api/workspace/route");
    const result = await call(workspace.GET, { token: "not-a-real-token", auth: "bearer" });
    expect(result.status).toBe(401);
  });

  it("revokes the bearer token on log out", async () => {
    const { token } = await signUpUser("bearerbye", "abc12");
    const logout = await import("@/app/api/auth/logout/route");
    const workspace = await import("@/app/api/workspace/route");

    await call(logout.POST, { method: "POST", token: token!, auth: "bearer", body: {} });
    const after = await call(workspace.GET, { token: token!, auth: "bearer" });

    expect(after.status).toBe(401);
  });
});

describe("sessions", () => {
  it("keeps the user signed in across requests (page reloads)", async () => {
    const { token } = await signUpUser("ana", "abc12");
    const workspace = await import("@/app/api/workspace/route");

    const first = await call(workspace.GET, { token });
    const second = await call(workspace.GET, { token });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.data.user.username).toBe("ana");
  });

  it("invalidates the session on log out", async () => {
    const { token } = await signUpUser("ana", "abc12");
    const workspace = await import("@/app/api/workspace/route");
    const logout = await import("@/app/api/auth/logout/route");

    expect((await call(workspace.GET, { token })).status).toBe(200);
    const out = await call(logout.POST, { method: "POST", token, body: {} });
    expect(out.status).toBe(200);

    // The very same cookie is now worthless, server-side.
    const after = await call(workspace.GET, { token });
    expect(after.status).toBe(401);
    expect(after.body.error?.code).toBe("UNAUTHORIZED");

    const sessions = await db.query("select id from public.sessions");
    expect(sessions).toHaveLength(0);
  });

  it("rejects a forged or missing token", async () => {
    await signUpUser("ana", "abc12");
    const workspace = await import("@/app/api/workspace/route");

    expect((await call(workspace.GET, {})).status).toBe(401);
    expect((await call(workspace.GET, { token: "not-a-real-token-at-all" })).status).toBe(401);
  });

  it("rejects an expired session", async () => {
    const { token } = await signUpUser("ana", "abc12");
    await db.query("update public.sessions set expires_at = now() - interval '1 minute'");

    const workspace = await import("@/app/api/workspace/route");
    expect((await call(workspace.GET, { token })).status).toBe(401);
  });

  it("blocks cross-site state-changing requests", async () => {
    const { POST } = await import("@/app/api/auth/signup/route");
    const result = await call(POST, {
      method: "POST",
      body: { username: "ana", pin: "abc12" },
      omitOrigin: true,
      headers: { origin: "https://evil.example" },
    });
    expect(result.status).toBe(403);
  });
});
