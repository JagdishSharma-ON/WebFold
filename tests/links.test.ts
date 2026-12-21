import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SqlExecutor } from "@/lib/db/types";
import { resourceKind, resourceGlyph, faviconUrl } from "@/lib/resource-icon";
import { call, resetDb, setupTestDb, signUpUser } from "./helpers/api";

let db: SqlExecutor;
let token: string;
let folderId: string;

beforeAll(async () => {
  db = await setupTestDb();
});

beforeEach(async () => {
  await resetDb(db);
  token = (await signUpUser("ana", "abc12")).token!;
  const { POST } = await import("@/app/api/folders/route");
  const folder = await call<{ folder: any }>(POST, {
    method: "POST",
    token,
    body: { name: "School" },
  });
  folderId = folder.body.data.folder.id;
});

async function createLink(body: Record<string, unknown>, as = token) {
  const { POST } = await import("@/app/api/links/route");
  return call<{ link: any }>(POST, { method: "POST", body, token: as });
}

describe("link creation", () => {
  it("creates a link square inside a folder", async () => {
    const result = await createLink({
      folderId,
      name: "Khan Academy",
      url: "https://khanacademy.org",
      color: "#10b981",
    });

    expect(result.status).toBe(201);
    expect(result.body.data.link).toMatchObject({
      folderId,
      name: "Khan Academy",
      url: "https://khanacademy.org",
      color: "#10b981",
      icon: null,
      iconType: "auto",
    });
  });

  it("adds https:// when the scheme is missing", async () => {
    const result = await createLink({ folderId, name: "Example", url: "example.com/page" });
    expect(result.status).toBe(201);
    expect(result.body.data.link.url).toBe("https://example.com/page");
  });

  it("stores an explicit emoji icon", async () => {
    const result = await createLink({
      folderId,
      name: "Lecture",
      url: "https://youtube.com/watch?v=1",
      icon: "🎬",
      iconType: "emoji",
    });
    expect(result.body.data.link.icon).toBe("🎬");
    expect(result.body.data.link.iconType).toBe("emoji");
  });

  it("rejects unsafe or invalid URLs", async () => {
    const javascript = await createLink({ folderId, name: "Bad", url: "javascript:alert(1)" });
    expect(javascript.status).toBe(422);
    expect(javascript.body.error?.fields?.url).toBeDefined();

    const nonsense = await createLink({ folderId, name: "Bad", url: "not a url" });
    expect(nonsense.status).toBe(422);

    const missingName = await createLink({ folderId, name: "  ", url: "https://example.com" });
    expect(missingName.status).toBe(422);
    expect(missingName.body.error?.fields?.name).toBeDefined();
  });

  it("rejects a folder that does not belong to the user", async () => {
    const other = await signUpUser("bob", "xyz98");
    const result = await createLink({ folderId, name: "Peek", url: "https://example.com" }, other.token);
    expect(result.status).toBe(404);
  });

  it("appends new links to the end of the folder", async () => {
    await createLink({ folderId, name: "One", url: "https://one.example.com" });
    const second = await createLink({ folderId, name: "Two", url: "https://two.example.com" });
    expect(second.body.data.link.sortOrder).toBe(1);
  });
});

describe("link updates and deletion", () => {
  it("updates name, colour and icon", async () => {
    const created = await createLink({ folderId, name: "Draft", url: "https://example.com/a.pdf" });
    const { PATCH } = await import("@/app/api/links/[id]/route");

    const patched = await call<{ link: any }>(PATCH, {
      method: "PATCH",
      token,
      params: { id: created.body.data.link.id },
      body: { name: "Final", color: "#f97316", icon: "PDF", iconType: "text" },
    });

    expect(patched.status).toBe(200);
    expect(patched.body.data.link).toMatchObject({
      name: "Final",
      color: "#f97316",
      icon: "PDF",
      iconType: "text",
    });
  });

  it("deletes a link", async () => {
    const created = await createLink({ folderId, name: "Temp", url: "https://example.com" });
    const { DELETE } = await import("@/app/api/links/[id]/route");

    const deleted = await call(DELETE, {
      method: "DELETE",
      token,
      params: { id: created.body.data.link.id },
    });
    expect(deleted.status).toBe(200);

    const workspace = await call<any>((await import("@/app/api/workspace/route")).GET, { token });
    expect(workspace.body.data.links).toHaveLength(0);
  });

  it("returns 404 for links owned by someone else", async () => {
    const created = await createLink({ folderId, name: "Mine", url: "https://example.com" });
    const other = await signUpUser("bob", "xyz98");
    const { DELETE } = await import("@/app/api/links/[id]/route");

    const result = await call(DELETE, {
      method: "DELETE",
      token: other.token,
      params: { id: created.body.data.link.id },
    });
    expect(result.status).toBe(404);
  });
});

describe("automatic icons", () => {
  it("infers the resource type from the URL", () => {
    expect(resourceKind("https://example.com/notes.pdf")).toBe("pdf");
    expect(resourceKind("https://example.com/sheet.xlsx?v=2")).toBe("sheet");
    expect(resourceKind("https://example.com/talk.pptx")).toBe("slides");
    expect(resourceKind("https://example.com/clip.mp4")).toBe("video");
    expect(resourceKind("https://example.com/photo.PNG")).toBe("image");
    expect(resourceKind("https://example.com/bundle.zip")).toBe("archive");
    expect(resourceKind("https://example.com")).toBe("website");
    expect(resourceKind("https://khanacademy.org/math/algebra")).toBe("website");

    expect(resourceGlyph("pdf")).toBe("📕");
    expect(resourceGlyph("video")).toBe("🎞️");
  });

  it("builds a favicon URL for http(s) links only", () => {
    expect(faviconUrl("https://khanacademy.org/x")).toContain("khanacademy.org");
    expect(faviconUrl("ftp://example.com")).toBeNull();
    expect(faviconUrl("nope")).toBeNull();
  });
});
