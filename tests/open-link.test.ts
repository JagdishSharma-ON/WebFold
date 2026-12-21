import { describe, expect, it, vi } from "vitest";
import { isSafeExternalUrl, openBookmark, wantsNewTab, type LinkNavigator } from "@/lib/open-link";

function spyNavigator() {
  const assign = vi.fn();
  const open = vi.fn();
  const navigator: LinkNavigator = { assign, open };
  return { navigator, assign, open };
}

describe("openBookmark", () => {
  it("redirects the current tab on a plain click", () => {
    const { navigator, assign, open } = spyNavigator();
    const result = openBookmark("https://example.com/notes", { navigator });

    expect(result).toBe("same-tab");
    expect(assign).toHaveBeenCalledWith("https://example.com/notes");
    expect(open).not.toHaveBeenCalled();
  });

  it("opens a second tab for a modified click", () => {
    const { navigator, assign, open } = spyNavigator();
    const result = openBookmark("https://example.com/pdf", { navigator, newTab: true });

    expect(result).toBe("new-tab");
    expect(open).toHaveBeenCalledWith("https://example.com/pdf", "_blank", "noopener,noreferrer");
    expect(assign).not.toHaveBeenCalled();
  });

  it("keeps query strings and fragments intact", () => {
    const { navigator, assign } = spyNavigator();
    const url = "https://example.com/search?q=webfold&page=2#results";
    openBookmark(url, { navigator });
    expect(assign).toHaveBeenCalledWith(url);
  });

  it("refuses to navigate to a non-http(s) scheme", () => {
    const { navigator, assign, open } = spyNavigator();
    expect(openBookmark("javascript:alert(1)", { navigator })).toBe("noop");
    expect(openBookmark("data:text/html,<h1>hi</h1>", { navigator, newTab: true })).toBe("noop");
    expect(assign).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("refuses relative or malformed addresses", () => {
    const { navigator, assign } = spyNavigator();
    expect(openBookmark("example.com", { navigator })).toBe("noop");
    expect(openBookmark("", { navigator })).toBe("noop");
    expect(assign).not.toHaveBeenCalled();
  });

  it("does nothing when there is no navigator (server render)", () => {
    expect(typeof window).toBe("undefined");
    expect(openBookmark("https://example.com", {})).toBe("noop");
  });
});

describe("isSafeExternalUrl", () => {
  it("accepts http and https only", () => {
    expect(isSafeExternalUrl("https://example.com")).toBe(true);
    expect(isSafeExternalUrl("http://example.com")).toBe(true);
    expect(isSafeExternalUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeExternalUrl("ftp://example.com")).toBe(false);
  });
});

describe("wantsNewTab", () => {
  it("is false for a plain left click", () => {
    expect(wantsNewTab({ button: 0 })).toBe(false);
    expect(wantsNewTab({})).toBe(false);
  });

  it("is true for modifier and middle clicks", () => {
    expect(wantsNewTab({ button: 0, metaKey: true })).toBe(true);
    expect(wantsNewTab({ button: 0, ctrlKey: true })).toBe(true);
    expect(wantsNewTab({ button: 0, shiftKey: true })).toBe(true);
    expect(wantsNewTab({ button: 1 })).toBe(true);
  });
});
