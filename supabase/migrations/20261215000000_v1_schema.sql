-- Gym Trax v1 schema.
--
-- Every row hangs off a family. One access rule secures it all:
-- "you can see rows in families you belong to; owners and guardians can change them."
-- Coaches are typed names in v1 (no coach accounts). Ratings are stored as integers
-- 4..1 (4 = blue, best; 1 = red), never as colors, so the scale can be relabeled.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.discipline as enum ('WAG', 'MAG');
create type public.family_role as enum ('owner', 'guardian', 'athlete');
create type public.participation as enum ('full', 'limited', 'absent');
-- "injured" is a status only: v1 stores no injury detail (Washington MHMDA risk).
create type public.sentiment as enum (
  'maximum_effort', 'focused', 'supportive', 'unfocused', 'disruptive', 'injured', 'not_applicable'
);
create type public.entry_status as enum ('draft', 'final');

-- ---------------------------------------------------------------------------
-- Private helpers (not exposed through the API)
-- ---------------------------------------------------------------------------

create schema if not exists private;
grant usage on schema private to authenticated;

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function private.is_valid_time_zone(tz text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;

grant execute on function private.is_valid_time_zone(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Reference data: programs and levels (read-only to signed-in users)
-- ---------------------------------------------------------------------------

create table public.program (
  code        text primary key,
  name        text not null,
  disciplines public.discipline[] not null,
  sort_order  smallint not null
);

create table public.program_level (
  program_code text not null references public.program (code) on update cascade,
  code         text not null,
  name         text not null,
  sort_order   smallint not null,
  primary key (program_code, code)
);

-- ---------------------------------------------------------------------------
-- Family (the account boundary) and its members
-- ---------------------------------------------------------------------------

create table public.family (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.family_member (
  family_id  uuid not null references public.family (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.family_role not null,
  created_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create unique index family_one_owner on public.family_member (family_id) where role = 'owner';
create index family_member_user_idx on public.family_member (user_id);

-- security definer so policies on family_member itself don't recurse.
create function private.is_family_member(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_member m
    where m.family_id = fid and m.user_id = (select auth.uid())
  );
$$;

create function private.can_manage_family(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_member m
    where m.family_id = fid and m.user_id = (select auth.uid())
      and m.role in ('owner', 'guardian')
  );
$$;

revoke all on function private.is_family_member(uuid) from public;
revoke all on function private.can_manage_family(uuid) from public;
grant execute on function private.is_family_member(uuid) to authenticated;
grant execute on function private.can_manage_family(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Athlete profile
-- ---------------------------------------------------------------------------

create table public.athlete (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.family (id) on delete cascade,
  first_name   text not null check (char_length(btrim(first_name)) between 1 and 50),
  -- Birth year only, never a full date of birth.
  birth_year   smallint not null check (birth_year between 1940 and 2100),
  discipline   public.discipline not null,
  program_code text,
  level_code   text,
  club_name    text check (char_length(club_name) <= 100),
  club_city    text check (char_length(club_city) <= 100),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, family_id),
  foreign key (program_code, level_code) references public.program_level (program_code, code),
  check ((program_code is null) = (level_code is null))
);
create index athlete_family_idx on public.athlete (family_id);

-- The chosen program must offer the athlete's discipline (e.g. no MAG athlete in Xcel).
create function private.check_athlete_program() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.program_code is not null and not exists (
    select 1 from public.program p
    where p.code = new.program_code and new.discipline = any (p.disciplines)
  ) then
    raise exception 'program % is not offered for %', new.program_code, new.discipline
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger athlete_program_check before insert or update on public.athlete
  for each row execute function private.check_athlete_program();
create trigger athlete_updated_at before update on public.athlete
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Coaches (typed names per athlete; later gains an optional user_id)
-- ---------------------------------------------------------------------------

create table public.coach (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null,
  athlete_id   uuid not null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, athlete_id),
  foreign key (athlete_id, family_id) references public.athlete (id, family_id) on delete cascade
);
create index coach_athlete_idx on public.coach (athlete_id);
create index coach_family_idx on public.coach (family_id);

create trigger coach_updated_at before update on public.coach
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Weekly practice schedule. Drives the countdown, compose window and reminder.
-- ---------------------------------------------------------------------------

create table public.practice_slot (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null,
  athlete_id uuid not null,
  weekday    smallint not null check (weekday between 0 and 6), -- 0 = Sunday, as JS Date#getDay
  start_time time not null,
  end_time   time not null,
  time_zone  text not null check (private.is_valid_time_zone(time_zone)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  unique (id, athlete_id),
  foreign key (athlete_id, family_id) references public.athlete (id, family_id) on delete cascade
);
create index practice_slot_athlete_idx on public.practice_slot (athlete_id);
create index practice_slot_family_idx on public.practice_slot (family_id);

create trigger practice_slot_updated_at before update on public.practice_slot
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Practice entry: one per athlete per practice, one overall rating from one coach.
-- ids may be generated on the phone so offline saves sync idempotently.
-- ---------------------------------------------------------------------------

create table public.practice_entry (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null,
  athlete_id    uuid not null,
  practice_date date not null,
  slot_id       uuid,          -- null = unscheduled practice
  participation public.participation,
  sentiment     public.sentiment,
  rating        smallint check (rating between 1 and 4), -- 4 blue, 3 green, 2 yellow, 1 red
  coach_id      uuid,
  notes         text check (char_length(notes) <= 2000),
  status        public.entry_status not null default 'draft',
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  finalized_at  timestamptz,

  foreign key (athlete_id, family_id) references public.athlete (id, family_id) on delete cascade,
  -- The coach must be on this athlete's list; the slot must be this athlete's.
  foreign key (coach_id, athlete_id) references public.coach (id, athlete_id),
  foreign key (slot_id, athlete_id) references public.practice_slot (id, athlete_id)
    on delete set null (slot_id),
  unique nulls not distinct (athlete_id, practice_date, slot_id),

  -- An absent athlete gets no rating.
  constraint absent_has_no_rating check (participation is distinct from 'absent' or rating is null),
  -- A submitted entry is complete: participation, and a rating plus coach unless absent.
  constraint final_is_complete check (
    status = 'draft' or (
      participation is not null and finalized_at is not null and
      (participation = 'absent' or (rating is not null and coach_id is not null))
    )
  )
);
create index practice_entry_athlete_date_idx on public.practice_entry (athlete_id, practice_date desc);
create index practice_entry_family_idx on public.practice_entry (family_id);
create index practice_entry_coach_idx on public.practice_entry (coach_id);

-- Hours a submitted entry stays editable by the family (open decision 7: 24 hours).
create function private.entry_edit_window() returns interval
language sql immutable as $$ select interval '24 hours' $$;

create function private.guard_practice_entry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.finalized_at := case when new.status = 'final' then now() end;
    return new;
  end if;

  -- Updates made by foreign-key cascades (a deleted slot or user account) are not edits.
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if old.status = 'final' then
    if new.status = 'draft' then
      raise exception 'a submitted entry cannot go back to draft' using errcode = '23514';
    end if;
    if old.finalized_at < now() - private.entry_edit_window() then
      raise exception 'entries can only be edited within % of submitting', private.entry_edit_window()
        using errcode = '42501';
    end if;
    new.finalized_at := old.finalized_at;
  elsif new.status = 'final' then
    new.finalized_at := now();
  else
    new.finalized_at := null;
  end if;

  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end;
$$;

create trigger practice_entry_guard before insert or update on public.practice_entry
  for each row execute function private.guard_practice_entry();
create trigger practice_entry_updated_at before update on public.practice_entry
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Deleting the owner (account deletion) deletes the family and everything under it.
-- ---------------------------------------------------------------------------

create function private.delete_family_with_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' then
    delete from public.family where id = old.family_id;
  end if;
  return old;
end;
$$;

create trigger family_member_owner_deleted after delete on public.family_member
  for each row execute function private.delete_family_with_owner();

-- ---------------------------------------------------------------------------
-- API: create the signed-in user's family (idempotent; returns the family id)
-- ---------------------------------------------------------------------------

create function public.create_family() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  fid uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  select family_id into fid from public.family_member
  where user_id = uid and role = 'owner'
  limit 1;

  if fid is null then
    insert into public.family default values returning id into fid;
    insert into public.family_member (family_id, user_id, role) values (fid, uid, 'owner');
  end if;

  return fid;
end;
$$;

revoke all on function public.create_family() from public, anon;
grant execute on function public.create_family() to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.program        enable row level security;
alter table public.program_level  enable row level security;
alter table public.family         enable row level security;
alter table public.family_member  enable row level security;
alter table public.athlete        enable row level security;
alter table public.coach          enable row level security;
alter table public.practice_slot  enable row level security;
alter table public.practice_entry enable row level security;

-- Signed-out users get nothing.
revoke all on public.program, public.program_level, public.family, public.family_member,
  public.athlete, public.coach, public.practice_slot, public.practice_entry from anon;

-- Reference data: read-only.
revoke insert, update, delete, truncate on public.program, public.program_level from authenticated;
create policy "read programs" on public.program for select to authenticated using (true);
create policy "read levels" on public.program_level for select to authenticated using (true);

-- Family and membership: readable by members; changed only through create_family()
-- and account deletion.
revoke insert, update, delete, truncate on public.family, public.family_member from authenticated;
create policy "members read family" on public.family for select to authenticated
  using (private.is_family_member(id));
create policy "members read membership" on public.family_member for select to authenticated
  using (private.is_family_member(family_id));

-- Athlete, coach and schedule: members read; owners and guardians write.
create policy "members read" on public.athlete for select to authenticated
  using (private.is_family_member(family_id));
create policy "managers insert" on public.athlete for insert to authenticated
  with check (private.can_manage_family(family_id));
create policy "managers update" on public.athlete for update to authenticated
  using (private.can_manage_family(family_id)) with check (private.can_manage_family(family_id));
create policy "managers delete" on public.athlete for delete to authenticated
  using (private.can_manage_family(family_id));

create policy "members read" on public.coach for select to authenticated
  using (private.is_family_member(family_id));
create policy "managers insert" on public.coach for insert to authenticated
  with check (private.can_manage_family(family_id));
create policy "managers update" on public.coach for update to authenticated
  using (private.can_manage_family(family_id)) with check (private.can_manage_family(family_id));
create policy "managers delete" on public.coach for delete to authenticated
  using (private.can_manage_family(family_id));

create policy "members read" on public.practice_slot for select to authenticated
  using (private.is_family_member(family_id));
create policy "managers insert" on public.practice_slot for insert to authenticated
  with check (private.can_manage_family(family_id));
create policy "managers update" on public.practice_slot for update to authenticated
  using (private.can_manage_family(family_id)) with check (private.can_manage_family(family_id));
create policy "managers delete" on public.practice_slot for delete to authenticated
  using (private.can_manage_family(family_id));

-- Entries: any member can log (athlete logins arrive in v1.1); owners and guardians delete.
create policy "members read" on public.practice_entry for select to authenticated
  using (private.is_family_member(family_id));
create policy "members insert" on public.practice_entry for insert to authenticated
  with check (private.is_family_member(family_id) and created_by = (select auth.uid()));
create policy "members update" on public.practice_entry for update to authenticated
  using (private.is_family_member(family_id)) with check (private.is_family_member(family_id));
create policy "managers delete" on public.practice_entry for delete to authenticated
  using (private.can_manage_family(family_id));
