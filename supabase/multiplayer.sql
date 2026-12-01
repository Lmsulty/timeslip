-- ==========================================================
--  MULTIPLAYER: the shared world's saved block changes
--
--  Run this ONCE in Supabase: Dashboard -> SQL Editor -> New query ->
--  paste all of this -> Run.
--
--  One row per block anyone has changed, per planet. The game only uses the
--  public anon key, so the rules (row level security) below are what keep
--  it safe: anyone playing can read and change blocks, nobody can delete
--  rows, and the checks stop anything that isn't a real block position or
--  block type from being stored.
--
--  To wipe the multiplayer world (e.g. before judging), run:
--    delete from public.mp_blocks where planet = 'home';
-- ==========================================================

create table if not exists public.mp_blocks (
  planet     text        not null,   -- each planet is its own room ('home' for now)
  x          integer     not null,
  y          integer     not null,
  z          integer     not null,
  block      smallint    not null,   -- block id (src/blocks.js)
  updated_at timestamptz not null default now(),
  primary key (planet, x, y, z),
  constraint mp_blocks_planet check (planet in ('home', 'water', 'lava', 'ice')),
  constraint mp_blocks_height check (y >= 0 and y < 96),
  constraint mp_blocks_range  check (abs(x) < 100000 and abs(z) < 100000),
  -- 0-30 are the game's blocks; 8 (the core floor) and 16 (the ship's hull) can never be set
  constraint mp_blocks_block  check (block >= 0 and block <= 30 and block not in (8, 16))
);

-- Keep updated_at current when a block changes again.
create or replace function public.mp_blocks_touch()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists mp_blocks_touch on public.mp_blocks;
create trigger mp_blocks_touch before update on public.mp_blocks
  for each row execute function public.mp_blocks_touch();

-- Row level security: nothing is allowed unless a policy below says so.
alter table public.mp_blocks enable row level security;

drop policy if exists "players can read blocks"   on public.mp_blocks;
drop policy if exists "players can add blocks"    on public.mp_blocks;
drop policy if exists "players can change blocks" on public.mp_blocks;

create policy "players can read blocks"
  on public.mp_blocks for select to anon using (true);
create policy "players can add blocks"
  on public.mp_blocks for insert to anon with check (true);
create policy "players can change blocks"
  on public.mp_blocks for update to anon using (true) with check (true);
-- No delete policy on purpose: players can't wipe the world.

-- Only what those policies need (no delete, no truncate).
revoke all on public.mp_blocks from anon;
grant select, insert, update on public.mp_blocks to anon;
