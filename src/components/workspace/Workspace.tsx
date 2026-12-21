"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  clearStoredToken,
  readTokenFromLocation,
  storeToken,
  stripTokenFromLocation,
} from "@/lib/client-session";
import { LogoMark, Wordmark } from "@/components/ui/Logo";
import { openBookmark } from "@/lib/open-link";
import { themeStyle, gridTemplate } from "@/lib/theme";
import type { Folder, LinkItem, Preferences, PublicUser, Tab, WorkspacePayload } from "@/lib/models";
import { TabStrip } from "./TabStrip";
import { ProfileMenu } from "./ProfileMenu";
import { CreateTile, SquareTile, type TileDescriptor } from "./SquareTile";
import { SettingsPanel } from "./SettingsPanel";
import {
  ConfirmDialog,
  FolderDialog,
  LinkDialog,
  type FolderDraft,
  type LinkDraft,
} from "./dialogs";
import { ToastStack, type Toast } from "./ToastStack";

type DialogState =
  | { kind: "none" }
  | { kind: "createFolder"; parentId: string | null }
  | { kind: "editFolder"; folder: Folder }
  | { kind: "createLink"; folderId: string }
  | { kind: "editLink"; link: LinkItem }
  | { kind: "confirmFolderDelete"; folder: Folder };

type SaveState = "idle" | "saving" | "saved" | "error";

const byOrder = (a: { sortOrder: number; createdAt: string }, b: { sortOrder: number; createdAt: string }) =>
  a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt);

