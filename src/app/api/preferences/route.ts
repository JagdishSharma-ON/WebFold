import { getPreferences, updatePreferences } from "@/lib/services/preference-service";
import { parseInput, readJson, preferencesSchema } from "@/lib/validation";
import { assertSameOrigin, ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async (request: Request) => {
  const { user } = await requireSession(request);
  return ok({ preferences: await getPreferences(user.id) });
});

export const PATCH = route(async (request: Request) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const patch = parseInput(preferencesSchema, await readJson(request));
  return ok({ preferences: await updatePreferences(user.id, patch) });
});
