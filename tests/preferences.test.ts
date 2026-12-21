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

describe("preferences", () => {
  it("starts from sensible defaults", async () => {
    const { GET } = await import("@/app/api/preferences/route");
    const result = await call<{ preferences: any }>(GET, { token });

    expect(result.status).toBe(200);
    expect(result.body.data.preferences).toMatchObject({
      backgroundColor: "#0b1020",
      backgroundBlur: 0,
      borderStyle: "matte",
      cornerRadius: 20,
      folderLayout: "grid",
      linkLayout: "grid",
      animationStyle: "smooth",
    });
  });

  it("persists theme, layout and animation changes", async () => {
    const { PATCH, GET } = await import("@/app/api/preferences/route");

    const patch = await call<{ preferences: any }>(PATCH, {
      method: "PATCH",
      token,
      body: {
        backgroundColor: "#1e1b4b",
        backgroundBlur: 12,
        borderStyle: "glossy",
        borderColor: "#f472b6",
        borderAlpha: 55,
        accentColor: "#38bdf8",
        cornerRadius: 4,
        folderLayout: "list",
        linkLayout: "compact",
        animationStyle: "bubbly",
        backgroundImage: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
      },
    });
    expect(patch.status).toBe(200);

    // A fresh request (i.e. the next session) must see exactly what was saved.
    const reload = await call<{ preferences: any }>(GET, { token });
    expect(reload.body.data.preferences).toMatchObject({
      backgroundColor: "#1e1b4b",
      backgroundBlur: 12,
      borderStyle: "glossy",
      borderColor: "#f472b6",
      borderAlpha: 55,
      accentColor: "#38bdf8",
      cornerRadius: 4,
      folderLayout: "list",
      linkLayout: "compact",
      animationStyle: "bubbly",
      backgroundImage: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
    });
  });

  it("rejects invalid values instead of storing them", async () => {
    const { PATCH } = await import("@/app/api/preferences/route");

    const badAnimation = await call(PATCH, {
      method: "PATCH",
      token,
      body: { animationStyle: "explosive" },
    });
    expect(badAnimation.status).toBe(422);

    const badBlur = await call(PATCH, { method: "PATCH", token, body: { backgroundBlur: 900 } });
    expect(badBlur.status).toBe(422);

    const badColor = await call(PATCH, { method: "PATCH", token, body: { backgroundColor: "purple" } });
    expect(badColor.status).toBe(422);

    const badImage = await call(PATCH, {
      method: "PATCH",
      token,
      body: { backgroundImage: "https://example.com/cat.png" },
    });
    expect(badImage.status).toBe(422);
  });

  it("can clear the background image", async () => {
    const { PATCH, GET } = await import("@/app/api/preferences/route");
    await call(PATCH, {
      method: "PATCH",
      token,
      body: { backgroundImage: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==" },
    });
    await call(PATCH, { method: "PATCH", token, body: { backgroundImage: null } });

    const reload = await call<{ preferences: any }>(GET, { token });
    expect(reload.body.data.preferences.backgroundImage).toBeNull();
  });

  it("keeps preferences separate per user", async () => {
    const other = await signUpUser("bob", "xyz98");
    const { PATCH, GET } = await import("@/app/api/preferences/route");

    await call(PATCH, { method: "PATCH", token, body: { animationStyle: "instant" } });
    const bobs = await call<{ preferences: any }>(GET, { token: other.token });

    expect(bobs.body.data.preferences.animationStyle).toBe("smooth");
  });

  it("saves an uploaded avatar", async () => {
    const { PATCH } = await import("@/app/api/profile/route");
    const avatar = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ==";

    const result = await call<{ user: any }>(PATCH, {
      method: "PATCH",
      token,
      body: { avatarUrl: avatar },
    });
    expect(result.status).toBe(200);
    expect(result.body.data.user.avatarUrl).toBe(avatar);

    const session = await call<any>((await import("@/app/api/auth/session/route")).GET, { token });
    expect(session.body.data.user.avatarUrl).toBe(avatar);
  });
});
