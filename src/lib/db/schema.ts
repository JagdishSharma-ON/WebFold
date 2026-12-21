/**
 * WebFold database schema — the single source of truth.
 *
 * The SQL below is applied to:
 *   1. Supabase Postgres (`scripts/migrate.ts` / dashboard) — see
 *      `supabase/migrations/0001_init.sql`, generated from this file with
 *      `npm run db:sql`.
 *   2. The embedded PGlite Postgres used by the automated tests and by the
 *      offline preview mode, with the exact same statements — so the tests
 *      exercise real Postgres behaviour (constraints, triggers, cascades).
 */

export type Migration = { id: string; name: string; sql: string };

const init = String.raw`
-- ---------------------------------------------------------------------------
-- WebFold core schema
-- ---------------------------------------------------------------------------

-- Supabase exposes the public schema through PostgREST. WebFold never uses
-- PostgREST: every query runs server-side over a Postgres connection owned by
-- the application, so the tables below are locked down for API roles and Row
-- Level Security is enabled with no permissive policies.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- users + credentials
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id          uuid primary key default gen_random_uuid(),
  -- Usernames are always stored lowercase; "Ana", "ana" and "ANA" are the
  -- same account. The check constraint makes that impossible to violate.
  username    text not null,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint users_username_lowercase check (username = lower(username)),
  constraint users_username_format check (username ~ '^[a-z0-9][a-z0-9_.-]{2,23}$')
);

create unique index if not exists users_username_key on public.users (username);

create table if not exists public.credentials (
  user_id     uuid primary key references public.users (id) on delete cascade,
  -- bcrypt hash of the 5 character PIN. The check constraint refuses anything
  -- that is not a bcrypt digest, so a plaintext PIN can never be stored.
  pin_hash    text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint credentials_pin_hashed check (pin_hash ~ '^[$]2[aby][$][0-9]{2}[$][./A-Za-z0-9]{53}$')
);

-- ---------------------------------------------------------------------------
-- folders: self referencing tree
-- ---------------------------------------------------------------------------
create table if not exists public.folders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  -- null = top level ("Home"). on delete cascade removes the whole subtree.
  parent_id   uuid references public.folders (id) on delete cascade,
  name        text not null,
  color       text not null default '#6366f1',
  icon        text not null default '📁',
  -- position among siblings (drag to reorder); ties are broken by created_at
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint folders_name_length check (char_length(btrim(name)) between 1 and 60),
  constraint folders_color_hex check (color ~ '^#[0-9a-fA-F]{6}$'),
  constraint folders_icon_length check (char_length(icon) between 1 and 8),
  constraint folders_sort_order_positive check (sort_order >= 0),
  constraint folders_parent_not_self check (parent_id is null or parent_id <> id)
);

create index if not exists folders_user_parent_order_idx
  on public.folders (user_id, parent_id, sort_order, created_at);

-- A user cannot have two folders with the same name in the same parent.
create unique index if not exists folders_unique_name_idx
  on public.folders (user_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- links: the bookmark squares that live inside a folder
-- ---------------------------------------------------------------------------
create table if not exists public.links (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  folder_id   uuid not null references public.folders (id) on delete cascade,
  name        text not null,
  url         text not null,
  color       text not null default '#10b981',
  -- null when icon_type = 'auto' (favicon / inferred resource-type icon)
  icon        text,
  icon_type   text not null default 'auto',
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint links_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint links_url_length check (char_length(url) between 1 and 2048),
  constraint links_color_hex check (color ~ '^#[0-9a-fA-F]{6}$'),
  constraint links_icon_length check (icon is null or char_length(icon) between 1 and 8),
  constraint links_icon_type check (icon_type in ('auto', 'emoji', 'text', 'favicon')),
  constraint links_sort_order_positive check (sort_order >= 0)
);

create index if not exists links_user_folder_order_idx
  on public.links (user_id, folder_id, sort_order, created_at);

-- ---------------------------------------------------------------------------
-- preferences: one theming row per user
-- ---------------------------------------------------------------------------
create table if not exists public.preferences (
  user_id             uuid primary key references public.users (id) on delete cascade,
  background_color    text not null default '#0b1020',
  background_image    text,
  background_blur     integer not null default 0,
  border_style        text not null default 'matte',
  border_color        text not null default '#ffffff',
  border_alpha        integer not null default 18,
  accent_color        text not null default '#8b5cf6',
  corner_radius       integer not null default 20,
  folder_layout       text not null default 'grid',
  link_layout         text not null default 'grid',
  animation_style     text not null default 'smooth',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint preferences_bg_hex check (background_color ~ '^#[0-9a-fA-F]{6}$'),
  constraint preferences_bg_image_size check (background_image is null or char_length(background_image) <= 3000000),
  constraint preferences_blur_range check (background_blur between 0 and 32),
  constraint preferences_border_style check (border_style in ('matte', 'glossy', 'outline', 'none')),
  constraint preferences_border_hex check (border_color ~ '^#[0-9a-fA-F]{6}$'),
  constraint preferences_border_alpha check (border_alpha between 0 and 100),
  constraint preferences_accent_hex check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  constraint preferences_radius_range check (corner_radius between 0 and 40),
  constraint preferences_folder_layout check (folder_layout in ('grid', 'compact', 'list')),
  constraint preferences_link_layout check (link_layout in ('grid', 'compact', 'list')),
  constraint preferences_animation check (animation_style in ('bubbly', 'instant', 'smooth'))
);

-- ---------------------------------------------------------------------------
-- sessions: server side sessions, invalidated on log out
-- ---------------------------------------------------------------------------
create table if not exists public.sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users (id) on delete cascade,
  -- sha256 of the random cookie token: the raw token is never persisted
  token_hash    text not null unique,
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  expires_at    timestamptz not null
);

create index if not exists sessions_user_idx on public.sessions (user_id);
create index if not exists sessions_expires_idx on public.sessions (expires_at);

-- ---------------------------------------------------------------------------
-- open_tabs: the folder tab strip above the workspace, order is user defined
-- ---------------------------------------------------------------------------
create table if not exists public.open_tabs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  folder_id   uuid not null references public.folders (id) on delete cascade,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (user_id, folder_id)
);

create index if not exists open_tabs_user_order_idx on public.open_tabs (user_id, sort_order);

-- ---------------------------------------------------------------------------
-- login_attempts: brute force throttling for the 5 character PIN
-- ---------------------------------------------------------------------------
create table if not exists public.login_attempts (
  id          bigserial primary key,
  username    text not null,
  ip          text,
  succeeded   boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists login_attempts_lookup_idx
  on public.login_attempts (username, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists users_set_updated_at on public.users;
create trigger users_set_updated_at before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists credentials_set_updated_at on public.credentials;
create trigger credentials_set_updated_at before update on public.credentials
  for each row execute function public.set_updated_at();

drop trigger if exists folders_set_updated_at on public.folders;
create trigger folders_set_updated_at before update on public.folders
  for each row execute function public.set_updated_at();

drop trigger if exists links_set_updated_at on public.links;
create trigger links_set_updated_at before update on public.links
  for each row execute function public.set_updated_at();

drop trigger if exists preferences_set_updated_at on public.preferences;
create trigger preferences_set_updated_at before update on public.preferences
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- folder tree integrity: block cycles and cross-user parents
-- ---------------------------------------------------------------------------
create or replace function public.folders_guard_tree()
returns trigger
language plpgsql
as $$
declare
  cursor_id uuid := new.parent_id;
  depth integer := 0;
  parent_user uuid;
begin
  if new.parent_id is null then
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'A folder cannot be its own parent';
  end if;

  while cursor_id is not null loop
    select parent_id, user_id into cursor_id, parent_user
      from public.folders where id = cursor_id;

    if not found then
      raise exception 'Parent folder % does not exist', new.parent_id;
    end if;

    if cursor_id = new.id then
      raise exception 'A folder cannot be moved inside itself';
    end if;

    depth := depth + 1;
    if depth > 200 then
      raise exception 'Folder nesting is too deep';
    end if;
  end loop;

  if parent_user <> new.user_id then
    raise exception 'Parent folder belongs to another user';
  end if;

  return new;
end;
$$;

drop trigger if exists folders_guard_tree on public.folders;
create trigger folders_guard_tree before insert or update of parent_id on public.folders
  for each row execute function public.folders_guard_tree();

-- ---------------------------------------------------------------------------
-- Row Level Security: enabled everywhere, no API-facing policies.
-- The application connects as the project owner, which bypasses RLS.
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.credentials enable row level security;
alter table public.folders enable row level security;
alter table public.links enable row level security;
alter table public.preferences enable row level security;
alter table public.sessions enable row level security;
alter table public.open_tabs enable row level security;
alter table public.login_attempts enable row level security;

do $$
begin
  execute 'revoke all on public.users, public.credentials, public.folders, public.links,
                  public.preferences, public.sessions, public.open_tabs, public.login_attempts
           from anon, authenticated';
exception when others then
  null;
end
$$;
`;

