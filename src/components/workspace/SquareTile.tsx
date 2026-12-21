"use client";

import { useRef, useState } from "react";
import { readableTextColor } from "@/lib/color";
import { wantsNewTab } from "@/lib/open-link";
import { faviconUrl, prettyHost, resourceGlyph, resourceKind } from "@/lib/resource-icon";
import type { LinkItem, Preferences } from "@/lib/models";

export type TileKind = "folder" | "link";

export type TileDescriptor = Pick<LinkItem, "id" | "name" | "color" | "icon" | "iconType"> & {
  kind: TileKind;
  url?: string;
};

type SquareTileProps = {
  tile: TileDescriptor;
  layout: Preferences["folderLayout"];
  index: number;
  exiting: boolean;
  dragTarget: boolean;
  dragging: boolean;
  onOpen: (intent: { newTab: boolean }) => void;
  onDelete: () => void;
  onEdit: () => void;
  onDragStart: () => void;
  onDragOver: () => void;
  onDrop: () => void;
  onDragEnd: () => void;
};

export function SquareTile({
  tile,
  layout,
  index,
  exiting,
  dragTarget,
  dragging,
  onOpen,
  onDelete,
  onEdit,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: SquareTileProps) {
  const [faviconFailed, setFaviconFailed] = useState(false);
  // A drag ends with a click event in most browsers — ignore that one.
  const draggedRef = useRef(false);
  const textColor = readableTextColor(tile.color);
  const isList = layout === "list";
  const isCompact = layout === "compact";

  // Auto icons: favicon first, then a resource-type glyph (PDF, video, …).
  const autoIcon = tile.kind === "link" && tile.url ? faviconUrl(tile.url) : null;
  const showFavicon = Boolean(autoIcon) && !faviconFailed && (!tile.icon || tile.iconType === "auto" || tile.iconType === "favicon");
  const fallbackGlyph =
    tile.kind === "link" && tile.url ? resourceGlyph(resourceKind(tile.url)) : (tile.icon ?? "📁");

  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      aria-label={tile.kind === "folder" ? `Open category ${tile.name}` : `Open ${tile.name}`}
      title={tile.kind === "link" && tile.url ? tile.url : undefined}
      onClick={(event) => {
        if (draggedRef.current) {
          draggedRef.current = false;
          return;
        }
        onOpen({ newTab: wantsNewTab(event) });
      }}
      onAuxClick={(event) => {
        // Middle click opens beside the workspace instead of replacing it.
        if (event.button !== 1) return;
        event.preventDefault();
        onOpen({ newTab: true });
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen({ newTab: false });
        }
      }}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", tile.id);
        draggedRef.current = true;
        onDragStart();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDragOver();
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDrop();
      }}
      onDragEnd={onDragEnd}
      style={{
        // Flat fill: the colour the user picked, nothing layered on top.
        background: tile.color,
        color: textColor,
        animationDelay: exiting ? undefined : `${Math.min(index * 26, 220)}ms`,
      }}
      className={[
        "wf-tile wf-surface wf-interactive group border",
        exiting ? "wf-exit" : "wf-enter",
        isList ? "wf-tile--list" : "",
        isCompact ? "wf-tile--compact" : "",
        dragTarget ? "wf-tile--drag-over" : "",
        dragging ? "wf-tile--dragging" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className="wf-tile__glyph" aria-hidden="true">
        {showFavicon && autoIcon ? (
          <img
            src={autoIcon}
            alt=""
            width={isList ? 26 : 30}
            height={isList ? 26 : 30}
            className="rounded-md"
            onError={() => setFaviconFailed(true)}
          />
        ) : tile.icon && tile.iconType === "text" ? (
          <span className="text-base font-black uppercase tracking-tight">{tile.icon.slice(0, 8)}</span>
        ) : (
          <span>{tile.icon ?? fallbackGlyph}</span>
        )}
      </span>

      <span className={`wf-tile__label ${isList ? "flex-1 !line-clamp-none" : ""}`}>{tile.name}</span>

      {isList && tile.kind === "link" && tile.url ? (
        <span className="ml-auto max-w-[45%] truncate text-xs opacity-65">{prettyHost(tile.url)}</span>
      ) : null}

      <span className="pointer-events-none absolute inset-x-1 bottom-1 flex justify-center gap-1">
        <button
          type="button"
          aria-label={`Edit ${tile.name}`}
          title="Edit"
          onClick={(event) => {
            event.stopPropagation();
            onEdit();
          }}
          className="pointer-events-auto grid h-6 w-6 place-items-center rounded-full border border-white/25 bg-black/45 text-[11px] text-white/85 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 hover:bg-black/70 hover:text-white"
        >
          ✎
        </button>
      </span>

      <button
        type="button"
        aria-label={`Delete ${tile.name}`}
        title="Delete"
        onClick={(event) => {
          event.stopPropagation();
          onDelete();
        }}
        className="wf-tile__delete"
      >
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

export function CreateTile({
  label,
  hint,
  layout,
  onClick,
  variant = "primary",
}: {
  label: string;
  hint?: string;
  layout: Preferences["folderLayout"];
  onClick: () => void;
  variant?: "primary" | "ghost";
}) {
  const isList = layout === "list";
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "wf-interactive wf-enter group flex aspect-square flex-col items-center justify-center gap-2 rounded-[var(--wf-radius)] border border-dashed p-3 text-center",
        isList ? "!aspect-auto flex-row gap-3 px-4 py-3 text-left" : "",
        variant === "primary"
          ? "border-white/20 bg-transparent hover:border-white/45 hover:bg-white/[0.03]"
          : "border-white/12 bg-transparent hover:border-white/30 hover:bg-white/[0.03]",
      ].join(" ")}
      style={{ animationDelay: "60ms" }}
    >
      <span
        className={[
          "grid place-items-center rounded-full border border-white/20 transition group-hover:border-white/40",
          isList ? "h-8 w-8" : "h-11 w-11",
        ].join(" ")}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" width={isList ? 16 : 22} height={isList ? 16 : 22} fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
      </span>
      <span className="text-[13px] font-semibold leading-tight">{label}</span>
      {hint ? <span className="text-[11px] leading-tight text-white/35">{hint}</span> : null}
    </button>
  );
}
