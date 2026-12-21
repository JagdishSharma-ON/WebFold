import { getDb, query } from "@/lib/db";
import { ok, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const started = Date.now();
  const rows = await query<{ now: string }>("select now() as now");
  const { mode } = await getDb();
  return ok({
    status: "ok",
    database: mode,
    latencyMs: Date.now() - started,
    serverTime: rows[0]?.now ?? null,
  });
});
