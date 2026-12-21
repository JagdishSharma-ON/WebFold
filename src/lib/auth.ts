import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { query } from "./db";

export const SESSION_COOKIE = "wf_session";
export const SESSION_TTL_DAYS = 30;
export const SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 24 * 60 * 60;
const BCRYPT_ROUNDS = 10;

export type SessionUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
  createdAt: string;
};

export type SessionRecord = {
  user: SessionUser;
  sessionId: string;
  expiresAt: Date;
};

/* -------------------------------------------------------------------------- */
/* PIN hashing                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * A 5 character PIN is short, so it is always stored as a slow bcrypt hash.
 * (see `credentials_pin_hashed` in the schema, which rejects plaintext).
 */
export function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, BCRYPT_ROUNDS);
}

export function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin, hash);
}

/** Constant-ish time comparison used when the username does not exist, so that
 *  a missing account and a wrong PIN take a similar amount of time. */
export async function burnPinComparison(): Promise<void> {
  await bcrypt.compare("00000", "$2b$10$CwTycUXWue0Thq9StjUM0uJ8.9nOaW8m3H/Cb2xXS5PiIcp2ISCXW");
}

/* -------------------------------------------------------------------------- */
/* Session tokens                                                              */
/* -------------------------------------------------------------------------- */

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createSessionToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: sha256(token) };
}

export function hashSessionToken(token: string): string {
  return sha256(token);
}

export async function createSession(userId: string, userAgent?: string | null): Promise<string> {
  const { token, tokenHash } = createSessionToken();
  await query(
    `insert into public.sessions (user_id, token_hash, user_agent, expires_at)
     values ($1, $2, $3, now() + make_interval(secs => $4::int))`,
    [userId, tokenHash, userAgent ?? null, SESSION_TTL_SECONDS],
  );
  // Opportunistic housekeeping: drop sessions that can no longer be used.
  await query("delete from public.sessions where expires_at < now()");
  return token;
}

export async function findSession(token: string | undefined | null): Promise<SessionRecord | null> {
  if (!token || token.length < 16) return null;
  const rows = await query<{
    session_id: string;
    expires_at: string;
    id: string;
    username: string;
    avatar_url: string | null;
    created_at: string;
  }>(
    `select s.id as session_id,
            s.expires_at,
            u.id,
            u.username,
            u.avatar_url,
            u.created_at
       from public.sessions s
       join public.users u on u.id = s.user_id
      where s.token_hash = $1
        and s.expires_at > now()`,
    [hashSessionToken(token)],
  );

  const row = rows[0];
  if (!row) return null;

  return {
    sessionId: row.session_id,
    expiresAt: new Date(row.expires_at),
    user: {
      id: row.id,
      username: row.username,
      avatarUrl: row.avatar_url,
      createdAt: row.created_at,
    },
  };
}

export async function touchSession(sessionId: string): Promise<void> {
  await query("update public.sessions set last_seen_at = now() where id = $1", [sessionId]);
}

/** Deletes one session (log out on this device). */
export async function destroySession(token: string | undefined | null): Promise<void> {
  if (!token) return;
  await query("delete from public.sessions where token_hash = $1", [hashSessionToken(token)]);
}

/** Deletes every session of a user (log out everywhere). */
export async function destroyAllSessions(userId: string): Promise<void> {
  await query("delete from public.sessions where user_id = $1", [userId]);
}
