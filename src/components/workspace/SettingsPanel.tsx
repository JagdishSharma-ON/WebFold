"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { BACKGROUND_COLORS, TILE_COLORS } from "@/lib/color";
import { ANIMATION_LABELS } from "@/lib/theme";
import { resizeImageFile } from "@/lib/image";
import type { Preferences, PublicUser } from "@/lib/models";

type SaveState = "idle" | "saving" | "saved" | "error";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 border-b border-white/[0.06] pb-6 last:border-0 last:pb-0">
      <div>
        <h3 className="text-[13px] font-semibold tracking-tight">{title}</h3>
        {hint ? <p className="mt-0.5 text-xs text-white/40">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize transition ${
            value === option.value
              ? "border-transparent bg-white text-slate-900"
              : "border-white/15 bg-white/5 text-white/70 hover:bg-white/10"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Swatches({
  colors,
  value,
  onChange,
  label,
}: {
  colors: string[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`${label} ${color}`}
          aria-pressed={value.toLowerCase() === color.toLowerCase()}
          onClick={() => onChange(color)}
          style={{ background: color }}
          className={`h-7 w-7 rounded-full border border-white/20 transition hover:scale-110 ${
            value.toLowerCase() === color.toLowerCase() ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900" : ""
          }`}
        />
      ))}
      <label className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-white/60">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
          aria-label={`Custom ${label}`}
        />
        {value}
      </label>
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "px",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs text-white/55">
        {label}
        <span className="font-mono text-white/40">
          {value}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-white"
      />
    </label>
  );
}

