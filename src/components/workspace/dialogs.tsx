"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Modal } from "@/components/ui/Modal";
import { EMOJI_CHOICES, TILE_COLORS } from "@/lib/color";
import { createFolderSchema, createLinkSchema } from "@/lib/validation";
import type { Folder, LinkItem } from "@/lib/models";

/* -------------------------------------------------------------------------- */
/* Shared bits                                                                 */
/* -------------------------------------------------------------------------- */

function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="wf-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs text-rose-300">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-white/35">{hint}</p>
      ) : null}
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {TILE_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Use colour ${color}`}
          aria-pressed={value.toLowerCase() === color.toLowerCase()}
          onClick={() => onChange(color)}
          style={{ background: color }}
          className={`h-7 w-7 rounded-full transition hover:scale-110 ${
            value.toLowerCase() === color.toLowerCase() ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900" : ""
          }`}
        />
      ))}
      <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-white/60 hover:bg-white/10">
        Custom
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
          aria-label="Custom colour"
        />
      </label>
    </div>
  );
}

function IconPicker({
  value,
  onChange,
  choices,
  allowAuto,
  autoLabel,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  choices: string[];
  allowAuto?: boolean;
  autoLabel?: string;
}) {
  return (
    <div className="space-y-2">
      {allowAuto ? (
        <button
          type="button"
          onClick={() => onChange(null)}
          className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
            value === null
              ? "border-violet-300/70 bg-violet-400/15 text-white"
              : "border-white/15 bg-white/5 text-white/60 hover:bg-white/10"
          }`}
        >
          <span aria-hidden="true">✨</span>
          {autoLabel ?? "Automatic — favicon or resource-type icon"}
        </button>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        {choices.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onChange(emoji)}
            aria-pressed={value === emoji}
            className={`grid h-8 w-8 place-items-center rounded-lg border text-base transition hover:scale-105 ${
              value === emoji
                ? "border-violet-300/70 bg-violet-400/20"
                : "border-white/12 bg-white/5 hover:bg-white/10"
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <input
          className="wf-input"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value.slice(0, 8) || null)}
          placeholder="…or type an emoji or up to 8 characters"
          maxLength={8}
          aria-label="Custom icon"
        />
        {value ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="shrink-0 rounded-lg border border-white/15 px-2 py-1.5 text-xs text-white/60 hover:bg-white/10"
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}

function SubmitRow({
  pending,
  onCancel,
  submitLabel,
}: {
  pending: boolean;
  onCancel: () => void;
  submitLabel: string;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-xl border border-white/15 px-3.5 py-2 text-sm text-white/75 transition hover:bg-white/10"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={pending}
        className="wf-interactive rounded-xl bg-gradient-to-r from-violet-500 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 hover:brightness-110 disabled:opacity-60"
      >
        {pending ? "Saving…" : submitLabel}
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Folder dialog                                                               */
/* -------------------------------------------------------------------------- */

export type FolderDraft = { name: string; color: string; icon: string };

export function FolderDialog({
  open,
  mode,
  initial,
  parentName,
  pending,
  serverError,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  initial?: Folder | null;
  parentName?: string | null;
  pending: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (draft: FolderDraft) => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6366f1");
  const [icon, setIcon] = useState("📁");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setColor(initial?.color ?? "#6366f1");
    setIcon(initial?.icon ?? "📁");
    setErrors({});
  }, [open, initial]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = createFolderSchema.omit({ parentId: true }).safeParse({ name, color, icon });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? "_")] = issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    onSubmit({ name: parsed.data.name, color: parsed.data.color, icon: parsed.data.icon });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={mode === "create" ? "New category" : "Edit category"}
      description={
        parentName ? `Inside “${parentName}”` : mode === "create" ? "At the top level of your WebFold" : undefined
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="Name" htmlFor="folder-name" error={errors.name}>
          <input
            id="folder-name"
            className="wf-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Mathematics"
            maxLength={60}
            aria-invalid={Boolean(errors.name)}
          />
        </Field>

        <Field label="Icon" hint="Emoji, or short text like “PDF”." error={errors.icon}>
          <IconPicker value={icon} onChange={(value) => setIcon(value ?? "📁")} choices={EMOJI_CHOICES.folders} />
        </Field>

        <Field label="Colour" error={errors.color}>
          <ColorPicker value={color} onChange={setColor} />
        </Field>

        {serverError ? (
          <p role="alert" className="rounded-lg border border-rose-400/35 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-100">
            {serverError}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 pt-1">
          <SubmitRow pending={pending} onCancel={onClose} submitLabel={mode === "create" ? "Create" : "Save"} />
        </div>
      </form>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Link dialog                                                                 */
/* -------------------------------------------------------------------------- */

export type LinkDraft = {
  name: string;
  url: string;
  color: string;
  icon: string | null;
  iconType: LinkItem["iconType"];
};

export function LinkDialog({
  open,
  mode,
  initial,
  folderName,
  pending,
  serverError,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  initial?: LinkItem | null;
  folderName?: string | null;
  pending: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (draft: LinkDraft) => void;
}) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [color, setColor] = useState("#10b981");
  const [icon, setIcon] = useState<string | null>(null);
  const [iconType, setIconType] = useState<LinkItem["iconType"]>("auto");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setUrl(initial?.url ?? "");
    setColor(initial?.color ?? "#10b981");
    setIcon(initial?.icon ?? null);
    setIconType(initial?.iconType ?? "auto");
    setErrors({});
  }, [open, initial]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = createLinkSchema.omit({ folderId: true }).safeParse({ name, url, color, icon, iconType });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? "_")] = issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    onSubmit({
      name: parsed.data.name,
      url: parsed.data.url,
      color: parsed.data.color,
      icon: parsed.data.icon ?? null,
      iconType: parsed.data.iconType,
    });
  }

  function handleIconChange(value: string | null) {
    setIcon(value);
    setIconType(value === null ? "auto" : "emoji");
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={mode === "create" ? "New link" : "Edit link"}
      description={folderName ? `Saved in “${folderName}”` : undefined}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="Name" htmlFor="link-name" error={errors.name}>
          <input
            id="link-name"
            className="wf-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Linear algebra notes"
            maxLength={80}
            aria-invalid={Boolean(errors.name)}
          />
        </Field>

        <Field label="URL" htmlFor="link-url" error={errors.url} hint="Paste any link — https:// is added for you.">
          <input
            id="link-url"
            className="wf-input"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="example.com/notes.pdf"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(errors.url)}
          />
        </Field>

        <Field label="Icon" error={errors.icon}>
          <IconPicker
            value={icon}
            onChange={handleIconChange}
            choices={EMOJI_CHOICES.links}
            allowAuto
            autoLabel="Automatic — site favicon or file-type icon"
          />
        </Field>

        <Field label="Colour" error={errors.color}>
          <ColorPicker value={color} onChange={setColor} />
        </Field>

        {serverError ? (
          <p role="alert" className="rounded-lg border border-rose-400/35 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-100">
            {serverError}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 pt-1">
          <SubmitRow pending={pending} onCancel={onClose} submitLabel={mode === "create" ? "Add link" : "Save"} />
        </div>
      </form>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Confirm delete                                                              */
/* -------------------------------------------------------------------------- */

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Delete",
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} size="sm" title={title} description={description}>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-white/15 px-3.5 py-2 text-sm text-white/75 transition hover:bg-white/10"
        >
          Keep it
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:opacity-60"
        >
          {pending ? "Deleting…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
