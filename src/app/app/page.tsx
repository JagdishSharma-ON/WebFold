import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Workspace } from "@/components/workspace/Workspace";
import { findSession, SESSION_COOKIE } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getWorkspace } from "@/lib/services/workspace-service";

export const dynamic = "force-dynamic";

export default async function WorkspacePage() {
  // Server-side guard: without a valid session row the workspace never renders.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await findSession(token);
  if (!session) redirect("/login");

  const { mode } = await getDb();
  const payload = await getWorkspace(session.user.id, mode);
  return <Workspace initial={payload} />;
}
