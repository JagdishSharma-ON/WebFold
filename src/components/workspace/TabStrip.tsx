"use client";

import { useState } from "react";
import type { Folder, Tab } from "@/lib/models";

type TabStripProps = {
  tabs: Tab[];
  folders: Folder[];
  currentId: string | null;
  onNavigate: (folderId: string | null) => void;
  onClose: (folderId: string) => void;
  onReorder: (ids: string[]) => void;
};

const chipBase =
  "group flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition";

export function TabStrip({ tabs, folders, currentId, onNavigate, onClose, onReorder }: TabStripProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const visible = tabs
    .map((tab) => ({ tab, folder: byId.get(tab.folderId) }))
    .filter((entry): entry is { tab: Tab; folder: Folder } => Boolean(entry.folder));

  function commitDrop(targetId: string) {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      setOverId(null);
      return;
    }
    const ids = visible.map((entry) => entry.folder.id);
    const from = ids.indexOf(draggingId);
    const to = ids.indexOf(targetId);
    if (from === -1 || to === -1) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    onReorder(ids);
    setDraggingId(null);
    setOverId(null);
  }

  return (
    <nav className="wf-scroll-x -mx-1 flex items-center gap-1.5 px-1 py-1" aria-label="Open folders">
      <button
        type="button"
        onClick={() => onNavigate(null)}
        aria-current={currentId === null ? "page" : undefined}
        className={[
          chipBase,
          currentId === null
            ? "border-transparent bg-white text-slate-900 shadow"
            : "border-white/10 bg-transparent text-white/55 hover:border-white/20 hover:text-white",
        ].join(" ")}
      >
        <span aria-hidden="true">🏠</span>
        Home
      </button>

      {visible.map(({ folder }) => {
        const active = folder.id === currentId;
        return (
          <div
            key={folder.id}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", folder.id);
              setDraggingId(folder.id);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setOverId(folder.id);
            }}
            onDrop={(event) => {
              event.preventDefault();
              commitDrop(folder.id);
            }}
            onDragEnd={() => {
              setDraggingId(null);
              setOverId(null);
            }}
            className={[
              chipBase,
              "cursor-grab active:cursor-grabbing",
              active
                ? "border-transparent bg-white text-slate-900 shadow"
                : "border-white/10 bg-transparent text-white/55 hover:border-white/20 hover:text-white",
              draggingId === folder.id ? "opacity-40" : "",
              overId === folder.id && draggingId !== folder.id ? "ring-2 ring-white/50" : "",
            ].join(" ")}
          >
            <button
              type="button"
              onClick={() => onNavigate(folder.id)}
              aria-current={active ? "page" : undefined}
              className="flex items-center gap-1.5"
            >
              <span aria-hidden="true">{folder.icon}</span>
              <span className="max-w-[9rem] truncate">{folder.name}</span>
            </button>
            <button
              type="button"
              aria-label={`Close tab ${folder.name}`}
              title="Close tab"
              onClick={(event) => {
                event.stopPropagation();
                onClose(folder.id);
              }}
              className={[
                "grid h-4 w-4 place-items-center rounded-full text-[10px] transition",
                active
                  ? "text-slate-500 hover:bg-slate-900/15 hover:text-slate-900"
                  : "text-white/50 opacity-0 group-hover:opacity-100 hover:bg-white/20 hover:text-white",
              ].join(" ")}
            >
              ✕
            </button>
          </div>
        );
      })}
    </nav>
  );
}
