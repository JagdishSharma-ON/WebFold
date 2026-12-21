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
  return luminance > 0.62 ? "#0b1020" : "#ffffff";
}

export const TILE_COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#84cc16",
  "#10b981",
  "#06b6d4",
  "#0ea5e9",
  "#64748b",
  "#a855f7",
];

export const BACKGROUND_COLORS = [
  "#0b1020",
  "#111827",
  "#1e1b4b",
  "#0f172a",
  "#052e2b",
  "#1c1917",
  "#2a0f1f",
  "#f8fafc",
];

export const EMOJI_CHOICES = {
  folders: ["📁", "🎓", "📚", "🧪", "💼", "🎨", "🎵", "🏠", "🧠", "🌍", "⚙️", "🕹️", "💡", "🧾", "🗂️"],
  links: ["🔗", "📄", "📕", "📊", "🎬", "🖼️", "🎧", "🧩", "💻", "🛠️", "📰", "🧭"],
};
