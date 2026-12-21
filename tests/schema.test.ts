import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS } from "@/lib/db/schema";
import { createPgliteExecutor } from "@/lib/db/pglite-executor";
import type { SqlExecutor } from "@/lib/db/types";

let db: SqlExecutor;

beforeAll(async () => {
  db = await createPgliteExecutor("memory://");
});

describe("schema source of truth", () => {
  it("keeps supabase/migrations in sync with src/lib/db/schema.ts", () => {
    for (const migration of MIGRATIONS) {
      const file = readFileSync(join(process.cwd(), `supabase/migrations/${migration.id}.sql`), "utf8");
      const body = file.split("\n").slice(3).join("\n").trim(); // drop the generated header
      expect(body, `${migration.id}.sql is stale — run npm run db:sql`).toBe(migration.sql.trim());
    }
  });

  it("starts new accounts on the neutral palette", async () => {
    const [user] = await db.query<{ id: string }>(
      "insert into public.users (username) values ('palette') returning id",
    );
    const [row] = await db.query<{ background_color: string; accent_color: string; corner_radius: number }>(
      `insert into public.preferences (user_id) values ($1)
       returning background_color, accent_color, corner_radius`,
      [user!.id],
    );
    expect(row).toMatchObject({ background_color: "#0a0a0a", accent_color: "#fafafa", corner_radius: 12 });
  });

  it("documents the expected tables", async () => {
    const rows = await db.query<{ table_name: string }>(
      `select table_name from information_schema.tables
        where table_schema = 'public' and table_name <> 'app_migrations'
        order by table_name`,
    );
    expect(rows.map((row) => row.table_name)).toEqual([
      "credentials",
      "folders",
      "links",
      "login_attempts",
      "open_tabs",
      "preferences",
      "sessions",
      "users",
    ]);
  });
});

describe("database level guarantees", () => {
  it("refuses to store a plaintext PIN", async () => {
    const [user] = await db.query<{ id: string }>(
      "insert into public.users (username) values ('plaintext') returning id",
    );
    await expect(
      db.query("insert into public.credentials (user_id, pin_hash) values ($1, $2)", [user!.id, "12345"]),
    ).rejects.toThrow();
  });

  it("refuses to store a mixed-case username", async () => {
    await expect(db.query("insert into public.users (username) values ('MixedCase')")).rejects.toThrow();
  });

  it("enforces case-insensitive usernames", async () => {
    await db.query("insert into public.users (username) values ('ana')");
    await expect(db.query("insert into public.users (username) values ('ana')")).rejects.toThrow();
  });

  it("cascades deletes from users to folders, links, tabs, sessions and preferences", async () => {
    const [user] = await db.query<{ id: string }>(
      "insert into public.users (username) values ('cascade') returning id",
    );
    const userId = user!.id;
    await db.query("insert into public.preferences (user_id) values ($1)", [userId]);
    await db.query("insert into public.sessions (user_id, token_hash, expires_at) values ($1, 'hash', now() + interval '1 day')", [
      userId,
    ]);
    const [folder] = await db.query<{ id: string }>(
      "insert into public.folders (user_id, name) values ($1, 'Root') returning id",
      [userId],
    );
    await db.query("insert into public.folders (user_id, parent_id, name) values ($1, $2, 'Child')", [
      userId,
      folder!.id,
    ]);
    await db.query("insert into public.links (user_id, folder_id, name, url) values ($1, $2, 'L', 'https://x.dev')", [
      userId,
      folder!.id,
    ]);
    await db.query("insert into public.open_tabs (user_id, folder_id) values ($1, $2)", [userId, folder!.id]);

    await db.query("delete from public.users where id = $1", [userId]);

    for (const table of ["folders", "links", "open_tabs", "sessions", "preferences"]) {
      const rows = await db.query<{ count: number }>(
        `select count(*)::int as count from public.${table} where user_id = $1`,
        [userId],
      );
      expect(rows[0]!.count).toBe(0);
    }
  });

  it("blocks folder cycles at the database level", async () => {
    const [user] = await db.query<{ id: string }>(
      "insert into public.users (username) values ('cycles') returning id",
    );
    const [parent] = await db.query<{ id: string }>(
      "insert into public.folders (user_id, name) values ($1, 'Parent') returning id",
      [user!.id],
    );
    const [child] = await db.query<{ id: string }>(
      "insert into public.folders (user_id, parent_id, name) values ($1, $2, 'Child') returning id",
      [user!.id, parent!.id],
    );

    await expect(
      db.query("update public.folders set parent_id = $1 where id = $2", [child!.id, parent!.id]),
    ).rejects.toThrow(/inside itself/i);
  });

  it("rejects a folder whose parent belongs to another user", async () => {
    const [owner] = await db.query<{ id: string }>(
      "insert into public.users (username) values ('owner') returning id",
    );
    const [intruder] = await db.query<{ id: string }>(
      "insert into public.users (username) values ('intruder') returning id",
    );
    const [folder] = await db.query<{ id: string }>(
      "insert into public.folders (user_id, name) values ($1, 'Owned') returning id",
      [owner!.id],
    );
    await expect(
      db.query("insert into public.folders (user_id, parent_id, name) values ($1, $2, 'Stolen')", [
        intruder!.id,
        folder!.id,
      ]),
    ).rejects.toThrow();
  });
});
