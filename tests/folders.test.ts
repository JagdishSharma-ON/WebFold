import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SqlExecutor } from "@/lib/db/types";
import { call, resetDb, setupTestDb, signUpUser } from "./helpers/api";

let db: SqlExecutor;
let token: string;

beforeAll(async () => {
  db = await setupTestDb();
});

beforeEach(async () => {
  await resetDb(db);
  token = (await signUpUser("ana", "abc12")).token!;
});

async function createFolder(body: Record<string, unknown>, as = token) {
  const { POST } = await import("@/app/api/folders/route");
  return call<{ folder: any }>(POST, { method: "POST", body, token: as });
}

describe("folder nesting", () => {
  it("nests folders without limit: School > Subjects > Mathematics", async () => {
    const school = await createFolder({ name: "School", icon: "🎓", color: "#6366f1" });
    expect(school.status).toBe(201);

    const subjects = await createFolder({
      name: "Subjects",
      parentId: school.body.data.folder.id,
      icon: "📚",
    });
    const maths = await createFolder({
      name: "Mathematics",
      parentId: subjects.body.data.folder.id,
      icon: "🧮",
    });
    expect(maths.status).toBe(201);

    const workspace = await call<any>((await import("@/app/api/workspace/route")).GET, { token });
    const folders = workspace.body.data.folders;

    expect(folders).toHaveLength(3);
    expect(folders.find((f: any) => f.name === "Mathematics").parentId).toBe(subjects.body.data.folder.id);
    expect(folders.find((f: any) => f.name === "Subjects").parentId).toBe(school.body.data.folder.id);
    expect(folders.find((f: any) => f.name === "School").parentId).toBeNull();
  });

  it("assigns incremental sort_order per level", async () => {
    await createFolder({ name: "One" });
    await createFolder({ name: "Two" });
    const third = await createFolder({ name: "Three" });

    const workspace = await call<any>((await import("@/app/api/workspace/route")).GET, { token });
    const orders = workspace.body.data.folders.map((folder: any) => folder.sortOrder).sort();
    expect(orders).toEqual([0, 1, 2]);
    expect(third.body.data.folder.sortOrder).toBe(2);
  });

  it("rejects a duplicate name in the same parent but allows it elsewhere", async () => {
    const first = await createFolder({ name: "School" });
    const duplicate = await createFolder({ name: "school" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error?.code).toBe("CONFLICT");

    const nested = await createFolder({ name: "School", parentId: first.body.data.folder.id });
    expect(nested.status).toBe(201);
  });

  it("rejects an unknown parent folder", async () => {
    const result = await createFolder({
      name: "Orphan",
      parentId: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.status).toBe(404);
    expect(result.body.error?.code).toBe("NOT_FOUND");
  });

  it("refuses to move a folder inside itself (tree guard)", async () => {
    const parent = await createFolder({ name: "Parent" });
    const child = await createFolder({ name: "Child", parentId: parent.body.data.folder.id });

    const { PATCH } = await import("@/app/api/folders/[id]/route");
    const cycle = await call(PATCH, {
      method: "PATCH",
      token,
      params: { id: parent.body.data.folder.id },
      body: { parentId: child.body.data.folder.id },
    });
    expect(cycle.status).toBe(422);
  });
});

describe("folder updates and deletion", () => {
  it("renames and recolours a folder", async () => {
    const created = await createFolder({ name: "School" });
    const { PATCH } = await import("@/app/api/folders/[id]/route");

    const patched = await call<{ folder: any }>(PATCH, {
      method: "PATCH",
      token,
      params: { id: created.body.data.folder.id },
      body: { name: "University", color: "#ec4899", icon: "🏛️" },
    });

    expect(patched.status).toBe(200);
    expect(patched.body.data.folder.name).toBe("University");
    expect(patched.body.data.folder.color).toBe("#ec4899");
    expect(patched.body.data.folder.icon).toBe("🏛️");
  });

  it("deletes a folder together with its subtree, links and tabs", async () => {
    const school = await createFolder({ name: "School" });
    const subjects = await createFolder({ name: "Subjects", parentId: school.body.data.folder.id });

    const { POST: createLink } = await import("@/app/api/links/route");
    await call(createLink, {
      method: "POST",
      token,
      body: {
        folderId: subjects.body.data.folder.id,
        name: "Notes",
        url: "https://example.com/notes.pdf",
      },
    });

    const { POST: openTab } = await import("@/app/api/tabs/route");
    await call(openTab, {
      method: "POST",
      token,
      body: { folderId: subjects.body.data.folder.id },
    });

    const { DELETE } = await import("@/app/api/folders/[id]/route");
    const deleted = await call<{ deletedIds: string[] }>(DELETE, {
      method: "DELETE",
      token,
      params: { id: school.body.data.folder.id },
    });

    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deletedIds).toHaveLength(2);

    const workspace = await call<any>((await import("@/app/api/workspace/route")).GET, { token });
    expect(workspace.body.data.folders).toHaveLength(0);
    expect(workspace.body.data.links).toHaveLength(0);
    expect(workspace.body.data.tabs).toHaveLength(0);
  });

  it("returns 404 when deleting a folder that does not exist", async () => {
    const { DELETE } = await import("@/app/api/folders/[id]/route");
    const result = await call(DELETE, {
      method: "DELETE",
      token,
      params: { id: "11111111-1111-4111-8111-111111111111" },
    });
    expect(result.status).toBe(404);
  });
});

describe("ownership", () => {
  it("keeps one user's folders invisible and untouchable to another", async () => {
    const mine = await createFolder({ name: "Private" });
    const other = await signUpUser("bob", "xyz98");

    const workspace = await call<any>((await import("@/app/api/workspace/route")).GET, {
      token: other.token,
    });
    expect(workspace.body.data.folders).toHaveLength(0);

    const { DELETE } = await import("@/app/api/folders/[id]/route");
    const stolen = await call(DELETE, {
      method: "DELETE",
      token: other.token,
      params: { id: mine.body.data.folder.id },
    });
    expect(stolen.status).toBe(404);

    const nested = await createFolder(
      { name: "Intruder", parentId: mine.body.data.folder.id },
      other.token,
    );
    expect(nested.status).toBe(404);
  });

  it("requires a session for every folder endpoint", async () => {
    const { POST } = await import("@/app/api/folders/route");
    const result = await call(POST, { method: "POST", body: { name: "Nope" } });
    expect(result.status).toBe(401);
  });
});
