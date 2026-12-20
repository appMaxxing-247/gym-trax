-- Coach accounts (v1.2, decided Dec 20 from alpha feedback).
-- A coach on an athlete's list can be linked to a signed-in account. The family invites the
-- coach with a code; the coach signs in and accepts. A linked coach can read the athlete's
-- profile, coaches, schedule and full practice reports, and rates practices on their own phone
-- through coach_rate_practice() (next migration). Parents always see everything coaches write.

-- ---------------------------------------------------------------------------------------------
-- The link: coach.user_id. One account can coach many athletes in many families.
-- ---------------------------------------------------------------------------------------------

alter table public.coach add column user_id uuid references auth.users (id) on delete set null;
create index coach_user_idx on public.coach (user_id);
-- One coach row per account per athlete.
create unique index coach_one_link_per_athlete on public.coach (athlete_id, user_id)
  where user_id is not null;

-- Families set the link only by invite: clients may not write coach.user_id directly.
revoke insert, update on public.coach from authenticated;
grant insert (id, family_id, athlete_id, display_name, active) on public.coach to authenticated;
grant update (display_name, active) on public.coach to authenticated;

-- security definer so policies on coach itself don't recurse.
create function private.is_linked_coach(p_athlete_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.coach c
    where c.athlete_id = p_athlete_id and c.user_id = (select auth.uid()) and c.active
  );
$$;
revoke all on function private.is_linked_coach(uuid) from public;
grant execute on function private.is_linked_coach(uuid) to authenticated;

-- Linked coaches read (never write directly) what rating needs and the reports they help fill.
create policy "linked coaches read" on public.athlete for select to authenticated
  using (private.is_linked_coach(id));
create policy "linked coaches read" on public.coach for select to authenticated
  using (private.is_linked_coach(athlete_id));
create policy "linked coaches read" on public.practice_slot for select to authenticated
  using (private.is_linked_coach(athlete_id));
create policy "linked coaches read" on public.practice_entry for select to authenticated
  using (private.is_linked_coach(athlete_id));
create policy "linked coaches read" on public.event_rating for select to authenticated
  using (private.is_linked_coach(athlete_id));

-- ---------------------------------------------------------------------------------------------
-- Invites: a short code, single use, valid for 14 days.
-- ---------------------------------------------------------------------------------------------

create table public.coach_invite (
  code        text primary key,
  family_id   uuid not null,
  athlete_id  uuid not null,
  coach_id    uuid not null,
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '14 days',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  foreign key (athlete_id, family_id) references public.athlete (id, family_id) on delete cascade,
  foreign key (coach_id, athlete_id) references public.coach (id, athlete_id) on delete cascade
);
create index coach_invite_coach_idx on public.coach_invite (coach_id);

alter table public.coach_invite enable row level security;
grant select on public.coach_invite to authenticated;
revoke all on public.coach_invite from anon;
create policy "managers read" on public.coach_invite for select to authenticated
  using (private.can_manage_family(family_id));

-- Owners and guardians create an invite for one coach on their athlete's list. Returns the code:
-- 12 characters, letters and digits that are hard to confuse (no 0/O, 1/I/L).
create function public.create_coach_invite(p_coach_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c public.coach;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  new_code text;
  i int;
begin
  select * into c from public.coach where id = p_coach_id;
  if c.id is null or not private.can_manage_family(c.family_id) then
    raise exception 'coach not found' using errcode = '42501';
  end if;
  if not c.active then
    raise exception 'this coach is no longer on the athlete''s list' using errcode = '23514';
  end if;

  loop
    new_code := '';
    for i in 1..12 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.coach_invite where code = new_code);
  end loop;

  insert into public.coach_invite (code, family_id, athlete_id, coach_id)
  values (new_code, c.family_id, c.athlete_id, c.id);
  return new_code;
end;
$$;

-- A signed-in coach accepts: the coach row is linked to their account. Spaces, dashes and case
-- in the typed code are ignored. Returns who they now coach.
create function public.accept_coach_invite(p_code text)
returns table (athlete_id uuid, athlete_name text, coach_name text)
language plpgsql security definer set search_path = '' as $$
declare
  inv public.coach_invite;
  c public.coach;
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in to accept an invite' using errcode = '42501';
  end if;

  select * into inv from public.coach_invite
  where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
  for update;
  if inv.code is null or inv.accepted_at is not null or inv.expires_at < now() then
    raise exception 'this invite code is not valid or has expired' using errcode = 'P0002';
  end if;

  select * into c from public.coach where id = inv.coach_id for update;
  if c.user_id is not null and c.user_id <> me then
    raise exception 'this coach is already linked to another account' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.coach o where o.athlete_id = c.athlete_id and o.user_id = me and o.id <> c.id
  ) then
    raise exception 'your account already coaches this athlete' using errcode = '23505';
  end if;

  update public.coach set user_id = me where id = c.id;
  update public.coach_invite set accepted_by = me, accepted_at = now() where code = inv.code;

  return query
    select a.id, a.first_name, c.display_name from public.athlete a where a.id = c.athlete_id;
end;
$$;

-- Owners and guardians unlink a coach's account (the coach stays on the list as a name).
create function public.unlink_coach(p_coach_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.coach;
begin
  select * into c from public.coach where id = p_coach_id;
  if c.id is null or not private.can_manage_family(c.family_id) then
    raise exception 'coach not found' using errcode = '42501';
  end if;
  update public.coach set user_id = null where id = c.id;
end;
$$;

revoke all on function public.create_coach_invite(uuid) from public, anon;
revoke all on function public.accept_coach_invite(text) from public, anon;
revoke all on function public.unlink_coach(uuid) from public, anon;
grant execute on function public.create_coach_invite(uuid) to authenticated;
grant execute on function public.accept_coach_invite(text) to authenticated;
grant execute on function public.unlink_coach(uuid) to authenticated;
