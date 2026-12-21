import type { CSSProperties } from "react";
import type { Preferences } from "./models";
import { toRgba } from "./color";

/** Maps stored preferences onto the CSS custom properties the UI reads. */
export function themeStyle(preferences: Preferences): CSSProperties {
  return {
    "--wf-bg": preferences.backgroundColor,
    "--wf-radius": `${preferences.cornerRadius}px`,
    "--wf-accent": preferences.accentColor,
    "--wf-border": toRgba(preferences.borderColor, preferences.borderAlpha / 100),
  } as CSSProperties;
}

/** Sizes the grid according to the folder / link layout preference. */
export function gridTemplate(layout: Preferences["folderLayout"]): string {
  if (layout === "list") return "1fr";
  if (layout === "compact") return "repeat(auto-fill, minmax(104px, 1fr))";
  return "repeat(auto-fill, minmax(150px, 1fr))";
}

export const ANIMATION_LABELS: Record<Preferences["animationStyle"], { title: string; blurb: string }> = {
  bubbly: { title: "Bubbly", blurb: "Squares bounce into view and pop away when deleted." },
  smooth: { title: "Smooth", blurb: "Squares slide in gently and fade out on delete." },
  instant: { title: "Instant", blurb: "No motion at all — everything appears immediately." },
};