export function Workspace({ initial }: { initial: WorkspacePayload }) {
  // If the cookie path server-rendered this page, a token fragment may still be
  // in the URL from the sign-in hop: keep it (it doubles as the fallback
  // credential) and remove it from the address bar.
  useEffect(() => {
    const fromFragment = readTokenFromLocation();
    if (fromFragment) storeToken(fromFragment);
    stripTokenFromLocation();
  }, []);

  const [user, setUser] = useState<PublicUser>(initial.user);
  const [preferences, setPreferences] = useState<Preferences>(initial.preferences);
  const [folders, setFolders] = useState<Folder[]>(initial.folders);
  const [links, setLinks] = useState<LinkItem[]>(initial.links);
  const [tabs, setTabs] = useState<Tab[]>(initial.tabs);

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ kind: "none" });
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [savingDialog, setSavingDialog] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [exiting, setExiting] = useState<string[]>([]);
  const [drag, setDrag] = useState<{ kind: "folder" | "link"; id: string } | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const prefsTimer = useRef<number | undefined>(undefined);
  const pendingPatch = useRef<Partial<Preferences>>({});

  /* ------------------------------------------------------------------ */
  /* Toasts + shared error handling                                     */
  /* ------------------------------------------------------------------ */
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
  }, []);

  const handleError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiClientError && error.status === 401) {
        window.location.replace("/login");
        return "Your session ended — please sign in again.";
      }
      return error instanceof ApiClientError ? error.message : "Something went wrong. Please try again.";
    },
    [],
  );

  /* ------------------------------------------------------------------ */
  /* Navigation                                                         */
  /* ------------------------------------------------------------------ */
  const navigate = useCallback(
    (folderId: string | null) => {
      setCurrentId(folderId);
      const url = folderId ? `/app?folder=${encodeURIComponent(folderId)}` : "/app";
      window.history.replaceState(null, "", url);
      if (folderId && !tabs.some((tab) => tab.folderId === folderId)) {
        setTabs((prev) => [...prev, { folderId, sortOrder: prev.length }]);
        apiFetch<{ tabs: Tab[] }>("/api/tabs", {
          method: "POST",
          body: JSON.stringify({ folderId }),
        })
          .then((result) => setTabs(result.tabs))
          .catch(() => {
            /* the tab strip is a convenience — ignore failures */
          });
      }
    },
    [tabs],
  );

  // Restore the folder from the URL on first paint (deep links / refresh).
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("folder");
    if (fromUrl && initial.folders.some((folder) => folder.id === fromUrl)) {
      setCurrentId(fromUrl);
      if (!initial.tabs.some((tab) => tab.folderId === fromUrl)) {
        setTabs((prev) => [...prev, { folderId: fromUrl, sortOrder: prev.length }]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If the open folder disappears, fall back to its parent.
  useEffect(() => {
    if (!currentId) return;
    if (!folders.some((folder) => folder.id === currentId)) {
      navigate(null);
    }
  }, [folders, currentId, navigate]);

  /* ------------------------------------------------------------------ */
  /* Derived view state                                                 */
  /* ------------------------------------------------------------------ */
  const folderMap = useMemo(() => new Map(folders.map((folder) => [folder.id, folder])), [folders]);
  const currentFolder = currentId ? folderMap.get(currentId) ?? null : null;

  const visibleFolders = useMemo(
    () => folders.filter((folder) => folder.parentId === currentId).sort(byOrder),
    [folders, currentId],
  );
  const visibleLinks = useMemo(
    () => links.filter((link) => link.folderId === currentId).sort(byOrder),
    [links, currentId],
  );

  const path = useMemo(() => {
    const trail: Folder[] = [];
    let cursor = currentFolder;
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor.id)) {
      guard.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parentId ? folderMap.get(cursor.parentId) ?? null : null;
    }
    return trail;
  }, [currentFolder, folderMap]);

  /* ------------------------------------------------------------------ */
  /* Folder + link mutations                                            */
  /* ------------------------------------------------------------------ */
  async function submitFolder(draft: FolderDraft) {
    setSavingDialog(true);
    setDialogError(null);
    try {
      if (dialog.kind === "createFolder") {
        const result = await apiFetch<{ folder: Folder }>("/api/folders", {
          method: "POST",
          body: JSON.stringify({ ...draft, parentId: dialog.parentId }),
        });
        setFolders((prev) => [...prev, result.folder]);
        pushToast(`“${result.folder.name}” created`, "success");
      } else if (dialog.kind === "editFolder") {
        const result = await apiFetch<{ folder: Folder }>(`/api/folders/${dialog.folder.id}`, {
          method: "PATCH",
          body: JSON.stringify(draft),
        });
        setFolders((prev) => prev.map((folder) => (folder.id === result.folder.id ? result.folder : folder)));
      }
      setDialog({ kind: "none" });
    } catch (error) {
      setDialogError(handleError(error));
    } finally {
      setSavingDialog(false);
    }
  }

  async function submitLink(draft: LinkDraft) {
    setSavingDialog(true);
    setDialogError(null);
    try {
      if (dialog.kind === "createLink") {
        const result = await apiFetch<{ link: LinkItem }>("/api/links", {
          method: "POST",
          body: JSON.stringify({ ...draft, folderId: dialog.folderId }),
        });
        setLinks((prev) => [...prev, result.link]);
        pushToast(`“${result.link.name}” added`, "success");
      } else if (dialog.kind === "editLink") {
        const result = await apiFetch<{ link: LinkItem }>(`/api/links/${dialog.link.id}`, {
          method: "PATCH",
          body: JSON.stringify(draft),
        });
        setLinks((prev) => prev.map((link) => (link.id === result.link.id ? result.link : link)));
      }
      setDialog({ kind: "none" });
    } catch (error) {
      setDialogError(handleError(error));
    } finally {
      setSavingDialog(false);
    }
  }

  const exitDelay = preferences.animationStyle === "instant" ? 0 : preferences.animationStyle === "bubbly" ? 240 : 170;

  function markExiting(ids: string[]) {
    setExiting((prev) => [...prev, ...ids]);
  }

  async function deleteLinkItem(link: LinkItem) {
    markExiting([link.id]);
    try {
      await apiFetch(`/api/links/${link.id}`, { method: "DELETE" });
      window.setTimeout(() => {
        setLinks((prev) => prev.filter((item) => item.id !== link.id));
        setExiting((prev) => prev.filter((id) => id !== link.id));
      }, exitDelay);
      pushToast(`“${link.name}” deleted`, "info");
    } catch (error) {
      setExiting((prev) => prev.filter((id) => id !== link.id));
      pushToast(handleError(error)!, "error");
    }
  }

  function collectSubtree(folderId: string): string[] {
    const collected = [folderId];
    let frontier = [folderId];
    while (frontier.length) {
      const next = folders.filter((folder) => folder.parentId && frontier.includes(folder.parentId)).map((f) => f.id);
      collected.push(...next);
      frontier = next;
    }
    return collected;
  }

  async function performDeleteFolder(folder: Folder) {
    const ids = collectSubtree(folder.id);
    markExiting(ids);
    setDialog({ kind: "none" });
    try {
      await apiFetch(`/api/folders/${folder.id}`, { method: "DELETE" });
      window.setTimeout(() => {
        setFolders((prev) => prev.filter((item) => !ids.includes(item.id)));
        setLinks((prev) => prev.filter((item) => !ids.includes(item.folderId)));
        setTabs((prev) => prev.filter((tab) => !ids.includes(tab.folderId)));
        setExiting((prev) => prev.filter((id) => !ids.includes(id)));
      }, exitDelay);
      pushToast(`“${folder.name}” deleted`, "info");
    } catch (error) {
      setExiting((prev) => prev.filter((id) => !ids.includes(id)));
      pushToast(handleError(error)!, "error");
    }
  }

  function requestDeleteFolder(folder: Folder) {
    const hasChildren = folders.some((item) => item.parentId === folder.id) || links.some((l) => l.folderId === folder.id);
    if (hasChildren) {
      setDialog({ kind: "confirmFolderDelete", folder });
      return;
    }
    void performDeleteFolder(folder);
  }

  /* ------------------------------------------------------------------ */
  /* Reordering                                                         */
  /* ------------------------------------------------------------------ */
  async function persistOrder(kind: "folders" | "links", ids: string[]) {
    if (kind === "folders") {
      setFolders((prev) =>
        prev.map((folder) =>
          ids.includes(folder.id) ? { ...folder, sortOrder: ids.indexOf(folder.id) } : folder,
        ),
      );
    } else {
      setLinks((prev) =>
        prev.map((link) => (ids.includes(link.id) ? { ...link, sortOrder: ids.indexOf(link.id) } : link)),
      );
    }

    try {
      await apiFetch("/api/reorder", {
        method: "PATCH",
        body: JSON.stringify({ type: kind, parentId: currentId, ids }),
      });
    } catch (error) {
      pushToast(handleError(error)!, "error");
    }
  }

  function dropOnTile(kind: "folder" | "link", targetId: string) {
    const source = drag;
    setDrag(null);
    setDragOver(null);
    if (!source || source.kind !== kind || source.id === targetId) return;

    const list = kind === "folder" ? visibleFolders : visibleLinks;
    const ids = list.map((item) => item.id);
    const from = ids.indexOf(source.id);
    const to = ids.indexOf(targetId);
    if (from === -1 || to === -1) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    void persistOrder(kind === "folder" ? "folders" : "links", ids);
  }

  async function reorderTabs(ids: string[]) {
    setTabs((prev) => [...prev].sort((a, b) => ids.indexOf(a.folderId) - ids.indexOf(b.folderId)));
    try {
      const result = await apiFetch<{ tabs: Tab[] }>("/api/reorder", {
        method: "PATCH",
        body: JSON.stringify({ type: "tabs", ids }),
      });
      setTabs(result.tabs);
    } catch (error) {
      pushToast(handleError(error)!, "error");
    }
  }

  async function closeTab(folderId: string) {
    setTabs((prev) => prev.filter((tab) => tab.folderId !== folderId));
    if (currentId === folderId) {
      const remaining = tabs.filter((tab) => tab.folderId !== folderId);
      const fallback = remaining[remaining.length - 1]?.folderId ?? null;
      navigate(fallback && folders.some((f) => f.id === fallback) ? fallback : null);
    }
    try {
      const result = await apiFetch<{ tabs: Tab[] }>("/api/tabs", {
        method: "DELETE",
        body: JSON.stringify({ folderId }),
      });
      setTabs(result.tabs);
    } catch {
      /* tab strip is cosmetic — a stale tab is harmless */
    }
  }

  /* ------------------------------------------------------------------ */
  /* Preferences (debounced autosave)                                   */
  /* ------------------------------------------------------------------ */
  const updatePreferences = useCallback(
    (patch: Partial<Preferences>) => {
      setPreferences((prev) => ({ ...prev, ...patch }));
      pendingPatch.current = { ...pendingPatch.current, ...patch };
      setSaveState("saving");
      window.clearTimeout(prefsTimer.current);

      prefsTimer.current = window.setTimeout(async () => {
        const body = pendingPatch.current;
        pendingPatch.current = {};
        try {
          const result = await apiFetch<{ preferences: Preferences }>("/api/preferences", {
            method: "PATCH",
            body: JSON.stringify(body),
          });
          setPreferences(result.preferences);
          setSaveState("saved");
          window.setTimeout(() => setSaveState((value) => (value === "saved" ? "idle" : value)), 1800);
        } catch (error) {
          setSaveState("error");
          pushToast(handleError(error)!, "error");
        }
      }, 420);
    },
    [handleError, pushToast],
  );

  async function updateAvatar(dataUrl: string | null) {
    try {
      const result = await apiFetch<{ user: PublicUser }>("/api/profile", {
        method: "PATCH",
        body: JSON.stringify({ avatarUrl: dataUrl }),
      });
      setUser(result.user);
      pushToast(dataUrl ? "Profile picture updated" : "Profile picture removed", "success");
    } catch (error) {
      pushToast(handleError(error)!, "error");
    }
  }

  async function logOut() {
    setLoggingOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST", body: JSON.stringify({}) });
    } catch {
      /* even if the request fails we drop the local session view */
    }
    clearStoredToken();
    // Hard navigation so no cached router state can resurrect the workspace.
    window.location.replace("/");
  }

  /* ------------------------------------------------------------------ */
  /* Render helpers                                                     */
  /* ------------------------------------------------------------------ */
  const folderTile = (folder: Folder, index: number): TileDescriptor => ({
    id: folder.id,
    kind: "folder",
    name: folder.name,
    color: folder.color,
    icon: folder.icon,
    iconType: "emoji",
  });

  const linkTile = (link: LinkItem): TileDescriptor => ({
    id: link.id,
    kind: "link",
    name: link.name,
    color: link.color,
    icon: link.icon,
    iconType: link.iconType,
    url: link.url,
  });

  const counts = `${visibleFolders.length} ${visibleFolders.length === 1 ? "category" : "categories"} · ${
    visibleLinks.length
  } ${visibleLinks.length === 1 ? "link" : "links"}`;

  return (
    <div
      data-anim={preferences.animationStyle}
      data-border={preferences.borderStyle}
      style={themeStyle(preferences)}
      className="relative min-h-dvh"
    >
      {/* Background */}
      <div className="wf-backdrop" aria-hidden="true">
        {preferences.backgroundImage ? (
          <div
            className="wf-backdrop__image"
            style={{
              backgroundImage: `url(${preferences.backgroundImage})`,
              filter: preferences.backgroundBlur > 0 ? `blur(${preferences.backgroundBlur}px)` : undefined,
            }}
          />
        ) : null}
        <div className="wf-backdrop__glow" />
        <div className="wf-backdrop__scrim" />
      </div>

      <div className="relative z-10 flex min-h-dvh flex-col">
        {/* Header */}
        <header
          className="sticky top-0 z-30 border-b border-white/10"
          style={{
            background: "var(--wf-bg)",
          }}
        >
          <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-3 py-2 sm:px-5">
            <button
              type="button"
              onClick={() => navigate(null)}
              className="flex shrink-0 items-center gap-2 rounded-xl px-1 py-1 text-left transition hover:opacity-90"
              aria-label="Go to WebFold home"
            >
              <LogoMark className="h-8 w-8 !rounded-[8px]" />
              <Wordmark className="hidden sm:block" />
            </button>

            <div className="min-w-0 flex-1 px-1">
              <TabStrip
                tabs={tabs}
                folders={folders}
                currentId={currentId}
                onNavigate={navigate}
                onClose={closeTab}
                onReorder={reorderTabs}
              />
            </div>

            <ProfileMenu
              user={user}
              onSettings={() => setSettingsOpen(true)}
              onLogOut={logOut}
              loggingOut={loggingOut}
            />
          </div>
        </header>

        {/* Workspace */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-24 pt-4 sm:px-5 sm:pt-6">
          <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-xs text-white/45">
            <button type="button" onClick={() => navigate(null)} className="rounded px-1 py-0.5 hover:bg-white/10 hover:text-white">
              Home
            </button>
            {path.map((folder) => (
              <span key={folder.id} className="flex items-center gap-1">
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={() => navigate(folder.id)}
                  className={`rounded px-1 py-0.5 hover:bg-white/10 hover:text-white ${
                    folder.id === currentId ? "text-white" : ""
                  }`}
                >
                  {folder.name}
                </button>
              </span>
            ))}
          </nav>

          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[22px] font-semibold tracking-[-0.02em] sm:text-[26px]">
                {currentFolder ? currentFolder.name : "Your WebFold"}
              </h1>
              <p className="mt-1 text-[12px] text-white/40">
                {counts}
                {initial.storage === "embedded" ? (
                  <span className="ml-2 rounded-full border border-white/15 px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] text-white/40">
                    local database
                  </span>
                ) : null}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setDialogError(null);
                  setDialog({ kind: "createFolder", parentId: currentId });
                }}
                className="wf-btn wf-btn--secondary"
              >
                + Category
              </button>
              {currentFolder ? (
                <button
                  type="button"
                  onClick={() => {
                    setDialogError(null);
                    setDialog({ kind: "createLink", folderId: currentFolder.id });
                  }}
                  className="wf-btn wf-btn--primary"
                >
                  + Link
                </button>
              ) : null}
            </div>
          </div>

          {/* Categories */}
          <div className="mb-6">
            {visibleFolders.length ? (
              <h2 className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/30">Categories</h2>
            ) : null}
            <div className="grid gap-3" style={{ gridTemplateColumns: gridTemplate(preferences.folderLayout) }}>
              {visibleFolders.map((folder, index) => (
                <SquareTile
                  key={folder.id}
                  tile={folderTile(folder, index)}
                  index={index}
                  layout={preferences.folderLayout}
                  exiting={exiting.includes(folder.id)}
                  dragTarget={dragOver === folder.id}
                  dragging={drag?.id === folder.id}
                  onOpen={() => navigate(folder.id)}
                  onDelete={() => requestDeleteFolder(folder)}
                  onEdit={() => {
                    setDialogError(null);
                    setDialog({ kind: "editFolder", folder });
                  }}
                  onDragStart={() => setDrag({ kind: "folder", id: folder.id })}
                  onDragOver={() => setDragOver(folder.id)}
                  onDrop={() => dropOnTile("folder", folder.id)}
                  onDragEnd={() => {
                    setDrag(null);
                    setDragOver(null);
                  }}
                />
              ))}

              <CreateTile
                label={currentFolder ? "New category" : "Create a new category"}
                hint={currentFolder ? `Inside ${currentFolder.name}` : "Start here, then nest as deep as you like"}
                layout={preferences.folderLayout}
                variant={visibleFolders.length ? "ghost" : "primary"}
                onClick={() => {
                  setDialogError(null);
                  setDialog({ kind: "createFolder", parentId: currentId });
                }}
              />
            </div>
          </div>

          {/* Links (inside a folder only) */}
          {currentFolder ? (
            <div>
              {visibleLinks.length ? (
                <h2 className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/30">Links</h2>
              ) : null}
              <div className="grid gap-3" style={{ gridTemplateColumns: gridTemplate(preferences.linkLayout) }}>
                {visibleLinks.map((link, index) => (
                  <SquareTile
                    key={link.id}
                    tile={linkTile(link)}
                    index={index}
                    layout={preferences.linkLayout}
                    exiting={exiting.includes(link.id)}
                    dragTarget={dragOver === link.id}
                    dragging={drag?.id === link.id}
                    // Plain click redirects this tab to the bookmark; ⌘/Ctrl/Shift/middle click opens a new one.
                    onOpen={({ newTab }) => openBookmark(link.url, { newTab })}
                    onDelete={() => void deleteLinkItem(link)}
                    onEdit={() => {
                      setDialogError(null);
                      setDialog({ kind: "editLink", link });
                    }}
                    onDragStart={() => setDrag({ kind: "link", id: link.id })}
                    onDragOver={() => setDragOver(link.id)}
                    onDrop={() => dropOnTile("link", link.id)}
                    onDragEnd={() => {
                      setDrag(null);
                      setDragOver(null);
                    }}
                  />
                ))}

                <CreateTile
                  label="Add a link"
                  hint={visibleLinks.length ? undefined : "A site, PDF, document — anything with a URL"}
                  layout={preferences.linkLayout}
                  variant={visibleLinks.length ? "ghost" : "primary"}
                  onClick={() => {
                    setDialogError(null);
                    setDialog({ kind: "createLink", folderId: currentFolder.id });
                  }}
                />
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-white/30">
              Open a category to add links inside it. Drag squares to reorder, hover a square to delete it.
            </p>
          )}
        </main>
      </div>

      {/* Dialogs */}
      <FolderDialog
        open={dialog.kind === "createFolder" || dialog.kind === "editFolder"}
        mode={dialog.kind === "editFolder" ? "edit" : "create"}
        initial={dialog.kind === "editFolder" ? dialog.folder : null}
        parentName={
          dialog.kind === "createFolder"
            ? dialog.parentId
              ? folderMap.get(dialog.parentId)?.name ?? null
              : null
            : currentFolder?.name ?? null
        }
        pending={savingDialog}
        serverError={dialogError}
        onClose={() => setDialog({ kind: "none" })}
        onSubmit={submitFolder}
      />

      <LinkDialog
        open={dialog.kind === "createLink" || dialog.kind === "editLink"}
        mode={dialog.kind === "editLink" ? "edit" : "create"}
        initial={dialog.kind === "editLink" ? dialog.link : null}
        folderName={
          dialog.kind === "createLink" ? folderMap.get(dialog.folderId)?.name ?? null : currentFolder?.name ?? null
        }
        pending={savingDialog}
        serverError={dialogError}
        onClose={() => setDialog({ kind: "none" })}
        onSubmit={submitLink}
      />

      <ConfirmDialog
        open={dialog.kind === "confirmFolderDelete"}
        title="Delete this category?"
        description={
          dialog.kind === "confirmFolderDelete"
            ? `“${dialog.folder.name}” and everything inside it — nested categories and links — will be deleted. This cannot be undone.`
            : ""
        }
        pending={false}
        onClose={() => setDialog({ kind: "none" })}
        onConfirm={() => {
          if (dialog.kind === "confirmFolderDelete") void performDeleteFolder(dialog.folder);
        }}
      />

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        preferences={preferences}
        user={user}
        saveState={saveState}
        onPreferences={updatePreferences}
        onAvatar={updateAvatar}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
