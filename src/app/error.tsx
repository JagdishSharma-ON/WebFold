"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error("[webfold]", error);
  }, [error]);

  return (
    <div className="relative flex min-h-dvh items-center justify-center p-6">
      <div className="wf-backdrop" aria-hidden="true" />
      <div className="wf-glass relative z-10 w-full max-w-md p-6 text-center">
        <div className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-full border border-white/15 text-lg">
          !
        </div>
        <h1 className="text-lg font-semibold tracking-tight">Something went sideways</h1>
        <p className="mt-2 text-sm leading-relaxed text-white/55">
          We could not finish that request. If this keeps happening the database may be unreachable.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="wf-btn wf-btn--primary"
          >
            Try again
          </button>
          <a
            href="/"
            className="wf-btn wf-btn--secondary"
          >
            Back to sign in
          </a>
        </div>
      </div>
    </div>
  );
}
