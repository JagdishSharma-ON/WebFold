"use client";

/**
 * The session token mirrored into `localStorage`.
 *
 * The httpOnly cookie is the primary credential and is used whenever the
 * browser is willing to send it. Embedded previews live in a third-party
 * frame, where some browsers drop cookies entirely; the same token is then
 * sent as an `Authorization: Bearer` header instead. Every access is guarded
 * because sandboxed frames can refuse storage access outright.
 */
const STORAGE_KEY = "wf_session_token";

export function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeToken(token: string | null | undefined): void {
  if (!token) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, token);
  } catch {
    /* storage unavailable — the cookie will have to do */
  }
}

export function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to clear */
  }
}
