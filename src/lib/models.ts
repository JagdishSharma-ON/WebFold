/** Shapes returned by the API (camelCase, no internal ids leaked). */

export type PublicUser = {
  id: string;
  username: string;
  avatarUrl: string | null;
  createdAt: string;
};

export type Folder = {
  id: string;
  parentId: string | null;
  name: string;
  color: string;
  icon: string;
  sortOrder: number;
  createdAt: string;
};

export type LinkItem = {
  id: string;
  folderId: string;
  name: string;
  url: string;
  color: string;
  icon: string | null;
  iconType: "auto" | "emoji" | "text" | "favicon";
  sortOrder: number;
  createdAt: string;
};

export type Preferences = {
  backgroundColor: string;
  backgroundImage: string | null;
  backgroundBlur: number;
  borderStyle: "matte" | "glossy" | "outline" | "none";
  borderColor: string;
  borderAlpha: number;
  accentColor: string;
  cornerRadius: number;
  folderLayout: "grid" | "compact" | "list";
  linkLayout: "grid" | "compact" | "list";
  animationStyle: "bubbly" | "instant" | "smooth";
};

export type Tab = { folderId: string; sortOrder: number };

export type WorkspacePayload = {
  user: PublicUser;
  preferences: Preferences;
  folders: Folder[];
  links: LinkItem[];
  tabs: Tab[];
  storage: "supabase" | "embedded";
};

export function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return new Date().toISOString();
}

export function toNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/* -------------------------------------------------------------------------- */
/* Row -> API mappers                                                          */
/* -------------------------------------------------------------------------- */

type Row = Record<string, unknown>;

export function mapUser(row: Row): PublicUser {
  return {
    id: String(row.id),
    username: String(row.username),
    avatarUrl: (row.avatar_url as string | null) ?? null,
    createdAt: toIso(row.created_at),
  };
}

export function mapFolder(row: Row): Folder {
  return {
    id: String(row.id),
    parentId: (row.parent_id as string | null) ?? null,
    name: String(row.name),
    color: String(row.color),
    icon: String(row.icon),
    sortOrder: toNumber(row.sort_order),
    createdAt: toIso(row.created_at),
  };
}

export function mapLink(row: Row): LinkItem {
  return {
    id: String(row.id),
    folderId: String(row.folder_id),
    name: String(row.name),
    url: String(row.url),
    color: String(row.color),
    icon: (row.icon as string | null) ?? null,
    iconType: (row.icon_type as LinkItem["iconType"]) ?? "auto",
    sortOrder: toNumber(row.sort_order),
    createdAt: toIso(row.created_at),
  };
}

export function mapPreferences(row: Row): Preferences {
  return {
    backgroundColor: String(row.background_color),
    backgroundImage: (row.background_image as string | null) ?? null,
    backgroundBlur: toNumber(row.background_blur),
    borderStyle: row.border_style as Preferences["borderStyle"],
    borderColor: String(row.border_color),
    borderAlpha: toNumber(row.border_alpha),
    accentColor: String(row.accent_color),
    cornerRadius: toNumber(row.corner_radius),
    folderLayout: row.folder_layout as Preferences["folderLayout"],
    linkLayout: row.link_layout as Preferences["linkLayout"],
    animationStyle: row.animation_style as Preferences["animationStyle"],
  };
}

export const DEFAULT_PREFERENCES: Preferences = {
  backgroundColor: "#0b1020",
  backgroundImage: null,
  backgroundBlur: 0,
  borderStyle: "matte",
  borderColor: "#ffffff",
  borderAlpha: 18,
  accentColor: "#8b5cf6",
  cornerRadius: 20,
  folderLayout: "grid",
  linkLayout: "grid",
  animationStyle: "smooth",
};
