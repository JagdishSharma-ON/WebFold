"use client";

/**
 * Session token plumbing for the browser.
 *
 * The `httpOnly` cookie is the primary credential whenever the browser is
 * willing to keep it. Embedded previews, however, run the app inside a
 * sandboxed third-party frame: cookies are dropped and `localStorage` can
 * throw outright. The token is therefore also carried in memory and, for the
 * first navigation after sign-in, in the URL fragment (`/app#t=…`), which
 * needs no storage at all and never reaches the server or a Referer header.
 */
const STORAGE_KEY = "wf_session_token";
const TOKEN_LENGTH = 43; // 32 random bytes, base64url

let memoryToken: string | null = null;

export function readStoredToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) {
      memoryToken = stored;
      return stored;
    }
  } catch {
    /* storage blocked — memory or the fragment must carry the session */
  }
  return null;
}

export function storeToken(token: string | null | undefined): void {
  if (!token) return;
  memoryToken = token;
  try {
    window.localStorage.setItem(STORAGE_KEY, token);
  } catch {
    /* storage unavailable — memory keeps this tab working */
  }
}

export function clearStoredToken(): void {
  memoryToken = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to clear */
  }
}

/** Reads `#t=<token>` from the current URL, validating the shape. */
export function readTokenFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.replace(/^#/, "");
  if (!hash) return null;
  const value = new URLSearchParams(hash).get("t");
  return value && value.length === TOKEN_LENGTH ? value : null;
}

/** Drops the fragment so the token is not left in the address bar or history. */
export function stripTokenFromLocation(): void {
  if (typeof window === "undefined" || !window.location.hash) return;
  try {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  } catch {
    /* replaceState can throw in an opaque origin; the fragment is harmless */
  }
}

/** Builds the post-sign-in URL: the workspace plus a one-hop token fragment. */
export function workspaceUrlWithToken(token: string | null | undefined): string {
  return token ? `/app#t=${encodeURIComponent(token)}` : "/app";
}
