import { notFound } from "../errors";
import { query, transaction } from "../db";
import { mapFolder, mapLink, mapUser, type Folder, type LinkItem, type Tab } from "../models";
import { getPreferences } from "./preference-service";

type Row = Record<string, unknown>;

export async function listFolders(userId: string): Promise<Folder[]> {
  const rows = await query<Row>(
    `select id, parent_id, name, color, icon, sort_order, created_at
       from public.folders
      where user_id = $1
      order by sort_order asc, created_at asc`,
    [userId],
  );
  return rows.map(mapFolder);
}

export async function listLinks(userId: string): Promise<LinkItem[]> {
  const rows = await query<Row>(
    `select id, folder_id, name, url, color, icon, icon_type, sort_order, created_at
       from public.links
      where user_id = $1
      order by sort_order asc, created_at asc`,
    [userId],
  );
  return rows.map(mapLink);
}

export async function listTabs(userId: string): Promise<Tab[]> {
  const rows = await query<{ folder_id: string; sort_order: number }>(
    `select t.folder_id, t.sort_order
       from public.open_tabs t
       join public.folders f on f.id = t.folder_id
      where t.user_id = $1
      order by t.sort_order asc, t.created_at asc`,
    [userId],
  );
  return rows.map((row) => ({ folderId: row.folder_id, sortOrder: Number(row.sort_order) }));
}

/** Everything the workspace needs for one user, in a single round-trip. */
export async function getWorkspace(
  userId: string,
  storage: "supabase" | "embedded",
): Promise<{
  user: ReturnType<typeof mapUser>;
  preferences: Awaited<ReturnType<typeof getPreferences>>;
  folders: Folder[];
  links: LinkItem[];
  tabs: Tab[];
  storage: "supabase" | "embedded";
}> {
  const [userRows, preferences, folders, links, tabs] = await Promise.all([
    query<Row>("select id, username, avatar_url, created_at from public.users where id = $1", [userId]),
    getPreferences(userId),
    listFolders(userId),
    listLinks(userId),
    listTabs(userId),
  ]);

  const userRow = userRows[0];
  if (!userRow) throw notFound("That account no longer exists.");

  return { user: mapUser(userRow), preferences, folders, links, tabs, storage };
}

/* -------------------------------------------------------------------------- */
/* Folder tab strip                                                            */
/* -------------------------------------------------------------------------- */

export async function openTab(userId: string, folderId: string): Promise<Tab[]> {
  const owned = await query<{ id: string }>(
    "select id from public.folders where id = $1 and user_id = $2",
    [folderId, userId],
  );
  if (!owned[0]) throw notFound("That folder no longer exists.");

  await query(
    `insert into public.open_tabs (user_id, folder_id, sort_order)
     values ($1, $2,
       (select coalesce(max(sort_order) + 1, 0) from public.open_tabs where user_id = $1))
     on conflict (user_id, folder_id) do nothing`,
    [userId, folderId],
  );
  return listTabs(userId);
}

export async function closeTab(userId: string, folderId: string): Promise<Tab[]> {
  await query("delete from public.open_tabs where user_id = $1 and folder_id = $2", [
    userId,
    folderId,
  ]);
  return listTabs(userId);
}

export async function reorderTabs(userId: string, ids: string[]): Promise<Tab[]> {
  if (!ids.length) return listTabs(userId);

  await transaction(async (tx) => {
    await tx.query(
      `update public.open_tabs t
          set sort_order = v.ord
         from (
           select id, (ordinality - 1)::int as ord
             from unnest($2::uuid[]) with ordinality as t(id, ordinality)
         ) v
        where t.folder_id = v.id and t.user_id = $1`,
      [userId, ids],
    );
  });

  return listTabs(userId);
}
