-- 0002_neutral_palette: neutral_monochrome_palette
-- Generated from src/lib/db/schema.ts by `npm run db:sql`. Do not edit by hand.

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
