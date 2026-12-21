# WebFold

A personal bookmark organiser: one username, one 5-character PIN, and an unlimited tree of folders and
link squares — in a flat, monochrome interface whose colours, borders, radius and motion are yours to set.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · Supabase Postgres (`pg`) ·
embedded PGlite for offline/CI · bcrypt PIN hashing · Vitest.

---

## Contents

1. [What it does](#what-it-does)
2. [Architecture](#architecture)
3. [Getting started](#getting-started)
4. [Environment variables](#environment-variables)
5. [Supabase setup](#supabase-setup)
6. [Scripts](#scripts)
7. [Testing](#testing)
8. [API reference](#api-reference)
9. [Data model](#data-model)
10. [Design decisions](#design-decisions)
11. [Deployment](#deployment)
12. [Limitations](#limitations)

---

## What it does

**Accounts**

- Sign-up at `/` (username + 5-character PIN + confirmation), log-in at `/login`.
- Usernames are case-insensitive: `Ana`, `ana` and `ANA` are the same account — normalised to lowercase in
  the API layer *and* enforced by a `CHECK` constraint in the database.
- The PIN is hashed with **bcrypt** (cost 10). The `credentials.pin_hash` column has a `CHECK` constraint
  that only accepts a bcrypt digest, so a plaintext PIN cannot be stored even by a future bug.
- A wrong username and a wrong PIN return the same generic error and take a comparable amount of time.
- Sessions live in the database and the browser only holds an opaque token. Logging out deletes the
  session row, so the old token is dead server-side too. The token travels as an `httpOnly` cookie, and
  as an `Authorization: Bearer` header when the browser refuses third-party cookies (see
  [Session transport](#session-transport)).
- Failed log-ins are throttled per username (8 failures in 10 minutes → `429`), because a 5-character
  PIN is short.

**Workspace** (`/app`)

- A large **“+ Create a new category”** square at the top level, and a **“+ Add a link”** square inside a
  folder (plus a secondary “New category” square so nesting has no depth limit).
- Folders nest arbitrarily (`School → Subjects → Mathematics`), each level rendered the same way.
- Link squares hold a name, colour and icon. Leave the icon on **automatic** and WebFold shows the site
  favicon, falling back to a resource-type glyph (`📕` for PDF, `📊` for spreadsheets, `🎞️` for video …).
- **Clicking a link square redirects the current tab to that URL**; ⌘/Ctrl/Shift-click or a middle
  click opens it in a new tab instead so the folder you were in stays open. Only `http(s)` addresses
  are ever followed (`src/lib/open-link.ts`).
- Tabs across the top track open folders; a breadcrumb shows the full path. Both are click-navigable.
- Drag squares to reorder them inside a folder and drag tabs to reorder the strip — both persist.
- Each square reveals a trash-can (and a pencil) on hover; deletion animates according to your
  animation style, then commits to the database.

**Profile & settings**

- Profile avatar (top-right) opens a smooth dropdown with **Settings** and **Log out**.
- Settings: background colour, custom background image (resized in-browser), background blur, border
  style (matte / glossy / outline / none), border colour + opacity, accent colour, corner radius,
  folder layout and link layout (grid / compact / list), avatar upload, and animation style:
  - **Bubbly** – bounce-in on create, pop-out on delete.
  - **Smooth** *(default)* – slide/fade in, fade out.
  - **Instant** – no motion at all.
- Every preference is stored per user and re-applied on any device after a reload.

---

## Architecture

```
Browser ──► Next.js App Router (server components + client workspace)
              │
              ├── src/app/api/**           REST route handlers (Zod-validated, JSON envelope)
              ├── src/lib/services/**      business logic (auth, folders, links, prefs, tabs)
              ├── src/lib/auth.ts          bcrypt PINs + DB-backed sessions
              └── src/lib/db/**            SqlExecutor abstraction
                     ├── pg-executor.ts        Supabase Postgres via node-postgres  (production)
                     └── pglite-executor.ts    Postgres compiled to WASM              (tests + offline)
```

Why one SQL layer instead of two: the app talks to **Postgres directly over a server-side connection**,
so PostgREST/Row-Level-Security policies never sit between the user and their data. The same SQL runs in
tests against real Postgres semantics (PGlite), which means constraints, triggers and cascades are
covered by the suite rather than mocked.

The schema lives in **one place** — `src/lib/db/schema.ts` — and every migration in `MIGRATIONS` is
mirrored to `supabase/migrations/<id>.sql` by `npm run db:sql`. A test fails if the two ever drift:

| Migration                 | What it does                                                     |
| ------------------------- | ---------------------------------------------------------------- |
| `0001_init`               | Tables, constraints, indexes and `updated_at` triggers.           |
| `0002_neutral_palette`    | Monochrome column defaults; rows still on the old defaults move over. |

---

## Getting started

```bash
git clone https://github.com/JagdishSharma-ON/WebFold.git
cd WebFold
npm install
cp .env.example .env.local     # optional: add DATABASE_URL to use Supabase
npm run dev                    # http://localhost:3000
```

Without `DATABASE_URL` the app boots an **embedded PGlite** database in `.data/pglite` and applies the
real migrations to it, so you can click through every feature immediately. The workspace shows a small
“local preview database” badge in that mode.

To use Supabase, set `DATABASE_URL` (see below) and restart.

---

## Environment variables

| Variable            | Required | Default        | Purpose                                                                 |
| ------------------- | -------- | -------------- | ----------------------------------------------------------------------- |
| `DATABASE_URL`      | prod     | —              | Supabase Postgres URI. Enables the `pg` driver and automatic migrations. |
| `DATABASE_POOL_MAX` | no       | `5`            | Size of the server-side connection pool.                                |
| `PGLITE_DIR`        | no       | `.data/pglite` | Where the embedded database stores data (`memory://` for throwaway).     |

### Session transport

The token is delivered four ways so that a normal browser, a server-rendered page, an embedded
third-party frame and a fully sandboxed frame all work with the same server-side checks:

1. **URL fragment, once** — after sign-in the browser is sent to `/app#t=<token>`. A fragment is never
   sent to the server, never appears in a `Referer`, and needs no cookie jar or storage, which is the
   only hand-off that works in a sandboxed iframe (opaque origin: cookies dropped, `localStorage`
   throws). `WorkspaceBoot` adopts the token and immediately removes it with `history.replaceState`.
2. **Cookie** — `wf_session`, `httpOnly`, 30 days. Over HTTPS the cookie becomes `SameSite=None; Secure`
   (detected from `x-forwarded-proto`), which is what an app inside an iframe needs; over plain HTTP it
   stays `SameSite=Lax`, because `None` is only legal with `Secure`.
3. **Bearer header + memory** — sign-in responses also return the token; the client keeps it in a module
   variable and mirrors it into `localStorage` when storage is available, then sends
   `Authorization: Bearer …` on every API call.
4. **Server render** — `/app` renders the workspace directly when the cookie is present. Without a
   cookie it renders `WorkspaceBoot`, which tries the fragment, then memory/storage, and only redirects
   to `/login` when it has nothing.

All paths hit the same `requireSession()`, so a revoked session fails everywhere at once.

CSRF is enforced by `assertSameOrigin()`: a mismatched `Origin` is refused. `Origin: null` (a sandboxed
frame) is allowed *only* when the request carries no session cookie — a null origin plus an ambient
cookie is exactly the CSRF shape that must fail, while a bearer token cannot be forged cross-origin.

The trade-off is explicit: the `localStorage` mirror is readable by injected script, which is why the app
ships no third-party scripts, renders all user text through React (never `innerHTML`), and keeps the
token opaque and revocable on the server.

There is no `NEXT_PUBLIC_*` secret: the browser never talks to the database directly.

---

## Supabase setup

The project is already provisioned: **`webfold`**, ref `wpkubgdifcljmgtsffue`, region `ap-south-1`, with
migration `webfold_core_schema` applied.

To point an environment at it:

1. Supabase dashboard → **Project Settings → Database → Connection string → URI**.
2. Use the pooler host for serverless deployments:
   `postgresql://postgres.wpkubgdifcljmgtsffue:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require`
3. Put it in `.env.local` (or your host's environment settings) as `DATABASE_URL`.
4. Migrations run automatically on the first query. To run them explicitly:
   `npm run db:migrate` (or paste `supabase/migrations/0001_init.sql` and
   `supabase/migrations/0002_neutral_palette.sql`, in order, into the SQL editor).

The tables are protected: Row Level Security is **enabled on every table with no permissive policies**,
and `anon` / `authenticated` have no grants. Only the application's own Postgres role can read or write,
and that connection never leaves the server.

---

## Scripts

| Script                | What it does                                                       |
| --------------------- | ------------------------------------------------------------------ |
| `npm run dev`         | Dev server on `0.0.0.0:3000` (preview-friendly).                   |
| `npm run build`       | Production build.                                                  |
| `npm start`           | Serve the production build.                                        |
| `npm test`            | Full Vitest suite (84 tests).                                      |
| `npm run test:watch`  | Watch mode.                                                        |
| `npm run typecheck`   | `tsc --noEmit`.                                                    |
| `npm run db:sql`      | Regenerate `supabase/migrations/*.sql` from the TS schema.          |
| `npm run db:migrate`  | Apply pending migrations to `DATABASE_URL`.                        |

---

## Testing

```bash
npm test
```

100 tests, no network or Supabase credentials required — each test file boots its own in-memory Postgres
(PGlite) with the production migrations applied, then exercises the real route handlers.

| File                     | Covers                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `tests/auth.test.ts`     | Sign-up, hashed PIN storage, case-insensitive usernames, duplicate names, PIN length (4/6/space), generic credential errors, wrong PIN vs unknown user, throttling, session persistence, log-out invalidation, forged/expired tokens, CSRF origin check, cookie attributes over HTTP vs HTTPS, bearer-token sessions for cookie-blocked frames, `Origin: null` handling for sandboxed frames. |
| `tests/client-session.test.ts` | Fragment token parsing/validation, fragment stripping, storage-blocked fallbacks, post-sign-in URL. |
| `tests/folders.test.ts`  | 3-level nesting, per-level `sort_order`, duplicate names, unknown parent, self/descendant moves, rename/recolour, cascade delete of subtree + links + tabs, cross-user isolation, auth required. |
| `tests/links.test.ts`    | CRUD, `https://` normalisation, emoji icons, unsafe URL rejection, foreign folders, append order, favicon/resource-type inference. |
| `tests/reorder.test.ts`  | Folder order, sibling-only reordering, link order, tab reorder + close, foreign-id rejection.                  |
| `tests/preferences.test.ts` | Defaults, full theme/layout/animation persistence, invalid values, clearing the background image, per-user isolation, avatar upload. |
| `tests/open-link.test.ts` | Plain click redirects the current tab, modified/middle click opens a new one, `javascript:`/`data:` URLs are never followed, server-side (no `window`) no-ops. |
| `tests/schema.test.ts`   | Migration files ↔ TS schema sync (all migrations), neutral palette defaults, table inventory, plaintext-PIN rejection, lowercase username enforcement, cascade delete, cycle guard, cross-user parent rejection. |
| `tests/validation.test.ts` | Username normalisation, PIN rules, URL schemes, payload defaults.                                          |

---

## API reference

All endpoints return `200/201 { "data": … }` or an error envelope with a matching HTTP status:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Please fix the highlighted fields.",
             "fields": { "pin": "PIN must be exactly 5 characters." } } }
```

Codes: `VALIDATION_ERROR` (422), `INVALID_CREDENTIALS` (401), `USERNAME_TAKEN` (409), `UNAUTHORIZED`
(401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429),
`PAYLOAD_TOO_LARGE` (413), `DATABASE_UNAVAILABLE` (503), `INTERNAL_ERROR` (500).

| Method | Path                  | Body / notes                                                        |
| ------ | --------------------- | ------------------------------------------------------------------- |
| POST   | `/api/auth/signup`    | `{ username, pin, confirmPin? }` → `{ user, token, storage }` + cookie |
| POST   | `/api/auth/login`     | `{ username, pin }` → `{ user, token, storage }` + cookie            |
| POST   | `/api/auth/logout`    | Deletes the session row and clears the cookie                       |
| GET    | `/api/auth/session`   | `{ user, preferences, storage }`                                    |
| GET    | `/api/workspace`      | `{ user, preferences, folders, links, tabs, storage }`               |
| POST   | `/api/folders`        | `{ name, parentId?, color?, icon? }`                                |
| PATCH  | `/api/folders/:id`    | `{ name?, color?, icon?, parentId? }`                               |
| DELETE | `/api/folders/:id`    | Cascades to the whole subtree                                        |
| POST   | `/api/links`          | `{ folderId, name, url, color?, icon?, iconType? }`                 |
| PATCH  | `/api/links/:id`      | `{ name?, url?, color?, icon?, iconType? }`                         |
| DELETE | `/api/links/:id`      | —                                                                   |
| PATCH  | `/api/reorder`        | `{ type: "folders" \| "links" \| "tabs", parentId?, ids: [] }`       |
| GET    | `/api/preferences`    | Current theme                                                       |
| PATCH  | `/api/preferences`    | Any subset of the theme (auto-saved while you drag sliders)         |
| PATCH  | `/api/profile`        | `{ avatarUrl: dataUrl \| null }`                                    |
| GET    | `/api/tabs`           | Open folder tabs                                                    |
| POST   | `/api/tabs`           | `{ folderId }` — open/add a tab                                     |
| PATCH  | `/api/tabs`           | `{ ids: [] }` — reorder                                             |
| DELETE | `/api/tabs`           | `{ folderId }` — close                                              |
| GET    | `/api/health`         | `{ status, database, latencyMs, serverTime }`                       |

State-changing requests are checked against the `Origin` header (CSRF) in addition to the session cookie,
and the same `requireSession()` accepts either the cookie or a bearer token. Every payload is validated twice: in the form with the same Zod schema, and again in the route
handler.

---

## Data model

Full details in [`docs/SCHEMA.md`](docs/SCHEMA.md).

```
users ──1:1── credentials           (pin_hash, bcrypt)
      ──1:1── preferences           (theme + animation per user)
      ──1:N── folders ──self-loop── folders   (parent_id, sort_order)
      │            └──1:N── links            (color, icon, icon_type, sort_order)
      ──1:N── sessions              (token_hash, expires_at)
      ──1:N── open_tabs ───────────────────► folders
      ──1:N── login_attempts        (throttling)
```

Ordering for drag-and-drop is a plain `sort_order` integer per level (`folders` among siblings of the
same `parent_id`, `links` among the same `folder_id`), rewritten in a single `UPDATE … FROM unnest(...)`
statement when something is dropped.

---

## Design decisions

- **Custom auth on top of Supabase, not Supabase Auth.** The product is username + 5-character PIN; no
  email, no password reset. Supabase Auth is built around email/phone identities, so WebFold stores
  accounts in `public.users` + `public.credentials` (bcrypt) and keeps its own session table. The data
  still lives entirely in Supabase Postgres.
- **Server-side sessions.** An opaque 32-byte token in an `httpOnly` cookie (`SameSite=None; Secure`
  behind TLS, `Lax` on plain HTTP) or an `Authorization` header; only its SHA-256 hash is stored in
  `sessions`. Log out deletes the row — invalidation is instant and testable.
- **Solid monochrome, not decoration.** No gradients, glows, translucent glass or drop shadows beyond a
  single-layer surface shadow. The palette is one background colour, one ink colour and surfaces derived
  from the background by fixed lightness steps (`src/lib/theme.ts`), so any background a user picks —
  near-black, graphite or light — keeps readable contrast. Tiles are a flat fill of the colour you
  choose. Defaults are `#0a0a0a` background, `#fafafa` accent, 10 % white borders, 12 px radius, with
  user-chosen greys plus a few deep muted tones in the colour picker.
- **Density over decoration.** 13 px body copy, 10–11 px uppercase section labels, 1 px borders, and a
  single inverse (white-on-black) primary button per view.
- **Direct Postgres, locked-down API surface.** No PostgREST exposure of user tables; RLS is on with no
  policies, grants revoked, and the browser never holds database credentials.
- **Images live in Postgres** (avatar ≤ 320 px, background ≤ 1600 px, re-encoded to JPEG in the browser
  and capped at ~3 MB) so themes follow the user to any device without an extra bucket or signed URLs.
- **PGlite for tests.** Real Postgres semantics (constraints, triggers, recursive cascades) with zero
  infrastructure, which is why the suite can assert things like “plaintext PIN is rejected by the
  database” rather than trusting application code.

---

## Security & dependency hygiene

`npm audit` reports **0 vulnerabilities**.

Three findings from the initial dependency set were real and are fixed:

| Advisory | Severity | Where it came from | Fix |
| --- | --- | --- | --- |
| [GHSA-qx2v-qp2m-jg93](https://github.com/advisories/GHSA-qx2v-qp2m-jg93) + 3 related postcss advisories (XSS via `</style>`, arbitrary file read via `sourceMappingURL`) | high | `next@15.5.31` pins `postcss@8.4.31` internally | npm `overrides` lift Next's postcss to the patched `8.5.x` line (our own postcss was already 8.5.35) |
| [GHSA-5gmw-xhrv-c9v3](https://github.com/advisories/GHSA-5gmw-xhrv-c9v3) + [GHSA-85c8-ppgw-ccpr](https://github.com/advisories/GHSA-85c8-ppgw-ccpr) — tinypool prototype-pollution → RCE | critical | `vitest@3.2.4` → `tinypool@1.1.1` (no patched 1.x exists) | `vitest` upgraded to `4.1.12`, which no longer depends on tinypool |
| [GHSA-82fw-gwwq-j7x9](https://github.com/advisories/GHSA-82fw-gwwq-j7x9), [GHSA-qxg6-89mg-rqv8](https://github.com/advisories/GHSA-qxg6-89mg-rqv8) — `@vitest/mocker` path traversal / code injection | moderate | `vitest@3.2.4` | same upgrade (`@vitest/mocker@4.1.12`) |

Both are dev/build-time dependencies, not shipped to the browser, but they run attacker-reachable code paths
on developer machines and CI, so they are pinned shut. Every change was re-verified: 84/84 tests, clean
`next build`, and the compiled stylesheet still contains the design tokens (`.wf-tile`, `--wf-radius`,
`wf-bounce-in`, …) — i.e. the overridden postcss did not disturb Next's CSS pipeline.

Two notes for contributors:

- **Use npm ≥ 11** (`npm install`). npm 10.9.x has an `arborist` crash (`Cannot read properties of null
  (reading 'edgesOut')`) when resolving vitest 4's optional peer set; npm 11 resolves it cleanly.
  If you are stuck on npm 10, `npm install --legacy-peer-deps` works around it.
- When you eventually move to **Next 16**, delete the `overrides` block — Next 16 pins postcss 8.5.23
  itself, so the override is no longer needed.

---

## Deployment

**Vercel (or any Node host)**

1. Import the repository and set `DATABASE_URL` (pooler URI) in the project's environment variables.
2. Build command `npm run build`, output: Next.js default.
3. Deploy. Migrations apply on the first request; `npm run db:migrate` can be wired into CI instead.

**Supabase**

Nothing else to enable — the schema is already applied. If you fork this and use your own project, run
`npm run db:sql` then paste `supabase/migrations/*.sql` (in order) into the SQL editor, or set
`DATABASE_URL` and run `npm run db:migrate`.

---

## Limitations

- **No PIN recovery.** There is no email on file, so a forgotten PIN means a new account. This is called
  out in the UI at sign-up.
- A 5-character PIN is inherently low entropy; it is mitigated with bcrypt, per-username throttling and
  generic errors, but it is a convenience credential, not a high-security one.
- Background images are capped (≈3 MB after compression) because they are stored as data URLs in
  Postgres. Swap in Supabase Storage if you need larger files.
- Reordering uses native HTML5 drag-and-drop (with keyboard-accessible open/delete); touch devices can
  open and delete but not yet long-press-drag.
