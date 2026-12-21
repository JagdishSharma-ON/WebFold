/**
 * Applies pending migrations to the Supabase database in DATABASE_URL.
 *
 *   DATABASE_URL="postgresql://..." npm run db:migrate
 *
 * The Next.js server also migrates itself on first query, so this script is
 * only needed for CI/deploy pipelines that want to migrate before boot.
 */
import { createPgExecutor } from "../src/lib/db/pg-executor";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}

async function main() {
  const executor = await createPgExecutor(connectionString!);
  const applied = await executor.query<{ id: string; name: string }>(
    "select id, name from public.app_migrations order by id",
  );
  console.log("Migrations applied:");
  for (const row of applied) console.log(`  ✓ ${row.id} — ${row.name}`);
  process.exit(0);
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
