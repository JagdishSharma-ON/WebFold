import type { SqlExecutor } from "./types";

export type DbMode = "supabase" | "embedded";

type DbHandle = { executor: SqlExecutor; mode: DbMode };

const globalRef = globalThis as typeof globalThis & {
  __webfoldDb?: Promise<DbHandle>;
  __webfoldDbOverride?: SqlExecutor;
};

/**
 * Returns the process wide database handle.
 *
 * - `DATABASE_URL` set  -> real Supabase Postgres (production / staging).
 * - otherwise           -> embedded PGlite Postgres (tests + offline preview).
 */
export function getDb(): Promise<DbHandle> {
  if (globalRef.__webfoldDbOverride) {
    return Promise.resolve({ executor: globalRef.__webfoldDbOverride, mode: "embedded" });
  }
  if (!globalRef.__webfoldDb) {
    globalRef.__webfoldDb = initDb().catch((error) => {
      globalRef.__webfoldDb = undefined;
      throw error;
    });
  }
  return globalRef.__webfoldDb;
}

async function initDb(): Promise<DbHandle> {
  const connectionString = process.env.DATABASE_URL?.trim();

  if (connectionString) {
    const { createPgExecutor } = await import("./pg-executor");
    return { executor: await createPgExecutor(connectionString), mode: "supabase" };
  }

  const { createPgliteExecutor } = await import("./pglite-executor");
  const dataDir = process.env.PGLITE_DIR?.trim() || ".data/pglite";

  if (dataDir !== "memory://") {
    // PGlite only creates its own directory one level deep — make the parents.
    const { mkdir } = await import("node:fs/promises");
    await mkdir(dataDir, { recursive: true });
  }

  return { executor: await createPgliteExecutor(dataDir), mode: "embedded" };
}

/** Used by the test-suite to inject a throwaway database. */
export function setDbForTests(executor: SqlExecutor | undefined): void {
  globalRef.__webfoldDbOverride = executor;
  globalRef.__webfoldDb = undefined;
}

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const { executor } = await getDb();
  return executor.query<T>(sql, params);
}

export async function transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
  const { executor } = await getDb();
  return executor.transaction(fn);
}

export type { SqlExecutor };
