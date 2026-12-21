import { updateAvatar } from "@/lib/services/preference-service";
import { parseInput, readJson, profileSchema } from "@/lib/validation";
import { assertSameOrigin, ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const PATCH = route(async (request: Request) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const input = parseInput(profileSchema, await readJson(request));
  return ok({ user: await updateAvatar(user.id, input.avatarUrl ?? null) });
});
