import { deleteLink, updateLink } from "@/lib/services/link-service";
import { parseInput, readJson, updateLinkSchema } from "@/lib/validation";
import { assertSameOrigin, ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route(async (request: Request, context: Context) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const { id } = await context.params;
  const input = parseInput(updateLinkSchema, await readJson(request));
  const link = await updateLink(user.id, id, input);
  return ok({ link });
});

export const DELETE = route(async (request: Request, context: Context) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const { id } = await context.params;
  await deleteLink(user.id, id);
  return ok({ deletedId: id });
});
