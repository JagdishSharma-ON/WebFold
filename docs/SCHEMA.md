# WebFold database schema

Postgres 17 (Supabase). Source of truth: [`src/lib/db/schema.ts`](../src/lib/db/schema.ts).
Mirrored to [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql) and
[`supabase/migrations/0002_neutral_palette.sql`](../supabase/migrations/0002_neutral_palette.sql) with
`npm run db:sql`; a test fails if the two drift.

---

## Entity relationship overview

```
                        ┌─────────────────────────┐
                        │ public.users            │
                        │ id (uuid, pk)           │
                        │ username (lowercase, uq)│
                        │ avatar_url (data URL)   │
                        └───────────┬─────────────┘
             ┌──────────────┬───────┼────────────┬───────────────┬────────────────┐
             │ 1:1          │ 1:1   │ 1:N        │ 1:N           │ 1:N            │
        ┌────▼─────┐  ┌─────▼────┐  │      ┌─────▼─────┐   ┌─────▼──────┐  ┌──────▼───────┐
        │credentials│  │preferences│ │      │ sessions  │   │open_tabs   │  │login_attempts│
        │pin_hash   │  │ theme,   │  │      │token_hash │   │folder_id   │  │username, ip  │
        └───────────┘  │ animation│  │      │expires_at │   │sort_order  │  └──────────────┘
                       └──────────┘  │      └───────────┘   └─────┬──────┘
                                     │                            │ N:1
                              ┌──────▼───────┐                    │
                              │ folders      │◄───────────────────┘
                              │ id (pk)      │
                              │ user_id  ────┼──► users (cascade)
                              │ parent_id ───┼──► folders (self, cascade)
                              │ name, colour │
                              │ icon         │
                              │ sort_order   │
                              └──────┬───────┘
                                     │ 1:N
                              ┌──────▼───────┐
                              │ links        │
                              │ id (pk)      │
                              │ user_id  ────┼──► users (cascade)
                              │ folder_id ───┼──► folders (cascade)
                              │ name, url    │
                              │ colour, icon │
                              │ icon_type    │
                              │ sort_order   │
                              └──────────────┘
```

---

## Tables

### `public.users`

The account. Usernames are stored **only** in lowercase; `"Ana"`, `"ana"` and `"ANA"` resolve to the
same row.

| Column       | Type          | Notes                                                                    |
| ------------ | ------------- | ------------------------------------------------------------------------ |
| `id`         | `uuid`        | PK, `gen_random_uuid()`                                                  |
| `username`   | `text`        | `users_username_lowercase`: `username = lower(username)`; `users_username_format`: `^[a-z0-9][a-z0-9_.-]{2,23}$` |
| `avatar_url` | `text`        | Data URL (≤ ~300 KB JPEG produced in the browser) or `null`              |
| `created_at` | `timestamptz` | default `now()`                                                          |
| `updated_at` | `timestamptz` | maintained by `users_set_updated_at`                                     |

Indexes: `users_username_key` (unique) — the only lookup used at log-in.

### `public.credentials`

The PIN, one row per user.

| Column       | Type          | Notes                                                                                     |
| ------------ | ------------- | ----------------------------------------------------------------------------------------- |
| `user_id`    | `uuid`        | PK **and** FK → `users(id)` `ON DELETE CASCADE` (1:1 with the account)                     |
| `pin_hash`   | `text`        | bcrypt digest. `credentials_pin_hashed` requires `^$2[aby]$NN$<53 chars>$`, so plaintext is impossible. |
| `created_at` | `timestamptz` | default `now()`                                                                           |
| `updated_at` | `timestamptz` | maintained by `credentials_set_updated_at`                                                 |

Separate from `users` so that ordinary profile reads never touch credentials material.

### `public.folders`

The self-referencing category tree.

