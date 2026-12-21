import { closeTab, listTabs, openTab, reorderTabs } from "@/lib/services/workspace-service";
import { ApiError } from "@/lib/errors";
import { z } from "zod";
import { parseInput, readJson } from "@/lib/validation";
import { assertSameOrigin, ok, requireSession, route } from "@/lib/http";

export const dynamic = "force-dynamic";

const openSchema = z.object({ folderId: z.uuid({ error: "Unknown folder." }) });
const closeSchema = z.object({ folderId: z.uuid({ error: "Unknown folder." }) });
const orderSchema = z.object({ ids: z.array(z.uuid()).max(100, "Too many tabs.") });

export const GET = route(async (request: Request) => {
  const { user } = await requireSession(request);
  return ok({ tabs: await listTabs(user.id) });
});

export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const { folderId } = parseInput(openSchema, await readJson(request));
  return ok({ tabs: await openTab(user.id, folderId) });
});

export const PATCH = route(async (request: Request) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const { ids } = parseInput(orderSchema, await readJson(request));
  return ok({ tabs: await reorderTabs(user.id, ids) });
});

export const DELETE = route(async (request: Request) => {
  assertSameOrigin(request);
  const { user } = await requireSession(request);
  const body = parseInput(closeSchema, await readJson(request));
  if (!body.folderId) throw new ApiError("VALIDATION_ERROR", "A folder is required.");
  return ok({ tabs: await closeTab(user.id, body.folderId) });
});
