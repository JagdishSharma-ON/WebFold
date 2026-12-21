import { PGlite } from "@electric-sql/pglite";
import { MIGRATIONS } from "./schema";
import { toSqlError, type SqlExecutor } from "./types";

type PgliteLike = {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<unknown>;
  transaction<T>(fn: (tx: PgliteTxLike) => Promise<T>): Promise<T>;
  waitReady: Promise<void>;
  close(): Promise<void>;
};

type PgliteTxLike = {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

/**
 * Embedded Postgres (WASM) executor. Used by the test-suite and by the
 * offline preview mode when no `DATABASE_URL` is configured.
 */
export async function createPgliteExecutor(dataDir = "memory://"): Promise<SqlExecutor> {
  const db = new PGlite(dataDir) as unknown as PgliteLike;
  await db.waitReady;

  const toExecutor = (tx?: PgliteTxLike): SqlExecutor => ({
    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      try {
        const runner = tx ?? db;
        const result = await runner.query<T>(sql, params);
        return result.rows;
      } catch (error) {
        throw toSqlError(error);
      }
    },
    async transaction<T>(fn: (inner: SqlExecutor) => Promise<T>): Promise<T> {
      if (tx) return fn(toExecutor(tx));
      try {
        return await db.transaction((inner) => fn(toExecutor(inner)));
      } catch (error) {
        throw toSqlError(error);
      }
    },
  });

  const executor = toExecutor();
  await migrate(executor);
  return executor;
}

async function migrate(executor: SqlExecutor): Promise<void> {
  await executor.query(`
    create table if not exists public.app_migrations (
      id text primary key,
      name text not null,
      applied_at timestamptz not null default now()
    )`);
  const applied = await executor.query<{ id: string }>("select id from public.app_migrations");
  const done = new Set(applied.map((row) => row.id));

  for (const migration of MIGRATIONS) {
    if (done.has(migration.id)) continue;
    await executor.transaction(async (tx) => {
      await tx.query(migration.sql);
      await tx.query("insert into public.app_migrations (id, name) values ($1, $2)", [
        migration.id,
        migration.name,
      ]);
    });
  }
}
