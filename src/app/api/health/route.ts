import { NextResponse } from "next/server";
import { getDb, query } from "@/lib/db";
import { ok, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * A short, credential-free explanation of why the database call failed.
 * The full error goes to the server log; this only travels to the browser so a
 * broken deployment is diagnosable without reading Vercel function logs.
 */
function reasonFor(error: unknown): string {
  const candidate = error as { code?: string; message?: string };
  const raw = `${candidate?.code ? `${candidate.code}: ` : ""}${candidate?.message ?? String(error)}`;
  return raw
    .replace(/postgres(ql)?:\/\/\S+/gi, "postgres://[redacted]")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, "[host]")
    .slice(0, 160);
}

export const GET = route(async () => {
  const started = Date.now();
  try {
    const rows = await query<{ now: string }>("select now() as now");
    const { mode } = await getDb();
    return ok({
      status: "ok",
      database: mode,
      latencyMs: Date.now() - started,
      serverTime: rows[0]?.now ?? null,
    });
  } catch (error) {
    console.error("[webfold] health check failed:", error);
    return NextResponse.json(
      {
        error: {
          code: "DATABASE_UNAVAILABLE",
          message: "We could not reach the database. Please try again.",
          fields: { reason: reasonFor(error) },
        },
      },
      { status: 503 },
    );
  }
});
