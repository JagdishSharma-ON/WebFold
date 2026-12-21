/**
 * Writes `supabase/migrations/0001_init.sql` from the TypeScript schema module
 * so the file committed to the repo can never drift from what the app applies.
 *
 *   npm run db:sql
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MIGRATIONS } from "../src/lib/db/schema";

const targetDir = join(process.cwd(), "supabase", "migrations");
mkdirSync(targetDir, { recursive: true });

for (const migration of MIGRATIONS) {
  const file = join(targetDir, `${migration.id}.sql`);
  const header = `-- ${migration.id}: ${migration.name}\n-- Generated from src/lib/db/schema.ts by \`npm run db:sql\`. Do not edit by hand.\n\n`;
  writeFileSync(file, header + migration.sql + "\n", "utf8");
  console.log(`wrote ${file}`);
}
