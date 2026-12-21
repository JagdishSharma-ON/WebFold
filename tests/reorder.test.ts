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

async function createFolder(name: string, parentId?: string) {
  const { POST } = await import("@/app/api/folders/route");
  const result = await call<{ folder: any }>(POST, {
    method: "POST",
    token,
    body: { name, parentId },
  });
  return result.body.data.folder;
}

describe("drag to reorder", () => {
  it("persists the new folder order", async () => {
    const a = await createFolder("A");
    const b = await createFolder("B");
    const c = await createFolder("C");

    const { PATCH } = await import("@/app/api/reorder/route");
    const result = await call<{ folders: any[] }>(PATCH, {
      method: "PATCH",
      token,
      body: { type: "folders", parentId: null, ids: [c.id, a.id, b.id] },
    });

    expect(result.status).toBe(200);
    expect(result.body.data.folders.map((folder) => folder.name)).toEqual(["C", "A", "B"]);

    const workspace = await call<any>((await import("@/app/api/workspace/route")).GET, { token });
    const ordered = [...workspace.body.data.folders].sort((x: any, y: any) => x.sortOrder - y.sortOrder);
    expect(ordered.map((folder: any) => folder.name)).toEqual(["C", "A", "B"]);
  });

  it("only reorders siblings at the same level", async () => {
    const parent = await createFolder("Parent");
    const childA = await createFolder("Child A", parent.id);
    const childB = await createFolder("Child B", parent.id);
    const rootB = await createFolder("Root B");

    const { PATCH } = await import("@/app/api/reorder/route");
    await call(PATCH, {
      method: "PATCH",
      token,
      body: { type: "folders", parentId: parent.id, ids: [childB.id, childA.id] },
    });

    const workspace = await call<any>((await import("@/app/api/workspace/route")).GET, { token });
    const byId = new Map(workspace.body.data.folders.map((f: any) => [f.id, f]));
    expect((byId.get(childB.id) as any).sortOrder).toBe(0);
    expect((byId.get(childA.id) as any).sortOrder).toBe(1);
    expect((byId.get(rootB.id) as any).sortOrder).toBe(1); // untouched
  });

  it("persists link order inside a folder", async () => {
    const folder = await createFolder("Links");
    const { POST: createLink } = await import("@/app/api/links/route");
    const first = await call<{ link: any }>(createLink, {
      method: "POST",
      token,
      body: { folderId: folder.id, name: "First", url: "https://one.example.com" },
    });
    const second = await call<{ link: any }>(createLink, {
      method: "POST",
      token,
      body: { folderId: folder.id, name: "Second", url: "https://two.example.com" },
    });

    const { PATCH } = await import("@/app/api/reorder/route");
    const result = await call<{ links: any[] }>(PATCH, {
      method: "PATCH",
      token,
      body: { type: "links", parentId: folder.id, ids: [second.body.data.link.id, first.body.data.link.id] },
    });

    expect(result.status).toBe(200);
    expect(result.body.data.links.map((link) => link.name)).toEqual(["Second", "First"]);
  });

  it("reorders and closes tabs", async () => {
    const first = await createFolder("First");
    const second = await createFolder("Second");
    const { POST, DELETE } = await import("@/app/api/tabs/route");
    await call(POST, { method: "POST", token, body: { folderId: first.id } });
    await call(POST, { method: "POST", token, body: { folderId: second.id } });

    const { PATCH } = await import("@/app/api/reorder/route");
    const reordered = await call<{ tabs: any[] }>(PATCH, {
      method: "PATCH",
      token,
      body: { type: "tabs", ids: [second.id, first.id] },
    });
    expect(reordered.body.data.tabs.map((tab) => tab.folderId)).toEqual([second.id, first.id]);

    const closed = await call<{ tabs: any[] }>(DELETE, {
      method: "DELETE",
      token,
      body: { folderId: second.id },
    });
    expect(closed.body.data.tabs).toHaveLength(1);
    expect(closed.body.data.tabs[0].folderId).toBe(first.id);
  });

  it("rejects reordering items the user does not own", async () => {
    const mine = await createFolder("Mine");
    const other = await signUpUser("bob", "xyz98");
    const { PATCH } = await import("@/app/api/reorder/route");

    const result = await call(PATCH, {
      method: "PATCH",
      token: other.token,
      body: { type: "folders", parentId: null, ids: [mine.id] },
    });
    expect(result.status).toBe(404);
  });
});
