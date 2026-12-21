"use client";

import { useEffect, useRef, useState } from "react";
import type { PublicUser } from "@/lib/models";

export function ProfileMenu({
  user,
  onSettings,
  onLogOut,
  loggingOut,
}: {
  user: PublicUser;
  onSettings: () => void;
  onLogOut: () => void;
  loggingOut: boolean;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const initial = user.username.slice(0, 1).toUpperCase();

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="wf-interactive flex items-center gap-2 rounded-full border border-white/10 bg-transparent py-1 pl-1 pr-2.5 hover:border-white/25 hover:bg-white/5"
      >
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-[#27272a] text-[13px] font-semibold text-white">
            {initial}
          </span>
        )}
        <span className="hidden max-w-[8rem] truncate text-sm font-medium text-white/85 sm:block">
          {user.username}
        </span>
        <svg
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          aria-hidden="true"
          className={`text-white/50 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open ? (
        <div
          role="menu"
          className="wf-glass wf-dropdown absolute right-0 z-50 mt-2 w-56 origin-top-right overflow-hidden p-1.5"
        >
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-semibold">{user.username}</p>
            <p className="text-[11px] text-white/45">Your personal WebFold</p>
          </div>
          <div className="my-1 h-px bg-white/10" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSettings();
            }}
            className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            <span aria-hidden="true" className="text-white/40">⌘</span> Settings
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onLogOut();
            }}
            disabled={loggingOut}
            className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
          >
            <span aria-hidden="true" className="text-white/40">⏻</span> {loggingOut ? "Logging out…" : "Log out"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