const neutralPalette = String.raw`
-- ---------------------------------------------------------------------------
-- Neutral palette: the interface moved from an indigo/violet accent to a flat
-- black/white/grey system. New rows default to the monochrome palette, and rows
-- still sitting on the *old* defaults are moved across. Anything a user chose
-- deliberately (a colour, a radius that is not the old default) is untouched.
-- ---------------------------------------------------------------------------
alter table public.preferences alter column background_color set default '#0a0a0a';
alter table public.preferences alter column border_alpha set default 10;
alter table public.preferences alter column accent_color set default '#fafafa';
alter table public.preferences alter column corner_radius set default 12;

alter table public.folders alter column color set default '#27272a';
alter table public.links alter column color set default '#3f3f46';

update public.preferences set background_color = '#0a0a0a' where background_color = '#0b1020';
update public.preferences set accent_color = '#fafafa' where accent_color = '#8b5cf6';
update public.preferences set border_alpha = 10 where border_alpha = 18;
update public.preferences set corner_radius = 12 where corner_radius = 20;

update public.folders set color = '#27272a' where color = '#6366f1';
update public.links set color = '#3f3f46' where color = '#10b981';
`;

export const MIGRATIONS: Migration[] = [
  { id: "0001_init", name: "webfold_core_schema", sql: init.trim() },
  { id: "0002_neutral_palette", name: "neutral_monochrome_palette", sql: neutralPalette.trim() },
];
