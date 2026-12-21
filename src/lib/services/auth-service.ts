import { ApiError, invalidCredentials } from "../errors";
import { query, transaction } from "../db";
import { PG_UNIQUE_VIOLATION, toSqlError } from "../db/types";
import {
  burnPinComparison,
  createSession,
  destroySession,
  hashPin,
  verifyPin,
} from "../auth";
import { mapUser, type PublicUser } from "../models";

const MAX_FAILED_ATTEMPTS = 8;
const ATTEMPT_WINDOW_MINUTES = 10;

export type AuthResult = { user: PublicUser; token: string };

/* -------------------------------------------------------------------------- */
/* Sign up                                                                     */
/* -------------------------------------------------------------------------- */

export async function signUp(input: {
  username: string;
  pin: string;
  userAgent?: string | null;
}): Promise<AuthResult> {
  const username = input.username.toLowerCase();
  const pinHash = await hashPin(input.pin);

  try {
    const user = await transaction(async (tx) => {
      const rows = await tx.query<Record<string, unknown>>(
        `insert into public.users (username) values ($1)
         returning id, username, avatar_url, created_at`,
        [username],
      );
      const created = rows[0]!;
      await tx.query("insert into public.credentials (user_id, pin_hash) values ($1, $2)", [
        created.id,
        pinHash,
      ]);
      await tx.query("insert into public.preferences (user_id) values ($1)", [created.id]);
      return mapUser(created);
    });

    const token = await createSession(user.id, input.userAgent);
    return { user, token };
  } catch (error) {
    const sqlError = toSqlError(error);
    if (sqlError.code === PG_UNIQUE_VIOLATION) {
      throw new ApiError("USERNAME_TAKEN", "That username is already taken. Try another one.", {
        fields: { username: "That username is already taken." },
      });
    }
    throw sqlError;
  }
}

/* -------------------------------------------------------------------------- */
/* Log in                                                                      */
/* -------------------------------------------------------------------------- */

export async function logIn(input: {
  username: string;
  pin: string;
  userAgent?: string | null;
  ip?: string | null;
}): Promise<AuthResult> {
  const username = input.username.toLowerCase();
  await assertNotThrottled(username);

  const rows = await query<{
    id: string;
    username: string;
    avatar_url: string | null;
    created_at: string;
    pin_hash: string;
  }>(
    `select u.id, u.username, u.avatar_url, u.created_at, c.pin_hash
       from public.users u
       join public.credentials c on c.user_id = u.id
      where u.username = $1`,
    [username],
  );

  const row = rows[0];

  if (!row) {
    // Spend a comparable amount of time so timing does not reveal whether the
    // username exists, then return the same generic error.
    await burnPinComparison();
    await recordAttempt(username, input.ip ?? null, false);
    throw invalidCredentials();
  }

  const pinMatches = await verifyPin(input.pin, row.pin_hash);
  if (!pinMatches) {
    await recordAttempt(username, input.ip ?? null, false);
    throw invalidCredentials();
  }

  await recordAttempt(username, input.ip ?? null, true);
  const token = await createSession(row.id, input.userAgent);
  return { user: mapUser(row), token };
}

export async function logOut(token: string | undefined): Promise<void> {
  await destroySession(token);
}

/* -------------------------------------------------------------------------- */
/* Brute force throttling                                                      */
/* -------------------------------------------------------------------------- */

async function assertNotThrottled(username: string): Promise<void> {
  const rows = await query<{ failures: number }>(
    `select count(*)::int as failures
       from public.login_attempts
      where username = $1
        and succeeded = false
        and created_at > now() - make_interval(mins => $2)`,
    [username, ATTEMPT_WINDOW_MINUTES],
  );
  if ((rows[0]?.failures ?? 0) >= MAX_FAILED_ATTEMPTS) {
    throw new ApiError(
      "RATE_LIMITED",
      "Too many incorrect attempts. Please wait a few minutes and try again.",
      { retryAfterSeconds: ATTEMPT_WINDOW_MINUTES * 60 },
    );
  }
}

async function recordAttempt(username: string, ip: string | null, succeeded: boolean): Promise<void> {
  await query("insert into public.login_attempts (username, ip, succeeded) values ($1, $2, $3)", [
    username,
    ip,
    succeeded,
  ]);
  if (succeeded) {
    // A successful log in clears the slate for that username.
    await query("delete from public.login_attempts where username = $1 and succeeded = false", [username]);
  } else {
    await query("delete from public.login_attempts where created_at < now() - interval '1 day'");
  }
}
