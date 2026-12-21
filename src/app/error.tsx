"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error("[webfold]", error);
  }, [error]);

  return (
    <div className="relative flex min-h-dvh items-center justify-center p-6">
      <div className="wf-backdrop" aria-hidden="true">
        <div className="wf-backdrop__glow" />
      </div>
      <div className="wf-glass relative z-10 w-full max-w-md p-6 text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-white/15 bg-white/5 text-2xl">
          🫠
        </div>
        <h1 className="text-lg font-semibold tracking-tight">Something went sideways</h1>
        <p className="mt-2 text-sm leading-relaxed text-white/55">
          We could not finish that request. If this keeps happening the database may be unreachable.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-gradient-to-r from-violet-500 to-sky-500 px-4 py-2 text-sm font-semibold text-white"
          >
            Try again
          </button>
          <a
            href="/"
            className="rounded-xl border border-white/15 px-4 py-2 text-sm text-white/80 hover:bg-white/10"
          >
            Back to sign in
          </a>
        </div>
      </div>
    </div>
  );
}