export function SettingsPanel({
  open,
  onClose,
  preferences,
  user,
  saveState,
  onPreferences,
  onAvatar,
}: {
  open: boolean;
  onClose: () => void;
  preferences: Preferences;
  user: PublicUser;
  saveState: SaveState;
  onPreferences: (patch: Partial<Preferences>) => void;
  onAvatar: (dataUrl: string | null) => Promise<void>;
}) {
  const backgroundInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<"background" | "avatar" | null>(null);

  async function handleBackground(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    setUploading("background");
    try {
      const dataUrl = await resizeImageFile(file, 1600, 0.82);
      onPreferences({ backgroundImage: dataUrl });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Could not read that image.");
    } finally {
      setUploading(null);
    }
  }

  async function handleAvatar(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    setUploading("avatar");
    try {
      const dataUrl = await resizeImageFile(file, 320, 0.9);
      await onAvatar(dataUrl);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Could not read that image.");
    } finally {
      setUploading(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Settings"
      description="Everything here is saved to your account automatically."
    >
      <div className="max-h-[70vh] space-y-7 overflow-y-auto pr-1">
        <div className="flex items-center justify-between rounded-[8px] border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px]">
          <span className="text-white/50">Theme &amp; profile</span>
          <span className={saveState === "error" ? "text-red-300" : "text-white/40"}>
            {saveState === "saving"
              ? "Saving…"
              : saveState === "saved"
                ? "All changes saved ✓"
                : saveState === "error"
                  ? "Could not save — retrying on next change"
                  : `Signed in as ${user.username}`}
          </span>
        </div>

        <Section title="Profile picture" hint="Shown in the top-right menu.">
          <div className="flex items-center gap-3">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="Your avatar" className="h-14 w-14 rounded-full object-cover" />
            ) : (
              <span className="grid h-14 w-14 place-items-center rounded-full border border-white/15 bg-[#27272a] text-lg font-semibold">
                {user.username.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="flex flex-wrap gap-2">
              <input
                ref={avatarInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => handleAvatar(event.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                className="wf-btn wf-btn--secondary !py-1.5 !text-[12px]"
              >
                {uploading === "avatar" ? "Uploading…" : "Upload image"}
              </button>
              {user.avatarUrl ? (
                <button
                  type="button"
                  onClick={() => onAvatar(null)}
                  className="wf-btn wf-btn--secondary !py-1.5 !text-[12px] !text-white/60"
                >
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        </Section>

        <Section title="Background" hint="A flat colour, your own image, or both.">
          <Swatches
            colors={BACKGROUND_COLORS}
            value={preferences.backgroundColor}
            onChange={(backgroundColor) => onPreferences({ backgroundColor })}
            label="Background colour"
          />

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={backgroundInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => handleBackground(event.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => backgroundInput.current?.click()}
              className="wf-btn wf-btn--secondary !py-1.5 !text-[12px]"
            >
              {uploading === "background" ? "Uploading…" : "Upload background image"}
            </button>
            {preferences.backgroundImage ? (
              <button
                type="button"
                onClick={() => onPreferences({ backgroundImage: null })}
                className="wf-btn wf-btn--secondary !py-1.5 !text-[12px] !text-white/60"
              >
                Remove image
              </button>
            ) : null}
          </div>

          <Slider
            label="Background blur"
            value={preferences.backgroundBlur}
            min={0}
            max={32}
            onChange={(backgroundBlur) => onPreferences({ backgroundBlur })}
          />
        </Section>

        <Section title="Borders" hint="Matte, glossy, outline or none.">
          <Segmented
            ariaLabel="Border style"
            value={preferences.borderStyle}
            onChange={(borderStyle) => onPreferences({ borderStyle })}
            options={[
              { value: "matte", label: "Matte" },
              { value: "glossy", label: "Glossy" },
              { value: "outline", label: "Outline" },
              { value: "none", label: "None" },
            ]}
          />
          <div className="space-y-2">
            <span className="text-xs text-white/55">Border colour</span>
            <Swatches
              colors={TILE_COLORS}
              value={preferences.borderColor}
              onChange={(borderColor) => onPreferences({ borderColor })}
              label="Border colour"
            />
            <Slider
              label="Border opacity"
              value={preferences.borderAlpha}
              min={0}
              max={100}
              suffix="%"
              onChange={(borderAlpha) => onPreferences({ borderAlpha })}
            />
          </div>
          <div className="space-y-2">
            <span className="text-xs text-white/55">Accent colour</span>
            <Swatches
              colors={TILE_COLORS}
              value={preferences.accentColor}
              onChange={(accentColor) => onPreferences({ accentColor })}
              label="Accent colour"
            />
          </div>
        </Section>

        <Section title="Shape & layout" hint="Corner radius and how squares are arranged.">
          <Slider
            label="Corner radius"
            value={preferences.cornerRadius}
            min={0}
            max={40}
            onChange={(cornerRadius) => onPreferences({ cornerRadius })}
          />
          <div className="space-y-1.5">
            <span className="text-xs text-white/55">Folder layout</span>
            <Segmented
              ariaLabel="Folder layout"
              value={preferences.folderLayout}
              onChange={(folderLayout) => onPreferences({ folderLayout })}
              options={[
                { value: "grid", label: "Grid" },
                { value: "compact", label: "Compact" },
                { value: "list", label: "List" },
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <span className="text-xs text-white/55">Link layout</span>
            <Segmented
              ariaLabel="Link layout"
              value={preferences.linkLayout}
              onChange={(linkLayout) => onPreferences({ linkLayout })}
              options={[
                { value: "grid", label: "Grid" },
                { value: "compact", label: "Compact" },
                { value: "list", label: "List" },
              ]}
            />
          </div>
        </Section>

        <Section title="Animation style" hint="Applies to every square and dialog.">
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(ANIMATION_LABELS) as Preferences["animationStyle"][]).map((style) => {
              const active = preferences.animationStyle === style;
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => onPreferences({ animationStyle: style })}
                  aria-pressed={active}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-white/60 bg-white/[0.07]"
                      : "border-white/15 bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <span
                      aria-hidden="true"
                      className="grid h-4 w-4 place-items-center rounded-full border border-white/25 text-[9px] text-white/50"
                    >
                      {style === "bubbly" ? "~" : style === "instant" ? "!" : "→"}
                    </span>
                    {ANIMATION_LABELS[style].title}
                    {style === "smooth" ? (
                      <span className="rounded-full border border-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/45">
                        Default
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-[11px] leading-snug text-white/50">
                    {ANIMATION_LABELS[style].blurb}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>

        {uploadError ? (
          <p role="alert" className="rounded-[8px] border border-red-500/40 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">
            {uploadError}
          </p>
        ) : null}

        <p className="border-t border-white/10 pt-3 text-[11px] leading-relaxed text-white/35">
          Uploaded images are resized and compressed in your browser, then saved with your account so they follow
          you to any device.
        </p>
      </div>
    </Modal>
  );
}
