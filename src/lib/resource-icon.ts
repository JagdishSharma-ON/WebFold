export type ResourceKind =
  | "pdf"
  | "doc"
  | "sheet"
  | "slides"
  | "image"
  | "video"
  | "audio"
  | "archive"
  | "code"
  | "website";

const EXTENSIONS: Record<string, ResourceKind> = {
  pdf: "pdf",
  doc: "doc",
  docx: "doc",
  rtf: "doc",
  txt: "doc",
  md: "doc",
  pages: "doc",
  csv: "sheet",
  xls: "sheet",
  xlsx: "sheet",
  numbers: "sheet",
  ppt: "slides",
  pptx: "slides",
  key: "slides",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  avif: "image",
  mp4: "video",
  mov: "video",
  webm: "video",
  mkv: "video",
  mp3: "audio",
  wav: "audio",
  flac: "audio",
  m4a: "audio",
  ogg: "audio",
  zip: "archive",
  rar: "archive",
  "7z": "archive",
  tar: "archive",
  gz: "archive",
  js: "code",
  ts: "code",
  tsx: "code",
  jsx: "code",
  py: "code",
  rb: "code",
  go: "code",
  rs: "code",
  java: "code",
  json: "code",
  yml: "code",
  yaml: "code",
};

const GLYPHS: Record<ResourceKind, string> = {
  pdf: "📕",
  doc: "📄",
  sheet: "📊",
  slides: "🎬",
  image: "🖼️",
  video: "🎞️",
  audio: "🎧",
  archive: "🗜️",
  code: "💻",
  website: "🔗",
};

const LABELS: Record<ResourceKind, string> = {
  pdf: "PDF",
  doc: "Document",
  sheet: "Spreadsheet",
  slides: "Presentation",
  image: "Image",
  video: "Video",
  audio: "Audio",
  archive: "Archive",
  code: "Code",
  website: "Website",
};

/** Infers the resource type from the URL path, the way a desktop OS would. */
export function resourceKind(url: string): ResourceKind {
  try {
    const { pathname } = new URL(url, "https://example.com");
    const lastSegment = pathname.split("/").filter(Boolean).pop() ?? "";
    const extension = lastSegment.includes(".") ? lastSegment.split(".").pop()!.toLowerCase() : "";
    return EXTENSIONS[extension] ?? "website";
  } catch {
    return "website";
  }
}

export const resourceGlyph = (kind: ResourceKind): string => GLYPHS[kind];
export const resourceLabel = (kind: ResourceKind): string => LABELS[kind];

/** Google's favicon service is a reliable, cache-friendly default. */
export function faviconUrl(url: string, size = 64): string | null {
  try {
    const { hostname, protocol } = new URL(url);
    if (!hostname || (protocol !== "http:" && protocol !== "https:")) return null;
    return `https://www.google.com/s2/favicons?sz=${size}&domain=${encodeURIComponent(hostname)}`;
  } catch {
    return null;
  }
}

export function prettyHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
