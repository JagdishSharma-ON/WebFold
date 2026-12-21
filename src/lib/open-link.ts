/**
 * Where a click on a link square should land.
 *
 * A plain click redirects the current tab to the bookmark (what the square
 * promises). A modified click — ⌘/Ctrl/Shift or the middle mouse button —
 * opens it beside the workspace so the folder you were in stays put.
 */

export type LinkTarget = "same-tab" | "new-tab" | "noop";

/** The slice of `window` the navigator touches, injectable so it can be tested. */
export type LinkNavigator = {
  assign(url: string): void;
  open(url?: string | URL, target?: string, features?: string): unknown;
};

/** Same guard the server applies on save: never navigate to `javascript:` & co. */
export function isSafeExternalUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

type ClickModifiers = {
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
};

/** True when the click asked for a second tab instead of a redirect. */
export function wantsNewTab(event: ClickModifiers): boolean {
  if (event.button === 1) return true;
  return Boolean(event.metaKey || event.ctrlKey || event.shiftKey);
}

/** `window` as a LinkNavigator, or null while server rendering. */
function browserNavigator(): LinkNavigator | null {
  if (typeof window === "undefined") return null;
  return {
    assign: (url) => window.location.assign(url),
    open: (url, target, features) => window.open(url, target, features),
  };
}

export function openBookmark(
  url: string,
  options: { newTab?: boolean; navigator?: LinkNavigator | null } = {},
): LinkTarget {
  if (!isSafeExternalUrl(url)) return "noop";

  const target = options.navigator ?? browserNavigator();
  if (!target) return "noop";

  if (options.newTab) {
    target.open(url, "_blank", "noopener,noreferrer");
    return "new-tab";
  }

  target.assign(url);
  return "same-tab";
}
