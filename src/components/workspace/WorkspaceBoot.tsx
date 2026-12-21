"use client";

import { useCallback, useEffect, useState } from "react";
import { Workspace } from "@/components/workspace/Workspace";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  clearStoredToken,
  readStoredToken,
  readTokenFromLocation,
  storeToken,
  stripTokenFromLocation,
} from "@/lib/client-session";
import type { WorkspacePayload } from "@/lib/models";

/**
 * Client-side entry point used when the server cannot see a session cookie.
 *
 * Some browsers refuse to store or send cookies for an app embedded in a
 * third-party frame. The token kept in `localStorage` is sent as a bearer
 * credential instead, and the workspace renders once `/api/workspace` answers.
 */
export function WorkspaceBoot() {
  const [payload, setPayload] = useState<WorkspacePayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    // A token handed over in the fragment is adopted first, then removed.
    const fromFragment = readTokenFromLocation();
    if (fromFragment) storeToken(fromFragment);
    stripTokenFromLocation();

    if (!readStoredToken()) {
      window.location.replace("/login");
      return;
    }
    try {
      setPayload(await apiFetch<WorkspacePayload>("/api/workspace"));
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 401) {
        clearStoredToken();
        window.location.replace("/login");
        return;
      }
      setError(caught instanceof ApiClientError ? caught.message : "We could not load your workspace.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (payload) return <Workspace initial={payload} />;

  return (
    <div className="grid min-h-dvh place-items-center bg-[#0a0a0a] px-6 text-[#fafafa]">
      <div className="w-full max-w-sm text-center">
        {error ? (
          <>
            <p className="text-[13px] leading-relaxed text-white/60">{error}</p>
            <button type="button" onClick={() => void load()} className="wf-btn wf-btn--primary mt-5">
              Try again
            </button>
          </>
        ) : (
          <p className="flex items-center justify-center gap-2.5 text-[13px] text-white/45">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/20 border-t-white"
            />
            Opening your WebFold…
          </p>
        )}
      </div>
    </div>
  );
}
