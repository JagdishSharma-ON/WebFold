"use client";

import { useEffect } from "react";

export type Toast = { id: string; message: string; tone: "error" | "success" | "info" };

export function ToastStack({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:left-auto sm:right-4 sm:items-end"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), 4800);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const tone =
    toast.tone === "error"
      ? "border-rose-400/40 bg-rose-500/15 text-rose-50"
      : toast.tone === "success"
        ? "border-emerald-300/40 bg-emerald-500/15 text-emerald-50"
        : "border-white/20 bg-white/10 text-white";

  return (
    <button
      type="button"
      onClick={() => onDismiss(toast.id)}
      className={`wf-dropdown pointer-events-auto w-full max-w-sm rounded-xl border px-3.5 py-2.5 text-left text-sm shadow-xl backdrop-blur-md ${tone}`}
    >
      {toast.message}
    </button>
  );
}
