import { createLink } from "@/lib/services/link-service";
import { parseInput, readJson, createLinkSchema } from "@/lib/validation";
import { assertSameOrigin, ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const input = parseInput(createLinkSchema, await readJson(request));
  const link = await createLink(user.id, {
    folderId: input.folderId,
    name: input.name,
    url: input.url,
    color: input.color,
    icon: input.icon ?? null,
    iconType: input.iconType,
  });
  return ok({ link }, 201);
});
