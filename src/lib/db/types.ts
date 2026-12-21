/**
 * The tiny database abstraction WebFold uses everywhere.
 *
 * Two executors implement it:
 *  - `pg` (node-postgres) against the Supabase Postgres instance in production.
 *  - PGlite (Postgres compiled to WASM) for the automated tests and for the
 *    offline preview mode, so the exact same SQL runs in both places.
 */
export interface SqlExecutor {
  /** Runs a parameterised query and returns the rows. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs `fn` inside a transaction, rolling back when it throws. */
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}

export class SqlError extends Error {
  readonly code?: string;
  readonly detail?: string;
  readonly constraint?: string;

  constructor(message: string, options: { code?: string; detail?: string; constraint?: string } = {}) {
    super(message);
    this.name = "SqlError";
    this.code = options.code;
    this.detail = options.detail;
    this.constraint = options.constraint;
  }
}

/** Postgres error codes we translate into user facing API errors. */
export const PG_UNIQUE_VIOLATION = "23505";
export const PG_CHECK_VIOLATION = "23514";
export const PG_FOREIGN_KEY_VIOLATION = "23503";

export function toSqlError(error: unknown): SqlError {
  if (error instanceof SqlError) return error;
  const candidate = error as { message?: string; code?: string; detail?: string; constraint?: string };
  return new SqlError(candidate?.message ?? "Database error", {
    code: candidate?.code,
    detail: candidate?.detail,
    constraint: candidate?.constraint,
  });
}
