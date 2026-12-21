import { ApiError, notFound } from "../errors";
import { query } from "../db";
import {
  mapPreferences,
  mapUser,
  DEFAULT_PREFERENCES,
  type Preferences,
  type PublicUser,
} from "../models";

type Row = Record<string, unknown>;

export const PREFERENCE_COLUMNS: Record<keyof Preferences, string> = {
  backgroundColor: "background_color",
  backgroundImage: "background_image",
  backgroundBlur: "background_blur",
  borderStyle: "border_style",
  borderColor: "border_color",
  borderAlpha: "border_alpha",
  accentColor: "accent_color",
  cornerRadius: "corner_radius",
  folderLayout: "folder_layout",
  linkLayout: "link_layout",
  animationStyle: "animation_style",
};

/** Every user gets a preferences row at sign-up; this also self-heals older rows. */
export async function getPreferences(userId: string): Promise<Preferences> {
  const rows = await query<Row>("select * from public.preferences where user_id = $1", [userId]);
  if (rows[0]) return mapPreferences(rows[0]);

  await query(
    "insert into public.preferences (user_id) values ($1) on conflict (user_id) do nothing",
    [userId],
  );
  const retry = await query<Row>("select * from public.preferences where user_id = $1", [userId]);
  return retry[0] ? mapPreferences(retry[0]) : DEFAULT_PREFERENCES;
}

export async function updatePreferences(
  userId: string,
  patch: Partial<Preferences>,
): Promise<Preferences> {
  await getPreferences(userId); // guarantees the row exists

  const sets: string[] = [];
  const params: unknown[] = [userId];

  for (const [key, value] of Object.entries(patch) as [keyof Preferences, unknown][]) {
    const column = PREFERENCE_COLUMNS[key];
    if (!column) continue;
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }

  if (!sets.length) throw new ApiError("VALIDATION_ERROR", "Nothing to update.");

  const rows = await query<Row>(
    `update public.preferences set ${sets.join(", ")} where user_id = $1 returning *`,
    params,
  );
  if (!rows[0]) throw notFound("Preferences not found.");
  return mapPreferences(rows[0]);
}

export async function updateAvatar(userId: string, avatarUrl: string | null): Promise<PublicUser> {
  const rows = await query<Row>(
    `update public.users set avatar_url = $2 where id = $1
     returning id, username, avatar_url, created_at`,
    [userId, avatarUrl],
  );
  if (!rows[0]) throw notFound("That account no longer exists.");
  return mapUser(rows[0]);
}
