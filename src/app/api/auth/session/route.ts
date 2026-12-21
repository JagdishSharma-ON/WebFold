import { getDb } from "@/lib/db";
import { getPreferences } from "@/lib/services/preference-service";
import { ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async (request: Request) => {
  const { user } = await requireSession(request);
  const [{ mode }, preferences] = await Promise.all([getDb(), getPreferences(user.id)]);
  return ok({ user, preferences, storage: mode });
});
