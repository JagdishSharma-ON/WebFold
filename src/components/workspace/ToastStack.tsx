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
      ? "border-red-500/40 bg-[#1a0f10] text-red-200"
      : toast.tone === "success"
        ? "border-white/25 bg-[#101312] text-white/85"
        : "border-white/15 bg-[#171717] text-white/80";

  return (
    <button
      type="button"
      onClick={() => onDismiss(toast.id)}
      className={`wf-dropdown pointer-events-auto w-full max-w-sm rounded-[8px] border px-3.5 py-2.5 text-left text-[13px] shadow-lg ${tone}`}
    >
      {toast.message}
    </button>
  );
}
