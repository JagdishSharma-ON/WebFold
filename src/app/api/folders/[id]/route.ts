import { deleteFolder, updateFolder } from "@/lib/services/folder-service";
import { parseInput, readJson, updateFolderSchema } from "@/lib/validation";
import { assertSameOrigin, ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route(async (request: Request, context: Context) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const { id } = await context.params;
  const input = parseInput(updateFolderSchema, await readJson(request));
  const folder = await updateFolder(user.id, id, input);
  return ok({ folder });
});

export const DELETE = route(async (request: Request, context: Context) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const { id } = await context.params;
  const result = await deleteFolder(user.id, id);
  return ok(result);
});
