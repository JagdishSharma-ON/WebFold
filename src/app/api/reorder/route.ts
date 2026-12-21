import { reorderFolders } from "@/lib/services/folder-service";
import { reorderLinks } from "@/lib/services/link-service";
import { reorderTabs } from "@/lib/services/workspace-service";
import { parseInput, readJson, reorderSchema } from "@/lib/validation";
import { ApiError } from "@/lib/errors";
import { assertSameOrigin, ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Persists a drag-to-reorder result.
 *  - type "folders": `parentId` is the parent folder (null for top level)
 *  - type "links":   `parentId` is the folder that owns the links
 *  - type "tabs":    `ids` are the folder ids of the tab strip, in new order
 */
export const PATCH = route(async (request: Request) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const input = parseInput(reorderSchema, await readJson(request));

  if (input.type === "folders") {
    const folders = await reorderFolders(user.id, input.parentId ?? null, input.ids);
    return ok({ folders });
  }

  if (input.type === "links") {
    if (!input.parentId) {
      throw new ApiError("VALIDATION_ERROR", "Links must be reordered inside a folder.", {
        fields: { parentId: "A folder is required." },
      });
    }
    const links = await reorderLinks(user.id, input.parentId, input.ids);
    return ok({ links });
  }

  const tabs = await reorderTabs(user.id, input.ids);
  return ok({ tabs });
});