| Column       | Type          | Notes                                                                           |
| ------------ | ------------- | ------------------------------------------------------------------------------- |
| `id`         | `uuid`        | PK                                                                              |
| `user_id`    | `uuid`        | FK → `users(id)` `ON DELETE CASCADE`                                            |
| `parent_id`  | `uuid`        | FK → `folders(id)` `ON DELETE CASCADE`; `NULL` = top level                      |
| `name`       | `text`        | 1–60 chars (trimmed)                                                            |
| `color`      | `text`        | `#rrggbb`                                                                       |
| `icon`       | `text`        | 1–8 chars — emoji or short text such as `PDF`                                   |
| `sort_order` | `integer`     | position among siblings, `>= 0`                                                 |
| timestamps   | `timestamptz` | `created_at` also breaks ties when two rows share a `sort_order`                 |

Indexes

- `folders_user_parent_order_idx (user_id, parent_id, sort_order, created_at)` — powers “children of the
  folder I am looking at”, already ordered.
- `folders_unique_name_idx (user_id, coalesce(parent_id, zero-uuid), lower(btrim(name)))` — no duplicate
  sibling names, case-insensitively.

Tree integrity

- `folders_parent_not_self`: a row cannot be its own parent.
- Trigger `folders_guard_tree` (BEFORE INSERT OR UPDATE OF `parent_id`): walks ancestors, rejects cycles,
  rejects non-existent parents, rejects parents owned by a different user, and caps depth at 200 (a safety
  bound, not a product limit).
- Deleting a folder cascades to every descendant folder, their links and any open tabs pointing at them.

### `public.links`

A bookmark square inside a folder.

| Column       | Type          | Notes                                                                                  |
| ------------ | ------------- | -------------------------------------------------------------------------------------- |
| `id`         | `uuid`        | PK                                                                                     |
| `user_id`    | `uuid`        | FK → `users(id)` cascade (denormalised for cheap per-user queries and ownership checks) |
| `folder_id`  | `uuid`        | FK → `folders(id)` `ON DELETE CASCADE`, **NOT NULL** — links only live in folders       |
| `name`       | `text`        | 1–80 chars                                                                             |
| `url`        | `text`        | 1–2048 chars, normalised to `https://…` when the scheme is missing                      |
| `color`      | `text`        | `#rrggbb`                                                                              |
| `icon`       | `text`        | `NULL` when automatic; 1–8 chars otherwise                                              |
| `icon_type`  | `text`        | `auto` \| `emoji` \| `text` \| `favicon`                                                |
| `sort_order` | `integer`     | position within the folder                                                              |
| timestamps   | `timestamptz` |                                                                                         |

Index: `links_user_folder_order_idx (user_id, folder_id, sort_order, created_at)`.

`icon = NULL AND icon_type = 'auto'` is the “automatic” case: the UI tries the site favicon and falls back
to a glyph inferred from the URL (`📕` PDF, `📊` spreadsheet, `🎞️` video, `🗜️` archive, …).

### `public.preferences`

One row per user, created during sign-up. Every column is constrained to the values the UI can produce.

| Column             | Type      | Allowed values / range                             |
| ------------------ | --------- | -------------------------------------------------- |
| `user_id`          | `uuid`    | PK + FK → `users(id)` cascade                       |
| `background_color` | `text`    | `#rrggbb`, default `#0b1020`                        |
| `background_image` | `text`    | `NULL` or a data URL up to 3,000,000 chars          |
| `background_blur`  | `integer` | 0–32 px                                            |
| `border_style`     | `text`    | `matte` \| `glossy` \| `outline` \| `none`          |
| `border_color`     | `text`    | `#rrggbb`                                           |
| `border_alpha`     | `integer` | 0–100 (%)                                           |
| `accent_color`     | `text`    | `#rrggbb`                                           |
| `corner_radius`    | `integer` | 0–40 px                                             |
| `folder_layout`    | `text`    | `grid` \| `compact` \| `list`                       |
| `link_layout`      | `text`    | `grid` \| `compact` \| `list`                       |
| `animation_style`  | `text`    | `bubbly` \| `smooth` (default) \| `instant`         |

### `public.sessions`

Server-side sessions; the cookie only carries an opaque random token.

| Column         | Type          | Notes                                                       |
| -------------- | ------------- | ----------------------------------------------------------- |
| `id`           | `uuid`        | PK                                                          |
| `user_id`      | `uuid`        | FK → `users(id)` cascade                                    |
| `token_hash`   | `text`        | **unique**, SHA-256 of the cookie token (raw token never stored) |
| `user_agent`   | `text`        | diagnostics only                                            |
| `created_at`   | `timestamptz` |                                                             |
| `last_seen_at` | `timestamptz` | kept for auditing                                           |
| `expires_at`   | `timestamptz` | 30 days; expired rows are pruned on log-in                  |

