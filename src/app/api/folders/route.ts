import { createFolder } from "@/lib/services/folder-service";
import { parseInput, readJson, createFolderSchema } from "@/lib/validation";
import { assertSameOrigin, ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const input = parseInput(createFolderSchema, await readJson(request));
  const folder = await createFolder(user.id, input);
  return ok({ folder }, 201);
});
