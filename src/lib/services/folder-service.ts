import { DEFAULT_FOLDER_COLOR } from "../color";
import { ApiError, notFound } from "../errors";
import { query, transaction } from "../db";
import { PG_UNIQUE_VIOLATION, toSqlError } from "../db/types";
import { mapFolder, type Folder } from "../models";

type Row = Record<string, unknown>;

async function nextSortOrder(
  tx: { query: typeof query },
  userId: string,
  parentId: string | null,
  table: "folders" | "links",
): Promise<number> {
  const column = table === "folders" ? "parent_id" : "folder_id";
  const rows = await tx.query<{ next: number }>(
    `select coalesce(max(sort_order) + 1, 0)::int as next
       from public.${table}
      where user_id = $1 and ${column} is not distinct from $2`,
    [userId, parentId],
  );
  return rows[0]?.next ?? 0;
}

async function assertFolderOwned(userId: string, folderId: string): Promise<void> {
  const rows = await query<{ id: string }>(
    "select id from public.folders where id = $1 and user_id = $2",
    [folderId, userId],
  );
  if (!rows[0]) throw notFound("That folder no longer exists.");
}

export async function createFolder(
  userId: string,
  input: { name: string; parentId?: string | null; color?: string; icon?: string },
): Promise<Folder> {
  const parentId = input.parentId ?? null;
  if (parentId) await assertFolderOwned(userId, parentId);

  try {
    const rows = await query<Row>(
      `insert into public.folders (user_id, parent_id, name, color, icon, sort_order)
       values ($1, $2, $3, $4, $5,
         (select coalesce(max(sort_order) + 1, 0) from public.folders
           where user_id = $1 and parent_id is not distinct from $2))
       returning id, parent_id, name, color, icon, sort_order, created_at`,
      [userId, parentId, input.name, input.color ?? DEFAULT_FOLDER_COLOR, input.icon ?? "📁"],
    );
    return mapFolder(rows[0]!);
  } catch (error) {
    const sqlError = toSqlError(error);
    if (sqlError.code === PG_UNIQUE_VIOLATION) {
      throw new ApiError("CONFLICT", "A category with that name already exists here.", {
        fields: { name: "You already have a category with this name here." },
      });
    }
    throw sqlError;
  }
}

export async function updateFolder(
  userId: string,
  folderId: string,
  input: { name?: string; color?: string; icon?: string; parentId?: string | null },
): Promise<Folder> {
  await assertFolderOwned(userId, folderId);
  if (input.parentId) {
    await assertFolderOwned(userId, input.parentId);
    if (input.parentId === folderId) {
      throw new ApiError("VALIDATION_ERROR", "A folder cannot be moved inside itself.", {
        fields: { parentId: "Pick a different parent folder." },
      });
    }
    // Refuse to move a folder underneath one of its own descendants.
    const descendants = await query<{ id: string }>(
      `with recursive subtree as (
         select id from public.folders where id = $1 and user_id = $2
         union all
         select f.id from public.folders f join subtree s on f.parent_id = s.id
       )
       select id from subtree where id <> $1`,
      [folderId, userId],
    );
    if (descendants.some((row) => row.id === input.parentId)) {
      throw new ApiError("VALIDATION_ERROR", "A folder cannot be moved inside itself.", {
        fields: { parentId: "Pick a different parent folder." },
      });
    }
  }

  const sets: string[] = [];
  const params: unknown[] = [folderId, userId];
  const push = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };

  if (input.name !== undefined) push("name", input.name);
  if (input.color !== undefined) push("color", input.color);
  if (input.icon !== undefined) push("icon", input.icon);
  if (input.parentId !== undefined) push("parent_id", input.parentId);

  if (!sets.length) throw new ApiError("VALIDATION_ERROR", "Nothing to update.");

  try {
    const rows = await query<Row>(
      `update public.folders set ${sets.join(", ")}
        where id = $1 and user_id = $2
        returning id, parent_id, name, color, icon, sort_order, created_at`,
      params,
    );
    if (!rows[0]) throw notFound("That folder no longer exists.");
    return mapFolder(rows[0]);
  } catch (error) {
    const sqlError = toSqlError(error);
    if (sqlError.code === PG_UNIQUE_VIOLATION) {
      throw new ApiError("CONFLICT", "A category with that name already exists here.", {
        fields: { name: "You already have a category with this name here." },
      });
    }
    throw sqlError;
  }
}

/** Deletes a folder together with every nested folder, link and tab (cascade). */
export async function deleteFolder(userId: string, folderId: string): Promise<{ deletedIds: string[] }> {
  const rows = await query<{ id: string }>(
    `with recursive subtree as (
       select id from public.folders where id = $1 and user_id = $2
       union all
       select f.id from public.folders f join subtree s on f.parent_id = s.id
     )
     delete from public.folders
      where id in (select id from subtree) and user_id = $2
      returning id`,
    [folderId, userId],
  );
  if (!rows.length) throw notFound("That folder no longer exists.");
  return { deletedIds: rows.map((row) => row.id) };
}

export async function reorderFolders(
  userId: string,
  parentId: string | null,
  ids: string[],
): Promise<Folder[]> {
  if (!ids.length) return [];

  return transaction(async (tx) => {
    const owned = await tx.query<{ id: string }>(
      `select id from public.folders
        where user_id = $1 and parent_id is not distinct from $2
          and id = any($3::uuid[])`,
      [userId, parentId, ids],
    );
    const ownedIds = new Set(owned.map((row) => row.id));
    for (const id of ids) {
      if (!ownedIds.has(id)) throw notFound("One of those categories no longer exists here.");
    }

    const rows = await tx.query<Row>(
      `update public.folders f
          set sort_order = v.ord
         from (
           select id, (ordinality - 1)::int as ord
             from unnest($3::uuid[]) with ordinality as t(id, ordinality)
         ) v
        where f.id = v.id and f.user_id = $1 and f.parent_id is not distinct from $2
        returning f.id, f.parent_id, f.name, f.color, f.icon, f.sort_order, f.created_at`,
      [userId, parentId, ids],
    );
    return rows.map(mapFolder).sort((a, b) => a.sortOrder - b.sortOrder);
  });
}
