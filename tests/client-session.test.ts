import { afterEach, describe, expect, it, vi } from "vitest";
import { readTokenFromLocation, stripTokenFromLocation, workspaceUrlWithToken } from "@/lib/client-session";

/** Minimal stand-in for the browser globals these helpers touch. */
function stubWindow(hash: string) {
  const replaceState = vi.fn();
  vi.stubGlobal("window", {
    location: { hash, pathname: "/app", search: "" },
    history: { replaceState },
    localStorage: {
      getItem: () => {
        throw new Error("SecurityError: storage is blocked in this frame");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    },
  });
  return { replaceState };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("token hand-off through the URL fragment", () => {
  it("builds the post-sign-in workspace URL", () => {
    expect(workspaceUrlWithToken("abc")).toBe("/app#t=abc");
    expect(workspaceUrlWithToken(null)).toBe("/app");
  });

  it("reads a 43-character token out of the fragment", () => {
    const token = "A".repeat(43);
    stubWindow(`#t=${token}`);
    expect(readTokenFromLocation()).toBe(token);
  });

  it("ignores malformed or absent fragments", () => {
    stubWindow("#t=short");
    expect(readTokenFromLocation()).toBeNull();
    stubWindow("");
    expect(readTokenFromLocation()).toBeNull();
    stubWindow("#t=");
    expect(readTokenFromLocation()).toBeNull();
  });

  it("strips the fragment with replaceState", () => {
    const { replaceState } = stubWindow("#t=x");
    stripTokenFromLocation();
    expect(replaceState).toHaveBeenCalledWith(null, "", "/app");
  });

  it("survives a frame whose history API throws", () => {
    vi.stubGlobal("window", {
      location: { hash: "#t=x", pathname: "/app", search: "" },
      history: {
        replaceState: () => {
          throw new Error("SecurityError");
        },
      },
    });
    expect(() => stripTokenFromLocation()).not.toThrow();
  });
});
