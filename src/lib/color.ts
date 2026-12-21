export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = hex.replace("#", "");
  const full =
    normalized.length === 3
      ? normalized
          .split("")
          .map((char) => char + char)
          .join("")
      : normalized;
  const value = Number.parseInt(full || "000000", 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function toRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

/** Mixes `hex` with white (positive amount) or black (negative amount). */
export function shade(hex: string, amount: number): string {
  const { r, g, b } = hexToRgb(hex);
  const target = amount >= 0 ? 255 : 0;
  const ratio = Math.abs(amount);
  const channel = (value: number) => Math.round(value + (target - value) * ratio);
  return `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;
}

export function readableTextColor(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  // Relative luminance (sRGB approximation) decides black or white text.
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#0a0a0a" : "#fafafa";
}

/**
 * Squares default to neutral greys. A small set of deep, desaturated tones is
 * offered for people who want colour — muted enough to stay professional.
 */
export const TILE_COLORS = [
  "#18181b",
  "#27272a",
  "#3f3f46",
  "#52525b",
  "#71717a",
  "#a1a1aa",
  "#7f1d1d",
  "#14532d",
  "#1e3a8a",
  "#4c1d95",
  "#78350f",
  "#0f766e",
];

export const BACKGROUND_COLORS = [
  "#000000",
  "#0a0a0a",
  "#111111",
  "#171717",
  "#1c1c1c",
  "#242424",
  "#2e2e2e",
  "#3a3a3a",
];

export const DEFAULT_FOLDER_COLOR = "#27272a";
export const DEFAULT_LINK_COLOR = "#3f3f46";
export const DEFAULT_ACCENT_COLOR = "#fafafa";
export const DEFAULT_BACKGROUND_COLOR = "#0a0a0a";

export const EMOJI_CHOICES = {
  folders: ["📁", "🎓", "📚", "🧪", "💼", "🎨", "🎵", "🏠", "🧠", "🌍", "⚙️", "🕹️", "💡", "🧾", "🗂️"],
  links: ["🔗", "📄", "📕", "📊", "🎬", "🖼️", "🎧", "🧩", "💻", "🛠️", "📰", "🧭"],
};
