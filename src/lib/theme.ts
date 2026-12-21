import type { CSSProperties } from "react";
import type { Preferences } from "./models";
import { readableTextColor, shade, toRgba } from "./color";

/**
 * Maps stored preferences onto the CSS custom properties the UI reads.
 *
 * The palette is deliberately flat: one background colour, one ink colour, and
 * solid surfaces derived from the background so the interface stays readable
 * whether the user picks near-black, graphite or a light background.
 */
export function themeStyle(preferences: Preferences): CSSProperties {
  const ink = readableTextColor(preferences.backgroundColor);
  const isDark = ink === "#fafafa";

  return {
    "--wf-bg": preferences.backgroundColor,
    "--wf-radius": `${preferences.cornerRadius}px`,
    "--wf-accent": preferences.accentColor,
    "--wf-border": toRgba(preferences.borderColor, preferences.borderAlpha / 100),
    "--wf-text": ink,
    "--wf-text-muted": toRgba(ink, 0.56),
    "--wf-surface": isDark ? shade(preferences.backgroundColor, 0.08) : shade(preferences.backgroundColor, -0.05),
    "--wf-surface-strong": isDark
      ? shade(preferences.backgroundColor, 0.13)
      : shade(preferences.backgroundColor, -0.09),
    "--wf-surface-hover": isDark
      ? shade(preferences.backgroundColor, 0.18)
      : shade(preferences.backgroundColor, -0.13),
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