Indexes: `sessions_user_idx`, `sessions_expires_idx` (plus the unique index on `token_hash`).
Log-out deletes the row → the cookie stops working immediately.

### `public.open_tabs`

The tab strip above the workspace: which folders are open and in what order.

| Column       | Type          | Notes                                                  |
| ------------ | ------------- | ------------------------------------------------------ |
| `id`         | `uuid`        | PK                                                     |
| `user_id`    | `uuid`        | FK → `users(id)` cascade                               |
| `folder_id`  | `uuid`        | FK → `folders(id)` cascade; `UNIQUE (user_id, folder_id)` |
| `sort_order` | `integer`     | user-defined via drag                                  |
| `created_at` | `timestamptz` |                                                        |

### `public.login_attempts`

Throttling log for the short PIN.

| Column       | Type          | Notes                                  |
| ------------ | ------------- | -------------------------------------- |
| `id`         | `bigserial`   | PK                                     |
| `username`   | `text`        | normalised username that was attempted |
| `ip`         | `text`        | `x-forwarded-for` when available       |
| `succeeded`  | `boolean`     | successful attempts clear the failures |
| `created_at` | `timestamptz` | rows older than a day are pruned       |

Index: `login_attempts_lookup_idx (username, created_at desc)`.

---

## Ordering strategy (drag to reorder)

Both folders and links keep an explicit `sort_order` **per level**:

- folders → among siblings sharing the same `parent_id` (top level uses `parent_id IS NULL`)
- links → among rows sharing the same `folder_id`

Dropping a square rewrites the whole level in one statement, so there are no half-applied orders:

```sql
update public.folders f
   set sort_order = v.ord
  from (select id, (ordinality - 1)::int as ord
          from unnest($3::uuid[]) with ordinality as t(id, ordinality)) v
 where f.id = v.id
   and f.user_id = $1
   and f.parent_id is not distinct from $2;
```

The service checks first that **every** id in the payload belongs to the user *and* to that level; if one
does not, nothing is written and the API returns `404`.

Reads always order by `sort_order, created_at`, so ties are stable.

---

## Cascade matrix

| Deleted row | Also deleted                                                              |
| ----------- | ------------------------------------------------------------------------- |
| `users`     | credentials, preferences, sessions, login-state, folders, links, open_tabs |
| `folders`   | descendant folders (recursive FK cascade), their links, their open_tabs     |
| `links`     | —                                                                          |

Verified by `tests/schema.test.ts` and `tests/folders.test.ts`.

---

## Security model

- **RLS enabled on every table, with no policies**, and `REVOKE ALL … FROM anon, authenticated`.
  PostgREST therefore exposes nothing; the only way in is the application's Postgres role.
- The browser holds no database credentials — the connection string lives server-side only.
- `credentials.pin_hash` cannot hold plaintext (CHECK constraint).
- Session tokens are 32 random bytes; only their SHA-256 digest is stored, so a database leak does not
  yield usable cookies.
- Ownership is enforced in every query (`where … and user_id = $n`), with `404` rather than `403` so the
  existence of other users' rows is not disclosed.
- Mutations additionally require a same-origin `Origin` header and a `SameSite=Lax` cookie.

---

## Migration workflow

```bash
# 1. edit src/lib/db/schema.ts (add a new entry to MIGRATIONS for real changes)
npm run db:sql        # regenerate supabase/migrations/*.sql
npm test              # schema sync test must pass
npm run db:migrate    # apply to DATABASE_URL (or paste the SQL in the Supabase editor)
```

`public.app_migrations (id, name, applied_at)` records what has run. `0002_neutral_palette` only
rewrites rows that still hold the pre-redesign defaults (`#0b1020` background, `#8b5cf6` accent, 18 %
border opacity, 20 px radius, `#6366f1` folders, `#10b981` links); anything a user chose is untouched. The server applies pending
migrations at boot under an advisory lock, so concurrent instances cannot race.
