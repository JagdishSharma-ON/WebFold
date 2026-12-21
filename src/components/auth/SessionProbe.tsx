"use client";

import { useEffect } from "react";
import { apiFetch } from "@/lib/api-client";
import { readStoredToken } from "@/lib/client-session";

/**
 * If a bearer token is already stored (cookie-less embedded frame), skip the
 * sign-in form and go straight to the workspace.
 */
export function SessionProbe() {
  useEffect(() => {
    if (!readStoredToken()) return;
    let cancelled = false;
    void apiFetch<{ user: { id: string } }>("/api/auth/session")
      .then(() => {
        if (!cancelled) window.location.replace("/app");
      })
      .catch(() => {
        /* stale token: the form stays, and the next request will overwrite it */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
