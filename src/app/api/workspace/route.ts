import { getDb } from "@/lib/db";
import { getWorkspace } from "@/lib/services/workspace-service";
import { ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async (request: Request) => {
  const { user } = await requireSession(request);
  const { mode } = await getDb();
  return ok(await getWorkspace(user.id, mode));
});
