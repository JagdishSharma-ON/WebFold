import { Pool, type PoolClient } from "pg";
import { MIGRATIONS } from "./schema";
import { SqlError, toSqlError, type SqlExecutor } from "./types";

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
    application_name: "webfold",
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
  try {
    await runMigrations(pool);
  } catch (error) {
    // A managed database may already hold the schema (provisioned out of band,
    // or migrated by another release). A migration that cannot run must not
    // take the whole app down: log it, prove the core tables exist, carry on.
    console.error("[webfold] migration failed:", describeError(error));
    await assertSchemaInPlace(executor);
    console.warn("[webfold] continuing on the schema that is already in place");
  }
}

async function runMigrations(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    // Everything runs in ONE transaction, and the lock is transaction-scoped.
    // Session-level `pg_advisory_lock` is not usable through a transaction-mode
    // connection pooler (Supabase pooler on :6543, PgBouncer, Supavisor), which
    // is exactly how the app reaches Postgres in production.
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(918273645)");
    await client.query(`
      create table if not exists public.app_migrations (
        id text primary key,
        name text not null,
        applied_at timestamptz not null default now()
      )`);

    const applied = await client.query<{ id: string }>("select id from public.app_migrations");
    const done = new Set(applied.rows.map((row) => row.id));

    for (const migration of MIGRATIONS) {
      if (done.has(migration.id)) continue;
      await client.query(migration.sql);
      await client.query("insert into public.app_migrations (id, name) values ($1, $2)", [
        migration.id,
        migration.name,
      ]);
      console.log(`[webfold] applied migration ${migration.id} (${migration.name})`);
    }

    await client.query("commit");
  } catch (error) {
    try {
      await client.query("rollback");
    } catch {
      /* connection already gone */
    }
    throw error;
  } finally {
    client.release();
  }
}

/** Throws unless the tables the app cannot work without are all present. */
async function assertSchemaInPlace(executor: SqlExecutor): Promise<void> {
  const [row] = await executor.query<{ ready: boolean }>(`
    select to_regclass('public.users') is not null
       and to_regclass('public.credentials') is not null
       and to_regclass('public.folders') is not null
       and to_regclass('public.links') is not null
       and to_regclass('public.sessions') is not null
       and to_regclass('public.preferences') is not null as ready`);

  if (!row?.ready) {
    throw new SqlError("The database schema is missing and could not be created.");
  }
}

function describeError(error: unknown): string {
  const candidate = error as { code?: string; message?: string };
  return `${candidate?.code ?? "unknown"}: ${candidate?.message ?? String(error)}`;
}
