import { DEFAULT_LINK_COLOR } from "../color";
import { ApiError, notFound } from "../errors";
import { query, transaction } from "../db";
import { toSqlError } from "../db/types";
import { mapLink, type LinkItem } from "../models";

type Row = Record<string, unknown>;

async function assertFolderOwned(userId: string, folderId: string): Promise<void> {
  const rows = await query<{ id: string }>(
    "select id from public.folders where id = $1 and user_id = $2",
    [folderId, userId],
  );
  if (!rows[0]) throw notFound("That folder no longer exists.");
}

export async function createLink(
  userId: string,
  input: {
    folderId: string;
    name: string;
    url: string;
    color?: string;
    icon?: string | null;
    iconType?: LinkItem["iconType"];
  },
): Promise<LinkItem> {
  await assertFolderOwned(userId, input.folderId);
  const iconType = input.iconType ?? (input.icon ? "emoji" : "auto");

  try {
    const rows = await query<Row>(
      `insert into public.links (user_id, folder_id, name, url, color, icon, icon_type, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7,
         (select coalesce(max(sort_order) + 1, 0) from public.links
           where user_id = $1 and folder_id = $2))
       returning id, folder_id, name, url, color, icon, icon_type, sort_order, created_at`,
      [
        userId,
        input.folderId,
        input.name,
        input.url,
        input.color ?? DEFAULT_LINK_COLOR,
        input.icon ?? null,
        iconType,
      ],
    );
    return mapLink(rows[0]!);
  } catch (error) {
    throw toSqlError(error);
  }
}

export async function updateLink(
  userId: string,
  linkId: string,
  input: {
    name?: string;
    url?: string;
    color?: string;
    icon?: string | null;
    iconType?: LinkItem["iconType"];
  },
): Promise<LinkItem> {
  const sets: string[] = [];
  const params: unknown[] = [linkId, userId];
  const push = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };

  if (input.name !== undefined) push("name", input.name);
  if (input.url !== undefined) push("url", input.url);
  if (input.color !== undefined) push("color", input.color);
  if (input.icon !== undefined) push("icon", input.icon);
  if (input.iconType !== undefined) push("icon_type", input.iconType);

  if (!sets.length) throw new ApiError("VALIDATION_ERROR", "Nothing to update.");

  const rows = await query<Row>(
    `update public.links set ${sets.join(", ")}
      where id = $1 and user_id = $2
      returning id, folder_id, name, url, color, icon, icon_type, sort_order, created_at`,
    params,
  );
  if (!rows[0]) throw notFound("That link no longer exists.");
  return mapLink(rows[0]);
}

export async function deleteLink(userId: string, linkId: string): Promise<void> {
  const rows = await query<{ id: string }>(
    "delete from public.links where id = $1 and user_id = $2 returning id",
    [linkId, userId],
  );
  if (!rows[0]) throw notFound("That link no longer exists.");
}

export async function reorderLinks(
  userId: string,
  folderId: string,
  ids: string[],
): Promise<LinkItem[]> {
  if (!ids.length) return [];

  return transaction(async (tx) => {
    const owned = await tx.query<{ id: string }>(
      `select id from public.links
        where user_id = $1 and folder_id = $2 and id = any($3::uuid[])`,
      [userId, folderId, ids],
    );
    const ownedIds = new Set(owned.map((row) => row.id));
    for (const id of ids) {
      if (!ownedIds.has(id)) throw notFound("One of those links no longer exists here.");
    }

    const rows = await tx.query<Row>(
      `update public.links l
          set sort_order = v.ord
         from (
           select id, (ordinality - 1)::int as ord
             from unnest($3::uuid[]) with ordinality as t(id, ordinality)
         ) v
        where l.id = v.id and l.user_id = $1 and l.folder_id = $2
        returning l.id, l.folder_id, l.name, l.url, l.color, l.icon, l.icon_type, l.sort_order, l.created_at`,
      [userId, folderId, ids],
    );
    return rows.map(mapLink).sort((a, b) => a.sortOrder - b.sortOrder);
  });
}
