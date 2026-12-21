import { Pool, type PoolClient } from "pg";
import { MIGRATIONS } from "./schema";
import { toSqlError, type SqlExecutor } from "./types";

function needsSsl(connectionString: string): boolean | { rejectUnauthorized: false } {
  if (/sslmode=disable/i.test(connectionString)) return false;
  if (/sslmode=/i.test(connectionString)) return true; // let pg parse the mode itself
  try {
    const host = new URL(connectionString).hostname;
    return /localhost|127\.0\.0\.1/.test(host) ? false : { rejectUnauthorized: false };
  } catch {
    return { rejectUnauthorized: false };
  }
}

export async function createPgExecutor(connectionString: string): Promise<SqlExecutor> {
  const pool = new Pool({
    connectionString,
    ssl: needsSsl(connectionString),
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
  });

  // A broken idle client must not crash the server process.
  pool.on("error", (error) => {
    console.error("[webfold] postgres pool error", error.message);
  });

  const toExecutor = (client?: PoolClient): SqlExecutor => ({
    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      try {
        const runner = client ?? pool;
        const result = await runner.query(sql, params as never[]);
        return (Array.isArray(result) ? result[result.length - 1].rows : result.rows) as T[];
      } catch (error) {
        throw toSqlError(error);
      }
    },
    async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      if (client) return fn(toExecutor(client)); // already inside a transaction
      const conn = await pool.connect();
      try {
        await conn.query("begin");
        const value = await fn(toExecutor(conn));
        await conn.query("commit");
        return value;
      } catch (error) {
        try {
          await conn.query("rollback");
        } catch {
          /* connection already gone */
        }
        throw error; // keep ApiError/404s intact
      } finally {
        conn.release();
      }
    },
  });

  const executor = toExecutor();
  await migrate(executor, pool);
  return executor;
}

async function migrate(executor: SqlExecutor, pool: Pool): Promise<void> {
  const lockClient = await pool.connect();
  try {
    // Serialise migrations across concurrent server instances.
    await lockClient.query("select pg_advisory_lock(918273645)");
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
      await lockClient.query("begin");
      try {
        await lockClient.query(migration.sql);
        await lockClient.query("insert into public.app_migrations (id, name) values ($1, $2)", [
          migration.id,
          migration.name,
        ]);
        await lockClient.query("commit");
        console.log(`[webfold] applied migration ${migration.id} (${migration.name})`);
      } catch (error) {
        await lockClient.query("rollback");
        throw toSqlError(error);
      }
    }
  } finally {
    try {
      await lockClient.query("select pg_advisory_unlock(918273645)");
    } catch {
      /* ignore */
    }
    lockClient.release();
  }
}
